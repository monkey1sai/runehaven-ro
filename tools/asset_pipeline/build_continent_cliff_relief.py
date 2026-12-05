"""Fit editable stone and snow shelves to the exported base cliff faces."""

import json
from pathlib import Path
from random import Random
from struct import unpack_from
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from build_harbor import mesh, material

source = ROOT / "public/assets/world/harbor/world-blockout.glb"
payload = source.read_bytes()
scene_length = unpack_from("<I", payload, 12)[0]
description = json.loads(payload[20:20 + scene_length])
binary_start = 28 + scene_length


def accessor(identifier, components, code):
    item = description["accessors"][identifier]
    view = description["bufferViews"][item["bufferView"]]
    beginning = binary_start + view.get("byteOffset", 0) + item.get("byteOffset", 0)
    width = components * (2 if code == "H" else 4)
    assert view.get("byteStride", width) == width
    return [unpack_from(f"<{components}{code}", payload, beginning + index * width)
            for index in range(item["count"])]


def relief_for(node, paint, seed):
    data = description["meshes"][node["mesh"]]["primitives"][0]
    source_positions = accessor(data["attributes"]["POSITION"], 3, "f")
    source_normals = accessor(data["attributes"]["NORMAL"], 3, "f")
    points = [Vector((x, -z, y)) for x, y, z in source_positions]
    normals = [Vector((x, -z, y)) for x, y, z in source_normals]
    idx = data["indices"]
    kind = {5123: "H", 5125: "I"}[description["accessors"][idx]["componentType"]]
    indices = [index for index, in accessor(idx, 1, kind)]
    rng = Random(seed)
    vertices, faces = [], []
    snow = node["name"].startswith("Broken snow ridge")
    approach = node["name"] in {"Basalt peak foot.001", "Basalt peak foot.002"}
    minimum = min(point.z for point in points)
    maximum = max(point.z for point in points)
    for ia, ib, ic in zip(indices[::3], indices[1::3], indices[2::3]):
        a, b, c = points[ia], points[ib], points[ic]
        normal = (normals[ia] + normals[ib] + normals[ic]).normalized()
        # Flat bases and narrow apex faces carry no readable shelves.
        area = (b - a).cross(c - a).length / 2
        if normal.z < .13 or area < 12:
            continue
        edge = Vector((0, 0, 1)).cross(normal).normalized()
        upslope = normal.cross(edge).normalized()
        size = min(1.55, (area / 230) ** .5)
        count = 1 if area < 85 or snow else (3 if approach else 2)
        for ordinal in range(count):
            ledge = approach and ordinal == 0 and area > 150 and normal.z < .85
            first = .20 + .55 * rng.random()
            second = .14 + .54 * rng.random()
            if first + second > .88:
                first, second = .90 - first, .90 - second
            center = a + (b - a) * first + (c - a) * second
            if center.z < minimum + (maximum - minimum) * .075:
                continue
            width = size * rng.uniform(2.5, 5.7) * (1.22 if snow else 1)
            lift = size * rng.uniform(.34, 1.15) * (.59 if snow else 1)
            depth = size * rng.uniform(.60, 1.43) * (.47 if snow else 1)
            rise = rng.uniform(-.22, .22)
            if ledge:
                # A wider bed at the first meander joins the smaller weathered shelves.
                width = min(.23 * area ** .5, 3.2) + width
                lift *= 1.55
                depth *= 1.25
                rise -= .16
            rim = [(-1.2, -.39), (-.79, -.96), (.33, -1.0), (1.20, -.62),
                   (.96, .41), (.38, .87), (-.64, .67)]
            base = len(vertices)
            for step in (0, 1, 2):
                shrink = (1, .89, .60)[step]
                protrusion = (-.25, depth, depth * .78)[step]
                for east, up in rim:
                    jitter = rng.uniform(.85, 1.14)
                    vertices.append(center + edge * east * width * shrink * jitter
                                    + upslope * ((up + rise * east) * lift * shrink + lift * step * .18)
                                    + normal * protrusion * jitter)
            rim_size = len(rim)
            for i in range(rim_size):
                neighbor = (i + 1) % rim_size
                for level in (0, 1):
                    offset = base + level * rim_size
                    faces.append((offset + i, offset + neighbor, offset + rim_size + neighbor, offset + rim_size + i))
            faces.append(tuple(base + 2 * rim_size + i for i in range(rim_size)))
    if vertices:
        mesh("Cliff relief / " + node["name"], vertices, faces, [paint])


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.scene.unit_settings.system = "METRIC"
terrain = {
    "Basalt peak foot": material("Cliff frost relief", (.22, .28, .33)),
    "Broken snow ridge": material("Cliff wind shelf", (.71, .81, .87)),
    "Mine fault wall": material("Cliff mineral relief", (.28, .24, .20)),
}
for sequence, node in enumerate(description["nodes"]):
    family = node["name"].split(".")[0]
    if family in terrain:
        relief_for(node, terrain[family], 312 + sequence)

destination = ROOT / "assets_raw/world/harbor/pilot/continent-cliff-relief"
assert bpy.ops.wm.save_as_mainfile(filepath=str(destination.with_suffix(".blend")), compress=True) == {"FINISHED"}
assert bpy.ops.export_scene.gltf(filepath=str(destination.with_suffix(".glb")), export_format="GLB") == {"FINISHED"}
