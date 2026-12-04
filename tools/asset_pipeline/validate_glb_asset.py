"""Validate a Runehaven runtime GLB against the WebGL 2 art budgets."""
from __future__ import annotations

import argparse
from functools import cache
from io import BytesIO
import json
import math
from pathlib import Path
import struct

MIB = 1024**2
ORIGIN_TOLERANCE = 0.02
TEXTURE_LIMIT = 1024
# Each entry is triangles, bytes, minimum size, maximum size, required nodes.
BUDGETS = {
    "hero": (15_000, 4 * MIB, .9, 2.6, ("Root_Hero", "Grip_R", "Grip_L")),
    "creature": (15_000, 4 * MIB, .3, 4, ("Briarback",)),
    "architecture": (12_000, 3 * MIB, .1, 24, ()),
    "prop": (3_500, 3 * MIB // 2, .03, 6, ()),
    "weapon": (2_500, MIB, .05, 4, ("Grip_R",)),
    "accessory": (1_000, MIB // 2, .005, 1, ()),
    "skill": (2_000, MIB, .01, 8, ()),
}
GROUNDED = {"hero", "creature", "architecture", "prop"}
IDENTITY = (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
COMPONENTS = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
ELEMENTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
CHARACTERS = {"hero", "creature"}


class InvalidAsset(ValueError):
    """A malformed GLB or a violation of the runtime asset profile."""


def require(condition, message):
    if not condition:
        raise InvalidAsset(message)


def natural(value):
    require(type(value) is int and value >= 0, "expected a non-negative integer")
    return value


def entry(items, index):
    require(isinstance(items, list), "expected a glTF array for indexed references")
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
    expected = {"image/png": "PNG", "image/jpeg": "JPEG"}.get(mime)
    require(expected is not None, "only embedded PNG or JPEG is supported")
    try:
        from PIL import Image
    except ImportError as error:
        raise InvalidAsset("embedded texture validation requires Pillow in the active Python environment") from error
    try:
        with Image.open(BytesIO(data), formats=[expected]) as image:
            width, height = image.size
            require(1 <= width <= TEXTURE_LIMIT and 1 <= height <= TEXTURE_LIMIT,
                    f"embedded texture {width}x{height} exceeds the {TEXTURE_LIMIT}x{TEXTURE_LIMIT} limit")
            image.verify()
        with Image.open(BytesIO(data), formats=[expected]) as image:
            image.load()
    except (OSError, SyntaxError, RuntimeError, TypeError, Image.DecompressionBombError) as error:
        raise InvalidAsset(f"invalid embedded {expected} image: {error}") from error
    return width, height


def attribute_format(semantic, accessor):
    component = accessor["componentType"]
    normalized = accessor.get("normalized", False)
    shape = accessor["type"]
    floats = component == 5126 and not normalized
    packed = component in (5121, 5123) and normalized
    if semantic in ("POSITION", "NORMAL", "TANGENT"):
        return shape == ("VEC4" if semantic == "TANGENT" else "VEC3") and floats
    prefix, _, suffix = semantic.partition("_")
    if suffix.isascii() and suffix.isdecimal():
        if prefix == "TEXCOORD":
            return shape == "VEC2" and (floats or packed)
        if prefix == "COLOR":
            return shape in ("VEC3", "VEC4") and (floats or packed)
        if prefix == "JOINTS":
            return shape == "VEC4" and component in (5121, 5123) and not normalized
        if prefix == "WEIGHTS":
            return shape == "VEC4" and (floats or packed)
    return semantic.startswith("_") and shape in ("SCALAR", "VEC2", "VEC3", "VEC4") and component != 5125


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
    skins = document.get("skins", [])
    require(isinstance(materials, list), "materials must be a glTF array")
    if kind in CHARACTERS:
        require(1 <= len(materials) <= 2, "hero and creature assets require 1–2 PBR materials")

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
    def read_accessor(index, interleaved=False):
        accessor = entry(accessors, index)
        count = natural(accessor["count"])
        components = ELEMENTS.get(accessor["type"], 0)
        component_type = natural(accessor["componentType"])
        normalized = accessor.get("normalized", False)
        require(components and component_type in COMPONENTS and type(normalized) is bool and
                (not normalized or component_type in (5120, 5121, 5122, 5123)),
                "invalid accessor format")
        require(0 < count <= bytes_cap // components, "invalid accessor count")
        if "bufferView" in accessor:
            values = read_values(accessor, component_type, components, count, interleaved=interleaved)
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
        require(component_type != 5126 or all(math.isfinite(axis) for value in values for axis in value),
                "float accessor contains a non-finite value")
        return values

    dimensions = []
    for image in images:
        require("uri" not in image, "images must use embedded bufferViews, without URI")
        pixels, stride = view_data(image["bufferView"])
        require(stride is None, "image bufferView cannot use byteStride")
        width, height = image_size(pixels, image["mimeType"])
        dimensions.append([width, height])
    for texture in textures:
        require(not texture.get("extensions"), "texture extensions are outside the asset profile")
        entry(images, texture["source"])
        if "sampler" in texture:
            entry(document.get("samplers", []), texture["sampler"])
    material_uvs = []
    for material in materials:
        require(isinstance(material, dict) and not material.get("extensions"),
                "materials must use core glTF PBR")
        pbr = material.get("pbrMetallicRoughness", {})
        require(isinstance(pbr, dict) and not pbr.get("extensions"), "invalid core PBR material data")
        for name, factor, size in (("baseColorFactor", pbr.get("baseColorFactor", [1] * 4), 4),
                                   ("metallicFactor", [pbr.get("metallicFactor", 1)], 1),
                                   ("roughnessFactor", [pbr.get("roughnessFactor", 1)], 1),
                                   ("emissiveFactor", material.get("emissiveFactor", [0] * 3), 3)):
            require(all(0 <= value <= 1 for value in vector(factor, size)), f"invalid PBR {name}")
        texture_slots = [pbr[slot] for slot in ("baseColorTexture", "metallicRoughnessTexture") if slot in pbr]
        texture_slots.extend(material[slot] for slot in ("normalTexture", "occlusionTexture",
                                                        "emissiveTexture") if slot in material)
        uv_sets = set()
        for slot in texture_slots:
            require(isinstance(slot, dict) and not slot.get("extensions"), "invalid PBR texture slot")
            entry(textures, slot["index"])
            uv_sets.add(f"TEXCOORD_{natural(slot.get('texCoord', 0))}")
        material_uvs.append(uv_sets)

    @cache
    def mesh_stats(index):
        mesh = entry(meshes, index)
        primitives = mesh["primitives"]
        require(primitives, "mesh does not have primitives")
        triangles = 0
        points = []
        joint_maxima = []
        for primitive in primitives:
            require(not primitive.get("extensions"), "mesh extensions are outside the asset profile")
            mode = natural(primitive.get("mode", 4))
            require(mode in (4, 5, 6),
                    f"primitive mode {mode} is prohibited; use triangle geometry for hair cards")
            uv_sets = entry(material_uvs, primitive["material"])
            attributes = primitive["attributes"]
            positions = read_accessor(attributes["POSITION"], True)
            require(uv_sets <= attributes.keys(), "material texture requires a missing TEXCOORD attribute")
            joints = {}
            weights = set()
            for semantic, reference in attributes.items():
                accessor = entry(accessors, reference)
                require(attribute_format(semantic, accessor), f"invalid {semantic} accessor format")
                values = read_accessor(reference, True)
                require(len(values) == len(positions), f"{semantic} count differs from POSITION")
                if semantic.startswith("JOINTS_"):
                    joints[semantic[7:]] = max(max(group) for group in values)
                if semantic.startswith("WEIGHTS_"):
                    weights.add(semantic[8:])
            require(joints.keys() == weights, "JOINTS and WEIGHTS attribute sets must match")
            joint_maxima.append(max(joints.values()) if "0" in joints else None)
            for target in primitive.get("targets", []):
                for semantic, reference in target.items():
                    accessor = entry(accessors, reference)
                    require(semantic in ("POSITION", "NORMAL", "TANGENT") and accessor["type"] == "VEC3" and
                            accessor["componentType"] == 5126 and not accessor.get("normalized"),
                            "invalid morph target accessor format")
                    require(len(read_accessor(reference, True)) == len(positions), "invalid morph target count")
            if "indices" in primitive:
                reference = primitive["indices"]
                accessor = entry(accessors, reference)
                require(accessor["type"] == "SCALAR" and accessor["componentType"] in (5121, 5123, 5125) and
                        not accessor.get("normalized"), "invalid index accessor format")
                indices = [value[0] for value in read_accessor(reference)]
                require(max(indices) < len(positions), "primitive index exceeds POSITION accessor")
            else:
                indices = range(len(positions))
            count = len(indices)
            require(count >= 3 and (mode != 4 or count % 3 == 0), "invalid triangle element count")
            triangles += count // 3 if mode == 4 else count - 2
            require(triangles <= triangles_cap, f"triangle count exceeds {triangles_cap}")
            points.extend(positions[i] for i in set(indices))
        return triangles, points, joint_maxima

    default_scene = entry(document["scenes"], document.get("scene", 0))
    stack = [(index, IDENTITY, None) for index in default_scene["nodes"]]
    parents = {}
    named = {}
    active_skins = set()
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
            require("skin" not in node, "node with a skin must reference a mesh")
            continue
        count, positions, joint_maxima = mesh_stats(node["mesh"])
        if "skin" in node:
            skin_index = node["skin"]
            skin = entry(skins, skin_index)
            joint_count = len(skin["joints"])
            require(all(highest is not None and highest < joint_count for highest in joint_maxima),
                    "skinned primitives need JOINTS_0 and WEIGHTS_0 with joint indices in range")
            active_skins.add(skin_index)
        triangle_count += count
        require(triangle_count <= triangles_cap, f"triangle count exceeds {triangles_cap}")
        for position in positions:
            transformed = point(world, position)
            require(all(map(math.isfinite, transformed)), "non-finite transformed position")
            for axis, coordinate in enumerate(transformed):
                minimum[axis] = min(minimum[axis], coordinate)
                maximum[axis] = max(maximum[axis], coordinate)

    for index in active_skins:
        skin = entry(skins, index)
        joints = skin["joints"]
        require(isinstance(joints, list) and joints, "skin requires a nonempty joint array")
        for joint in joints:
            require(natural(joint) in parents, "skin joint is not in the default scene")
        require(len(set(joints)) == len(joints), "skin contains duplicate joint references")
        if "skeleton" in skin:
            skeleton = natural(skin["skeleton"])
            require(skeleton in parents, "skin skeleton is not in the default scene")
            for joint in joints:
                parent = joint
                while parent is not None and parent != skeleton:
                    parent = parents[parent]
                require(parent is not None, "skin joints must descend from the declared skeleton")
        if "inverseBindMatrices" in skin:
            reference = skin["inverseBindMatrices"]
            accessor = entry(accessors, reference)
            require(accessor["type"] == "MAT4" and accessor["componentType"] == 5126 and
                    len(read_accessor(reference)) >= len(joints), "invalid skin inverse bind matrices")

    animation_paths = {"translation": "VEC3", "rotation": "VEC4", "scale": "VEC3", "weights": "SCALAR"}
    for animation in document.get("animations", []):
        channels = animation["channels"]
        samplers = animation["samplers"]
        require(channels and samplers, "animation requires channels and samplers")
        targets = set()
        for channel in channels:
            sampler = entry(samplers, channel["sampler"])
            target = channel["target"]
            node = entry(nodes, target["node"])
            path_name = target["path"]
            require(path_name in animation_paths, "invalid animation target path")
            key = (target["node"], path_name)
            require(key not in targets and (path_name == "weights" or "matrix" not in node),
                    "invalid or duplicate animation target")
            targets.add(key)
            time_accessor = entry(accessors, sampler["input"])
            output_accessor = entry(accessors, sampler["output"])
            require(time_accessor["type"] == "SCALAR" and time_accessor["componentType"] == 5126 and
                    output_accessor["type"] == animation_paths[path_name] and
                    output_accessor["componentType"] == 5126, "invalid animation accessor format")
            times = read_accessor(sampler["input"])
            require(times[0][0] >= 0 and all(a[0] < b[0] for a, b in zip(times, times[1:])),
                    "animation times must be nonnegative and in strictly increasing order")
            interpolation = sampler.get("interpolation", "LINEAR")
            require(interpolation in ("LINEAR", "STEP", "CUBICSPLINE"), "invalid animation interpolation")
            count = len(times) * (3 if interpolation == "CUBICSPLINE" else 1)
            if path_name == "weights":
                mesh = entry(meshes, node["mesh"])
                morph_count = len(entry(mesh["primitives"], 0).get("targets", []))
                require(morph_count > 0, "animation weights target requires morph geometry")
                count *= morph_count
            require(len(read_accessor(sampler["output"])) == count, "invalid animation output count")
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
        "material_count": len(materials),
        "size_bytes": len(data),
        "bounds_m": {"min": minimum, "max": maximum},
        "measured_size_m": size,
        "embedded_texture_dimensions": dimensions,
        "required_nodes": list(required),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, epilog="Embedded PNG/JPEG decoding requires Pillow.")
    parser.add_argument("path", type=Path, help="path to the exported .glb")
    parser.add_argument("--kind", required=True, choices=BUDGETS, help="asset budget profile")
    parser.add_argument("--root-name", help="creature root node override (default: Briarback)")
    parser.add_argument("--json", action="store_true", help="emit a JSON report on either outcome")
    args = parser.parse_args(argv)
    result = {"file": str(args.path), "kind": args.kind}
    try:
        result.update(status="PASS", **validate(args.path, args.kind, args.root_name))
    except (OSError, ValueError, TypeError, KeyError, AttributeError, OverflowError, RecursionError, struct.error) as error:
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
