"""Build the instanced warm-bank ash with the route bark and one painted sprig atlas."""

from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, batch, limb, material, mesh, projected_uv
from build_harbor_route_land import bank_height, bank_span, tree

OUTPUT = SOURCE / "pilot" / "riparian-ash"
PLACEMENTS = ((0.72, 62.8, .86, 0), (17.98, 65.65, .68, 1.82), (-1.22, 69, .70, 2.86))


def leaf_atlas():
    tile = 128
    x, y = np.meshgrid((np.arange(tile) + .5) / tile, (np.arange(tile) + .5) / tile)
    atlas = np.zeros((tile, 4 * tile, 4), dtype=np.float32)
    rng = Random(715)
    palettes = ((.18, .34, .055), (.29, .49, .08), (.45, .58, .12), (.24, .41, .105))
    for column, color in enumerate(palettes):
        patch = atlas[:, column * tile:(column + 1) * tile, :]
        curve = .5 + .08 * sin(column)
        ink = abs(x - (curve + .065 * y + .026 * np.sin(5 * y))) < .012 * (1.12 - y)
        patch[ink & (y > .055) & (y < .80)] = (.30, .25, .062, 1)
        for level in range(5):
            for side in (-1, 1):
                start_y = .16 + level * .145 + (.025 if side < 0 else 0)
                start_x = curve + .065 * start_y + .026 * sin(5 * start_y)
                angle = side * rng.uniform(.73, 1.07) * (1 - .065 * level)
                length = rng.uniform(.29, .40) * (1 - .092 * level)
                width = rng.uniform(.112, .145) * (1 - .068 * level)
                paint_leaf(patch, x, y, start_x, start_y, angle, length, width, color, rng)
        paint_leaf(patch, x, y, curve + .065, .70, -.13, .255, .102, color, rng)
    image = bpy.data.images.new("Ash | four painted compound sprigs", width=4 * tile, height=tile, alpha=True)
    image.pixels.foreach_set(atlas.ravel())
    image.pack()
    return image


def paint_leaf(patch, x, y, origin_x, origin_y, angle, length, width, color, rng):
    dx, dy = x - origin_x, y - origin_y
    v = (dx * sin(angle) + dy * cos(angle)) / length
    u = (dx * cos(angle) - dy * sin(angle)) / width
    margin = np.sin(np.pi * np.clip(v, 0, 1)) ** .73
    blade = (v > 0) & (v < 1) & (abs(u - .17 * v**2) < margin * (.86 + .08 * np.sin(v * 47)))
    veins = .052 * np.exp(-abs(u - .16 * v**2) * 9) + .023 * np.maximum(0, np.sin(v * 41 - 2 * abs(u)))
    brush = .056 * np.sin(16 * v + 2.3 * u) + .036 * np.cos(44 * v - 6 * u)
    light = (rng.uniform(.76, 1.19) + .29 * v + .16 * np.clip(-u, -1, 1) + brush)[blade]
    for channel, value in enumerate(color):
        patch[:, :, channel][blade] = np.clip(value * light + veins[blade] * (.84 if channel < 2 else .37), 0, 1)
    patch[:, :, 3][blade] = 1


def add_crown(bark):
    rng = Random(813)
    old = tree(Random(7103), 0, 0, 0, 1, bark, (bark, bark, bark))
    wood = [part for part in old if not part.name.startswith("Sculpted ash leaf cluster")]
    for part in old:
        if part not in wood:
            bpy.data.objects.remove(part, do_unlink=True)
    branches = [part for part in wood if part.name.startswith("Ash branch")]
    assert len(branches) == 6
    foliage = material("Ash | painted spring sprigs", (1, 1, 1), .94)
    foliage.use_backface_culling = False
    nodes, links = foliage.node_tree.nodes, foliage.node_tree.links
    shader = nodes.get("Principled BSDF")
    stamp = nodes.new("ShaderNodeTexImage")
    stamp.image = leaf_atlas()
    links.new(stamp.outputs["Color"], shader.inputs["Base Color"])
    clip = nodes.new("ShaderNodeMath")
    clip.operation = "GREATER_THAN"
    clip.inputs[1].default_value = .49
    links.new(stamp.outputs["Alpha"], clip.inputs[0])
    links.new(clip.outputs[0], shader.inputs["Alpha"])

    vertices, faces, tile_indices = [], [], []
    for branch in [*branches, None]:
        if branch:
            tip = Vector((0, 0, max(vertex.co.z for vertex in branch.data.vertices)))
            endpoint = branch.location + branch.rotation_euler.to_matrix() @ tip
            azimuth = np.arctan2(branch.location.y, branch.location.x)
        else:
            endpoint, azimuth = Vector((-.22, .20, 3.72)), 1.1
        for tier, count in enumerate((5, 5, 6)):
            for i in range(count):
                angle = azimuth + i * tau / count + tier * .58 + rng.uniform(-.24, .24)
                rad = (.47, .58, .41)[tier] * rng.uniform(.83, 1.2)
                span = rng.uniform(.64, 1.02) * (1.0 if tier < 2 else .83)
                center = endpoint + Vector((cos(angle) * rad, sin(angle) * rad, (tier - 1) * .40))
                start = endpoint.lerp(center, .26) + Vector((0, 0, -.16))
                wood.append(limb("Ash twig", bark, start, center, .021, .005, 5))
                for yaw in (angle, angle + pi * .52):
                    width = Vector((-sin(yaw), cos(yaw), rng.uniform(-.3, .3))) * (span * .5)
                    direction = Vector((cos(yaw) * .8, sin(yaw) * .8, rng.uniform(.5, 1.38))) * span
                    base = center - direction * .43
                    offset = len(vertices)
                    vertices += [base - width, base + width, base + direction + width, base + direction - width]
                    faces.append(tuple(range(offset, offset + 4)))
                    tile_indices.append(rng.choice((0, 0, 1, 3) if tier == 0 else (1, 2, 2, 3)))

    canopy = mesh("Ash_Crown_Sprigs", vertices, faces, [foliage])
    uv = canopy.data.uv_layers.new(name="Four sprigs")
    for polygon, tile in zip(canopy.data.polygons, tile_indices):
        for index, (u, v) in zip(polygon.loop_indices, ((.009, .009), (.991, .009), (.991, .991), (.009, .991))):
            uv.data[index].uv = ((tile + u) / 4, v)
    return wood, canopy


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.preferences.filepaths.save_version = 0
    with bpy.data.libraries.load(str(SOURCE / "route-land.blend")) as (_, destination):
        destination.materials = ["Coastal ash bark"]
    bark, = destination.materials
    wood, canopy = add_crown(bark)
    batch("Ash_Trunk_and_Branches", wood)
    trunk = wood[0]
    bpy.context.view_layer.update()
    trunk.data.transform(trunk.matrix_world)
    trunk.matrix_world.identity()
    minimum = min(v.co.z for v in trunk.data.vertices)
    for v in trunk.data.vertices:
        v.co.z -= minimum
    for v in canopy.data.vertices:
        v.co.z -= minimum
    projected_uv(trunk, (1.4, 2.3))
    assert 3.8 < max(v.co.z for v in canopy.data.vertices) < 5.7

    root = bpy.data.objects.new("Ferry_Riparian_Ash", None)
    bpy.context.collection.objects.link(root)
    trunk.parent = canopy.parent = root
    OUTPUT.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "ferry-riparian-ash.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "ferry-riparian-ash.glb"), export_format="GLB", export_yup=True,
                              export_animations=False)
    for x, z, scale, yaw in PLACEMENTS:
        side = 1 if x > 14 else -1
        outer, inner = bank_span(z, side)
        t = min(1, max(0, (x - inner) / (outer - inner)))
        print("Grove placement", x, round(bank_height(z, side, t) - .02, 5), z, scale, pi + yaw)


if __name__ == "__main__":
    main()
