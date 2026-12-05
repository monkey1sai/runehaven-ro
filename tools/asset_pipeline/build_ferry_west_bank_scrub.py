"""Replace the six foreground west copse masses while retaining the other hills in place."""

from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, mesh
from build_harbor_route_land import bank_height, bank_span

OUTPUT = SOURCE / "pilot" / "riparian-ash"


def trim_near_copses(copse):
    bpy.context.view_layer.objects.active = copse
    for modifier in list(copse.modifiers):
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    copse.data.transform(copse.matrix_world)
    copse.matrix_world.identity()
    surface = bmesh.new()
    surface.from_mesh(copse.data)
    remaining = set(surface.verts)
    removed, positions = [], []
    untouched = 0
    while remaining:
        part = [remaining.pop()]
        for vertex in part:
            for edge in vertex.link_edges:
                other = edge.other_vert(vertex)
                if other in remaining:
                    remaining.remove(other)
                    part.append(other)
        x, y = ((min(v.co[axis] for v in part) + max(v.co[axis] for v in part)) * .5 for axis in (0, 1))
        if x < 2 and y < 71:
            positions.append((x, y))
            removed.extend(part)
        else:
            untouched += 1
    assert len(positions) == 6 and untouched == 14
    bmesh.ops.delete(surface, geom=removed, context="VERTS")
    surface.to_mesh(copse.data)
    surface.free()
    return sorted(positions)


def low_scrub(centers):
    with bpy.data.libraries.load(str(OUTPUT / "ferry-riparian-ash.blend")) as (_, selected):
        selected.materials = ["Ash | painted spring sprigs"]
    pigment, = selected.materials
    rng = Random(2741)
    points, faces, tiles = [], [], []
    for group, (x, y) in enumerate(centers):
        for i in range(11):
            t = (i - 5) / 5
            px = x + t * rng.uniform(.46, .83)
            py = y + t * .15 + rng.uniform(-.24, .22)
            far, near = bank_span(py, -1)
            assert px + .45 < near - .15, "Leaf spray must fit on the bank"
            bank_t = (px - near) / (far - near)
            ground = bank_height(py, -1, bank_t)
            height = (.26 + .25 * (1 - abs(t))) * rng.uniform(.73, 1.05)
            for index in range(3):
                angle = (index + .32 * group) * tau / 3 + rng.uniform(-.55, .55)
                side = Vector((-sin(angle), cos(angle), .12 * t)) * rng.uniform(.12, .28)
                direction = Vector((cos(angle) * (.14 + .06 * index), sin(angle) * (.12 + .06 * index), height))
                start = Vector((px, py, ground - .035))
                offset = len(points)
                points.extend((start - .34 * side, start + .34 * side, start + direction + side, start + direction - side))
                faces.append(tuple(range(offset, offset + 4)))
                tiles.append(rng.choice((0, 1, 3)) if index == 0 else rng.choice((1, 2, 2, 3)))
    plants = mesh("Ferry_West_Low_Scrub_Sprigs", points, faces, [pigment])
    uv = plants.data.uv_layers.new(name="Four sprigs")
    for face, tile in zip(plants.data.polygons, tiles):
        for loop, (u, v) in zip(face.loop_indices, ((.009, .009), (.991, .009), (.991, .991), (.009, .991))):
            uv.data[loop].uv = ((tile + u) / 4, v)
    assert len(plants.data.polygons) == 198
    return plants


def main():
    source = Path(sys.argv[sys.argv.index("--") + 1])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.preferences.filepaths.save_version = 0
    with bpy.data.libraries.load(str(source.resolve())) as (_, selected):
        selected.objects = ["Lookdev_Foothill_Copses"]
    copse, = selected.objects
    bpy.context.collection.objects.link(copse)
    bpy.context.view_layer.update()
    positions = trim_near_copses(copse)
    copse.name = "Foothill_Retained_Copses"
    sprays = low_scrub(positions)
    minimum = min(v.co.z for obj in (copse, sprays) for v in obj.data.vertices)
    root = bpy.data.objects.new("Ferry_West_Bank_Scrub", None)
    bpy.context.collection.objects.link(root)
    for obj in (copse, sprays):
        for v in obj.data.vertices:
            v.co.z -= minimum
        obj.parent = root
    for extension in ("blend", "glb"):
        path = str(OUTPUT / f"ferry-west-bank-scrub.{extension}")
        if extension == "blend":
            bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        else:
            bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_animations=False)
    print(f"Babylon mount [0, {minimum:.7f}, 0], yaw=pi; kept 14 distant copses; replaced {positions}")


if __name__ == "__main__":
    main()
