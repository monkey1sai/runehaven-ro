"""Build the mill encounter's original Blender meshes and portable GLBs."""
import argparse
from math import cos, pi, radians, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import RUNTIME, SOURCE, material, mesh, shape


def glow(name, color, strength, opacity=1):
    mat = material(name, color, 0.62)
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Emission Color"].default_value = (*color, 1)
    shader.inputs["Emission Strength"].default_value = strength
    shader.inputs["Alpha"].default_value = opacity
    mat.diffuse_color = (*color, opacity)
    if opacity < 1:
        mat.surface_render_method = "BLENDED"
    return mat


def strip(name, mat, pairs):
    vertices = [point for pair in pairs for point in pair]
    faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(vertices) - 2, 2)]
    return mesh(name, vertices, faces, [mat])


def ribbon(aura_name, aura, edge_name, edge, outer, inner):
    # Share borders instead of drawing the translucent edge over the aura.
    vertices = [point for (left, right), (inner_left, inner_right) in zip(outer, inner, strict=True)
                for point in (left, inner_left, inner_right, right)]
    faces = [(i, i + 1, i + 5, i + 4) for i in range(0, len(vertices) - 4, 2)]
    mesh(aura_name, vertices, faces, [aura])
    strip(edge_name, edge, inner)


def arc(name, mat, start, end, steps, inner, outer, lift=lambda t: 0):
    pairs = []
    for step in range(steps + 1):
        t = step / steps
        angle = start + (end - start) * t
        pairs.append(tuple(((radius * sin(angle)), (-radius * cos(angle)), lift(t))
                           for radius in (inner(t), outer(t))))
    return strip(name, mat, pairs)


def axe_sweep():
    ember = glow("Axe ember veil", (0.93, 0.176, 0.019), 0.55, 0.43)
    gold = glow("Axe honey edge", (1.0, 0.48, 0.081), 0.95, 0.86)
    white = glow("Axe cutting edge", (1.0, 0.83, 0.39), 1.35)
    arc("Sweep_Trail", ember, radians(-87), radians(83), 38,
        lambda t: 0.60 + 0.48 * abs(t - 0.58), lambda t: 1.00 + 0.39 * sin(pi * t))
    arc("Sweep_Arc", gold, radians(-75), radians(73), 34,
        lambda t: 1.12 - 0.27 * sin(pi * t), lambda t: 1.13 + 0.17 * sin(pi * t),
        lambda t: 0.054 * sin(pi * t) + 0.016)
    arc("Sweep_Edge", white, radians(-49), radians(56), 27,
        lambda t: 1.22, lambda t: 1.22 + 0.072 * sin(pi * t),
        lambda t: 0.034 + 0.054 * sin(pi * t))
    points, faces = [], []
    for index, angle in enumerate(map(radians, (-57, -31, -15, 9, 28, 42, 57, 70))):
        r = 1.43 + 0.07 * (index % 3)
        x, y = r * sin(angle), -r * cos(angle)
        z = 0.10 + 0.032 * (index % 4)
        start = len(points)
        points.extend([(x - 0.018, y + 0.021, z), (x + 0.055, y - 0.025, z + 0.022),
                       (x + 0.015, y + 0.036, z + 0.041)])
        faces.append((start, start + 1, start + 2))
    mesh("Sweep_Sparks", points, faces, [gold])


def bone_spear():
    bone = glow("Spear ivory", (0.74, 0.67, 0.46), 0.32)
    teal = glow("Spear ghost fire", (0.04, 0.78, 0.59), 0.88, 0.72)
    bright = glow("Spear jade core", (0.30, 1, 0.75), 1.25)
    # A tapered three-dimensional bone blade with lateral ridges and a centered launch pivot.
    rings = [(0.30, 0.012, 0.010), (0.18, 0.022, 0.013), (-0.07, 0.026, 0.017),
             (-0.18, 0.067, 0.043), (-0.27, 0.033, 0.028), (-0.46, 0.0016, 0.0016)]
    vertices = [(radius_x * cos(i * pi / 2), y, radius_z * sin(i * pi / 2))
                for y, radius_x, radius_z in rings for i in range(4)]
    faces = [(3, 2, 1, 0)]
    faces.extend((4 * ring + i, 4 * ring + (i + 1) % 4, 4 * (ring + 1) + (i + 1) % 4, 4 * (ring + 1) + i)
                 for ring in range(len(rings) - 1) for i in range(4))
    faces.append(tuple(range(len(vertices) - 4, len(vertices))))
    mesh("Spear_Blade", vertices, faces, [bone])
    for side in (-1, 1):
        strip("Spear_Trail_L" if side < 0 else "Spear_Trail_R", teal,
              [((side * (0.014 + 0.088 * sin(pi * t)), 0.40 - 0.73 * t, 0.020 * sin(t * pi)),
                (side * (0.015 + 0.041 * sin(pi * t)), 0.40 - 0.73 * t, 0.051 * sin(t * pi)))
               for t in (step / 24 for step in range(25))])
    shard = shape("Spear_Focus", bpy.ops.mesh.primitive_ico_sphere_add, bright,
                  (0, -0.21, 0.043), (0.018, 0.045, 0.018), subdivisions=1)
    shard.rotation_euler.y = pi / 8


def ground_warning():
    field = glow("Warning translucent ochre", (0.65, 0.067, 0.008), 0.26, 0.43)
    rim = glow("Warning ember boundary", (1.0, 0.145, 0.016), 0.88)
    ink = glow("Warning dark outline", (0.13, 0.025, 0.005), 0.18)
    amber = glow("Warning directional inlay", (1.0, 0.61, 0.14), 0.82)
    disc = [(sin(i * pi / 32) * 0.968, -cos(i * pi / 32) * 0.968, 0)
            for i in range(64)]
    mesh("Warning_Field", disc, [tuple(range(64))], [field])
    arc("Warning_Outline", ink, 0, 2 * pi, 64, lambda _: 0.908, lambda _: 1.0, lambda _: 0.004)
    arc("Warning_Rim", rim, 0, 2 * pi, 64, lambda _: 0.938, lambda _: 1.0, lambda _: 0.007)
    chevron = [(-0.18, 0.47), (0.0, 0.64), (0.18, 0.47), (0.18, 0.37), (0.0, 0.53), (-0.18, 0.37)]
    vertices, faces = [], []
    for quarter in range(4):
        angle = quarter * pi / 2
        start = len(vertices)
        vertices.extend((u * cos(angle) + v * sin(angle), u * sin(angle) - v * cos(angle), 0.011)
                        for u, v in chevron)
        faces.append(tuple(range(start, start + len(chevron))))
    mesh("Warning_Chevrons", vertices, faces, [amber])


def briar_band():
    brass = material("Briar Band bronze", (0.50, 0.268, 0.073), 0.30, 0.77)
    gold = material("Briar Band thorn gold", (0.77, 0.47, 0.12), 0.24, 0.62)
    jade = glow("Briar Band polished emerald", (0.045, 0.64, 0.24), 0.38)
    bpy.ops.mesh.primitive_torus_add(major_segments=36, minor_segments=10, major_radius=0.036, minor_radius=0.0055)
    band = bpy.context.object
    band.name = "Briar_Circlet"
    band.data.materials.append(brass)
    for face in band.data.polygons:
        face.use_smooth = True
    shape("Briar_Bezel", bpy.ops.mesh.primitive_ico_sphere_add, gold,
          (0, -0.040, 0), (0.018, 0.010, 0.015), subdivisions=1)
    shape("Briar_Emerald", bpy.ops.mesh.primitive_ico_sphere_add, jade,
          (0, -0.048, 0), (0.012, 0.014, 0.010), subdivisions=1)
    for side in (-1, 1):
        thorn = shape("Briar_Thorn_L" if side < 0 else "Briar_Thorn_R", bpy.ops.mesh.primitive_ico_sphere_add,
                      gold, (side * 0.016, -0.043, 0), (0.005, 0.010, 0.004), subdivisions=1)
        thorn.rotation_euler.z = side * radians(26)


def holy_strike():
    sunlight = glow("Holy strike saffron aura", (1, 0.66, 0.15), 0.82, 0.50)
    core = glow("Holy strike white-gold edge", (1, 0.95, 0.52), 1.60, 0.96)
    # The overhead cut drops into a luminous seal at the forward point of contact.
    profile = ((-0.14, 0.69, .07), (-0.39, 0.61, .28), (-0.69, 0.43, .67),
               (-0.91, 0.20, 1.0), (-1.08, -0.10, .72), (-1.30, -0.22, .04))
    outer, inner = ([((-width * spread, y, z), (width * spread, y, z)) for y, z, spread in profile]
                    for width in (0.22, 0.054))
    ribbon("Holy_Arc", sunlight, "Holy_Edge", core, outer, inner)
    pairs = []
    for step in range(41):
        angle = step * pi / 20
        pairs.append(tuple((radius * sin(angle), -1.02 + radius * cos(angle), -0.235)
                           for radius in (0.23, 0.28)))
    strip("Holy_Seal", sunlight, pairs)


def pierce():
    veil = glow("Pierce amethyst trail", (0.62, 0.095, 0.43), 0.76, 0.52)
    edge = glow("Pierce pale steel", (0.88, 0.78, 1), 0.97, 0.94)
    for side, end in ((-1, 1.28), (1, 1.17)):
        suffix = "L" if side < 0 else "R"
        outer, inner = [], []
        for i in range(17):
            t = i / 16
            x = side * (0.32 * (1 - t) + 0.043)
            y = -0.20 - (end - 0.20) * t
            z = side * 0.09 + 0.04 * (1 - t)
            spread = sin(pi * t) * (0.5 + t)
            for pairs, radius in ((outer, max(0.004, 0.095 * spread)), (inner, max(0.002, 0.025 * spread))):
                pairs.append(((x - radius, y, z - radius * 0.45), (x + radius, y, z + radius * 0.45)))
        ribbon(f"Pierce_Trail_{suffix}", veil, f"Pierce_Edge_{suffix}", edge, outer, inner)


def wrath():
    green = glow("Wrath leaf mantle", (0.15, 0.78, 0.12), 0.76, 0.55)
    seed = glow("Wrath bright thorn", (0.61, 0.90, 0.14), 1.16)
    husk = glow("Wrath greenseed husk", (0.073, 0.28, 0.026), 0.39)
    shape("Wrath_Seed", bpy.ops.mesh.primitive_ico_sphere_add, husk,
          (0, -0.18, 0), (0.108, 0.195, 0.086), subdivisions=2)
    mesh("Wrath_Thorn", [(0, -0.46, 0), (-0.039, -0.31, 0), (0, -0.31, 0.034),
                        (0.039, -0.31, 0), (0, -0.31, -0.034)],
         [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (1, 4, 3, 2)], [seed])
    for side in (-1, 1):
        strip("Wrath_Leaf_L" if side < 0 else "Wrath_Leaf_R", green,
              [((side * x, y, z), (side * (x - width), y, z + width * 0.65))
               for x, y, z, width in ((0.095, 0.35, -0.004, 0.002), (0.19, 0.18, -0.025, 0.049),
                                      (0.18, -0.03, 0.036, 0.080), (0.132, -0.20, 0.075, 0.062),
                                      (0.036, -0.33, 0.02, 0.005))])


def arrange_master(roots):
    positions = [(-2.75, 0), (-0.90, 0), (0.85, 0), (2.65, 0),
                 (-1.85, 2.15), (0.12, 2.15), (2.05, 2.15)]
    for root, (x, y) in zip(roots, positions, strict=True):
        root.location.x = x
        root.location.y = y


def preview(path, roots):
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Dawn-gray surround")
    scene.world.color = (0.16, 0.20, 0.25)
    roots[3].scale = (7, 7, 7)
    stage = material("Studio ground", (0.16, 0.141, 0.114), 0.88)
    shape("Studio backdrop", bpy.ops.mesh.primitive_plane_add, stage, (0, 0, -0.13), (200, 200, 1))
    bpy.ops.object.camera_add(location=(0, -7, 8))
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (Vector((0, 0.70, 0)) - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 7.1
    bpy.ops.object.light_add(type="AREA", location=(0, -1, 4))
    bpy.context.object.data.energy = 550
    bpy.context.object.data.size = 6
    scene.render.resolution_x = 1120
    scene.render.resolution_y = 650
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    output = RUNTIME / "effects"
    output.mkdir(parents=True, exist_ok=True)
    spec = (
        ("axe-sweep", "FX_Axe_Sweep", axe_sweep),
        ("bone-spear", "FX_Bone_Spear", bone_spear),
        ("ground-warning", "FX_Ground_Warning", ground_warning),
        ("briar-band", "Briar_Band", briar_band),
        ("holy-strike", "FX_Holy_Strike", holy_strike),
        ("pierce", "FX_Pierce", pierce),
        ("wrath", "FX_Wrath", wrath),
    )
    roots = []
    for filename, root_name, build in spec:
        prior = set(bpy.data.objects)
        build()
        parts = [obj for obj in bpy.context.scene.objects if obj not in prior]
        collection = bpy.data.collections.new("COL_" + root_name)
        bpy.context.scene.collection.children.link(collection)
        root = bpy.data.objects.new(root_name, None)
        collection.objects.link(root)
        roots.append(root)
        bpy.ops.object.select_all(action="DESELECT")
        root.select_set(True)
        for part in parts:
            for source_collection in list(part.users_collection):
                source_collection.objects.unlink(part)
            collection.objects.link(part)
            part.parent = root
            part.select_set(True)
        bpy.ops.export_scene.gltf(filepath=str(output / (filename + ".glb")),
                                  export_format="GLB", use_selection=True, export_yup=True,
                                  export_animations=False)
    arrange_master(roots)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "mill-effects.blend"), compress=True)
    if args.preview:
        preview(args.preview, roots)


if __name__ == "__main__":
    main()
