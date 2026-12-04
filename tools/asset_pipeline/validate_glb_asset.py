"""Validate a Runehaven runtime GLB against the WebGL 2 art budgets."""
from __future__ import annotations

import argparse
from functools import cache
import json
import math
from pathlib import Path
import struct

MIB = 1024**2
ORIGIN_TOLERANCE = 0.02
TEXTURE_LIMIT = 1024
# Each entry is triangles, bytes, minimum size, maximum size, required nodes.
BUDGETS = {
    "hero": (18_000, 4 * MIB, .9, 2.6, ("Root_Hero", "Grip_R", "Grip_L")),
    "creature": (16_000, 4 * MIB, .3, 4, ("Briarback",)),
    "architecture": (12_000, 3 * MIB, .1, 24, ()),
    "prop": (3_500, 3 * MIB // 2, .03, 6, ()),
    "weapon": (2_500, MIB, .05, 4, ("Grip_R",)),
    "accessory": (1_000, MIB // 2, .005, 1, ()),
    "skill": (2_000, MIB, .01, 8, ()),
}
GROUNDED = {"hero", "creature", "architecture", "prop"}
IDENTITY = (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
COMPONENTS = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}


class InvalidAsset(ValueError):
    """A malformed GLB or a violation of the runtime asset profile."""


def require(condition, message):
    if not condition:
        raise InvalidAsset(message)


def natural(value):
    require(type(value) is int and value >= 0, "expected a non-negative integer")
    return value


def entry(items, index):
    index = natural(index)
    require(index < len(items), f"index {index} is out of bounds")
    return items[index]


def read_glb(data):
    require(len(data) >= 20, "GLB header is truncated")
    magic, version, length = struct.unpack_from("<4sII", data)
    require(magic == b"glTF" and version == 2 and length == len(data),
            "file is not a complete glTF 2 GLB")
    chunks = []
    offset = 12
    while offset < length:
        require(offset + 8 <= length, "truncated GLB chunk header")
        size, kind = struct.unpack_from("<I4s", data, offset)
        offset += 8
        require(size % 4 == 0 and offset + size <= length, "invalid GLB chunk length")
        chunks.append((kind, memoryview(data)[offset:offset + size]))
        offset += size
    require([kind for kind, _ in chunks] == [b"JSON", b"BIN\0"],
            "expected one JSON chunk followed by one BIN chunk")
    document = json.loads(bytes(chunks[0][1]).decode("utf-8"))
    require(document["asset"]["version"] == "2.0", "expected a glTF 2.0 document")
    require(not document.get("extensionsRequired"), "required extensions are outside the asset profile")
    buffers = document["buffers"]
    require(len(buffers) == 1 and "uri" not in buffers[0], "GLB must have one embedded buffer")
    limit = natural(buffers[0]["byteLength"])
    binary = chunks[1][1]
    require(0 <= len(binary) - limit <= 3, "BIN size differs from buffer byteLength")
    require(not any(binary[limit:]), "BIN padding must be zero-filled")
    return document, binary[:limit]


def image_size(data, mime):
    if mime == "image/png":
        require(len(data) >= 33 and bytes(data[:16]) == b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR"
                and bytes(data[-12:]) == b"\0\0\0\0IEND\xaeB\x60\x82",
                "invalid embedded PNG header or end marker")
        return struct.unpack_from(">II", data, 16)

    require(mime == "image/jpeg" and bytes(data[:2]) == b"\xff\xd8" and
            bytes(data[-2:]) == b"\xff\xd9", "only embedded PNG or JPEG is supported")
    offset = 2
    while offset < len(data) - 2:
        require(data[offset] == 0xFF, "invalid JPEG segment marker")
        while offset < len(data) and data[offset] == 0xFF:
            offset += 1
        require(offset + 3 <= len(data), "truncated JPEG segment")
        marker = data[offset]
        require(marker not in (0xDA, 0xD9), "JPEG dimensions are missing")
        size = struct.unpack_from(">H", data, offset + 1)[0]
        require(size >= 2 and offset + size + 1 <= len(data), "invalid JPEG segment length")
        if marker in (0xC0, 0xC1, 0xC2):
            require(size >= 11, "truncated JPEG frame")
            height, width = struct.unpack_from(">HH", data, offset + 4)
            return width, height
        offset += size + 1
    raise InvalidAsset("JPEG dimensions are missing")


def vector(value, count):
    require(isinstance(value, list) and len(value) == count and
            all(type(component) in (int, float) and math.isfinite(component) for component in value),
            f"expected {count} finite values")
    return value


def local_matrix(node):
    if "matrix" in node:
        require(not any(key in node for key in ("translation", "rotation", "scale")),
                "node cannot specify both matrix and TRS")
        matrix = vector(node["matrix"], 16)
        require(matrix[3] == matrix[7] == matrix[11] == 0 and matrix[15] == 1,
                "node matrix must be affine")
        return matrix
    x, y, z, w = vector(node.get("rotation", [0, 0, 0, 1]), 4)
    require(math.isclose(x*x + y*y + z*z + w*w, 1, abs_tol=1e-4),
            "node quaternion must be normalized")
    sx, sy, sz = vector(node.get("scale", [1, 1, 1]), 3)
    tx, ty, tz = vector(node.get("translation", [0, 0, 0]), 3)
    return (
        sx*(1 - 2*(y*y + z*z)), sx*2*(x*y + z*w), sx*2*(x*z - y*w), 0,
        sy*2*(x*y - z*w), sy*(1 - 2*(x*x + z*z)), sy*2*(y*z + x*w), 0,
        sz*2*(x*z + y*w), sz*2*(y*z - x*w), sz*(1 - 2*(x*x + y*y)), 0,
        tx, ty, tz, 1,
    )


def multiply(parent, local):
    return tuple(sum(parent[k*4 + row] * local[col*4 + k] for k in range(4))
                 for col in range(4) for row in range(4))


def point(matrix, position):
    x, y, z = position
    return tuple(matrix[row]*x + matrix[row + 4]*y + matrix[row + 8]*z +
                 matrix[row + 12] for row in range(3))


def validate(path, kind, root_name=None):
    triangles_cap, bytes_cap, smallest, largest, required = BUDGETS[kind]
    if root_name is not None:
        require(kind == "creature" and root_name.strip(), "--root-name requires a nonempty creature root name")
        required = (root_name,)
    file_size = path.stat().st_size
    require(file_size <= bytes_cap, f"GLB size {file_size} bytes exceeds {bytes_cap}")
    with path.open("rb") as stream:
        data = stream.read(bytes_cap + 1)
    require(len(data) <= bytes_cap, f"GLB exceeds {bytes_cap} bytes")
    document, binary = read_glb(data)
    views = document["bufferViews"]
    accessors = document["accessors"]
    nodes = document["nodes"]
    meshes = document["meshes"]
    materials = document.get("materials", [])
    textures = document.get("textures", [])
    images = document.get("images", [])

    def view_data(index):
        view = entry(views, index)
        require(natural(view["buffer"]) == 0, "bufferView must reference the embedded buffer")
        start = natural(view.get("byteOffset", 0))
        end = start + natural(view["byteLength"])
        require(start % 4 == 0 and start < end <= len(binary), "bufferView is misaligned or outside embedded buffer")
        return binary[start:end], view.get("byteStride")

    def read_values(ref, component_type, components, count, *, interleaved=False):
        data, stride = view_data(ref["bufferView"])
        offset = natural(ref.get("byteOffset", 0))
        formatter = struct.Struct("<" + COMPONENTS[component_type] * components)
        size = formatter.size
        if stride is None:
            stride = size
        else:
            stride = natural(stride)
            require(interleaved and size <= stride <= 252 and stride % 4 == 0,
                    "invalid bufferView byteStride")
        require(offset % struct.calcsize(COMPONENTS[component_type]) == 0 and
                offset + (count - 1) * stride + size <= len(data), "accessor exceeds its bufferView")
        return [formatter.unpack_from(data, offset + i*stride) for i in range(count)]

    @cache
    def read_accessor(index, position):
        accessor = entry(accessors, index)
        count = natural(accessor["count"])
        components = 3 if position else 1
        component_type = natural(accessor["componentType"])
        require(0 < count <= bytes_cap // components, "invalid accessor count")
        require(accessor["type"] == ("VEC3" if position else "SCALAR") and
                component_type in ((5126,) if position else (5121, 5123, 5125)) and
                not accessor.get("normalized"), "invalid position/index accessor format")
        if "bufferView" in accessor:
            values = read_values(accessor, component_type, components, count, interleaved=position)
        else:
            values = [(0,) * components] * count
            require("byteOffset" not in accessor, "accessor byteOffset requires bufferView")
        if "sparse" in accessor:
            sparse = accessor["sparse"]
            sparse_count = natural(sparse["count"])
            index_type = natural(sparse["indices"]["componentType"])
            require(0 < sparse_count <= count and index_type in (5121, 5123, 5125),
                    "invalid sparse accessor metadata")
            indices = read_values(sparse["indices"], index_type, 1, sparse_count)
            updates = read_values(sparse["values"], component_type, components, sparse_count)
            previous = -1
            for (target,), update in zip(indices, updates):
                require(previous < target < count, "invalid or unsorted sparse accessor index")
                values[target] = update
                previous = target
        require(not position or all(math.isfinite(axis) for value in values for axis in value),
                "position contains a non-finite value")
        return values

    dimensions = []
    for image in images:
        require("uri" not in image, "images must use embedded bufferViews, without URI")
        pixels, stride = view_data(image["bufferView"])
        require(stride is None, "image bufferView cannot use byteStride")
        width, height = image_size(pixels, image["mimeType"])
        require(1 <= width <= TEXTURE_LIMIT and 1 <= height <= TEXTURE_LIMIT,
                f"embedded texture {width}x{height} exceeds the {TEXTURE_LIMIT}x{TEXTURE_LIMIT} limit")
        dimensions.append([width, height])
    for texture in textures:
        require(not texture.get("extensions"), "texture extensions are outside the asset profile")
        entry(images, texture["source"])
        if "sampler" in texture:
            entry(document.get("samplers", []), texture["sampler"])
    for material in materials:
        require(isinstance(material, dict) and not material.get("extensions"),
                "materials must use core glTF PBR")
        pbr = material.get("pbrMetallicRoughness", {})
        texture_slots = [pbr.get(slot) for slot in ("baseColorTexture", "metallicRoughnessTexture")]
        texture_slots.extend(material.get(slot) for slot in ("normalTexture", "occlusionTexture",
                                                            "emissiveTexture"))
        for slot in texture_slots:
            if slot is not None:
                require(not slot.get("extensions"), "texture slot extensions are outside the asset profile")
                entry(textures, slot["index"])

    @cache
    def mesh_stats(index):
        mesh = entry(meshes, index)
        primitives = mesh["primitives"]
        require(primitives, "mesh does not have primitives")
        triangles = 0
        points = []
        for primitive in primitives:
            require(not primitive.get("extensions"), "mesh extensions are outside the asset profile")
            mode = natural(primitive.get("mode", 4))
            require(mode in (4, 5, 6),
                    f"primitive mode {mode} is prohibited; use triangle geometry for hair cards")
            entry(materials, primitive["material"])
            positions = read_accessor(primitive["attributes"]["POSITION"], True)
            if "indices" in primitive:
                indices = [value[0] for value in read_accessor(primitive["indices"], False)]
                require(max(indices) < len(positions), "primitive index exceeds POSITION accessor")
            else:
                indices = range(len(positions))
            count = len(indices)
            require(count >= 3 and (mode != 4 or count % 3 == 0), "invalid triangle element count")
            triangles += count // 3 if mode == 4 else count - 2
            require(triangles <= triangles_cap, f"triangle count exceeds {triangles_cap}")
            points.extend(positions[i] for i in set(indices))
        return triangles, points

    default_scene = entry(document["scenes"], document.get("scene", 0))
    stack = [(index, IDENTITY, None) for index in default_scene["nodes"]]
    parents = {}
    named = {}
    triangle_count = 0
    minimum = [math.inf] * 3
    maximum = [-math.inf] * 3
    while stack:
        index, inherited, parent = stack.pop()
        node = entry(nodes, index)
        require(index not in parents, "scene node graph has a cycle or multiple parents")
        parents[index] = parent
        require(not node.get("extensions"), "node extensions are outside the asset profile")
        world = multiply(inherited, local_matrix(node))
        require(all(map(math.isfinite, world)), "non-finite scene transform")
        name = node.get("name")
        if name in required:
            require(name not in named, f"duplicate labeled node {name}")
            named[name] = (index, world[12:15])
        stack.extend((child, world, index) for child in node.get("children", []))
        if "mesh" not in node:
            continue
        count, positions = mesh_stats(node["mesh"])
        triangle_count += count
        require(triangle_count <= triangles_cap, f"triangle count exceeds {triangles_cap}")
        for position in positions:
            transformed = point(world, position)
            require(all(map(math.isfinite, transformed)), "non-finite transformed position")
            for axis, coordinate in enumerate(transformed):
                minimum[axis] = min(minimum[axis], coordinate)
                maximum[axis] = max(maximum[axis], coordinate)
    require(triangle_count > 0, "default scene does not render any triangles")
    missing = [label for label in required if label not in named]
    require(not missing, f"missing required scene nodes: {', '.join(missing)}")
    if kind == "hero":
        for socket in ("Grip_R", "Grip_L"):
            parent = parents[named[socket][0]]
            while parent is not None and parent != named["Root_Hero"][0]:
                parent = parents[parent]
            require(parent is not None, f"{socket} must descend from Root_Hero")
    if kind in GROUNDED:
        require(abs(minimum[1]) <= ORIGIN_TOLERANCE,
                f"base Y={minimum[1]:.4f} m must lie within 0.02 m of ground")
    origin_node = {"hero": "Root_Hero", "weapon": "Grip_R"}.get(kind)
    if kind == "creature":
        origin_node = required[0]
    if origin_node:
        require(all(abs(axis) <= ORIGIN_TOLERANCE for axis in named[origin_node][1]),
                f"{origin_node} must lie within 0.02 m of the GLB origin on each axis")
    spans = [hi - lo for lo, hi in zip(minimum, maximum)]
    size = spans[1] if kind in GROUNDED else max(spans)
    require(smallest <= size <= largest,
            f"asset size {size:.4f} m is outside [{smallest}, {largest}] m")
    return {
        "triangles": triangle_count,
        "size_bytes": len(data),
        "bounds_m": {"min": minimum, "max": maximum},
        "measured_size_m": size,
        "embedded_texture_dimensions": dimensions,
        "required_nodes": list(required),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path, help="path to the exported .glb")
    parser.add_argument("--kind", required=True, choices=BUDGETS, help="asset budget profile")
    parser.add_argument("--root-name", help="creature root node override (default: Briarback)")
    parser.add_argument("--json", action="store_true", help="emit a JSON report on either outcome")
    args = parser.parse_args(argv)
    result = {"file": str(args.path), "kind": args.kind}
    try:
        result.update(status="PASS", **validate(args.path, args.kind, args.root_name))
    except (OSError, ValueError, TypeError, KeyError, OverflowError, RecursionError, struct.error) as error:
        result.update(status="FAIL", error=str(error))
    if args.json:
        print(json.dumps(result, ensure_ascii=True, allow_nan=False))
    elif result["status"] == "PASS":
        print(f"PASS {args.path} ({result['triangles']} triangles, {result['size_bytes']} bytes)")
    else:
        print(f"FAIL {args.path}: {result['error']}")
    return int(result["status"] != "PASS")


if __name__ == "__main__":
    raise SystemExit(main())
