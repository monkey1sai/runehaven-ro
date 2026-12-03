"""Build the harbor training assets using Blender's bundled Python."""

import argparse
from math import cos, pi, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector


REPO = Path(__file__).resolve().parents[2]
SOURCE = REPO / "assets_raw/world/harbor"
RUNTIME = REPO / "public/assets/world/harbor"


def material(name, color, roughness=0.8, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def mesh(name, vertices, faces, materials):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for mat in materials:
        data.materials.append(mat)
    return obj


def shape(name, primitive, mat, location, scale, **options):
    primitive(location=location, **options)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return obj


def box(name, mat, location, size, edge=0.025):
    obj = shape(name, bpy.ops.mesh.primitive_cube_add, mat, location, tuple(v / 2 for v in size))
    if edge:
        modifier = obj.modifiers.new("Worn edges", "BEVEL")
        modifier.width = edge
        modifier.segments = 1
    return obj


def oval(name, mat, location, radii):
    return shape(name, bpy.ops.mesh.primitive_uv_sphere_add, mat, location, radii, segments=12, ring_count=8)


def limb(name, mat, a, b, base, tip, sides=8):
    a, b = Vector(a), Vector(b)
    top = b - a
    bpy.ops.mesh.primitive_cone_add(
        vertices=sides, radius1=base, radius2=tip, depth=top.length, location=(a + b) / 2,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = top.to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(mat)
    return obj


def batch(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for modifier in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name


def ground(rng):
    mortar = material("Limestone joints", (0.24, 0.22, 0.18))
    stone = [material(f"Weathered paver {i + 1}", color) for i, color in enumerate((
        (0.46, 0.40, 0.31), (0.50, 0.44, 0.35), (0.42, 0.38, 0.31), (0.55, 0.49, 0.4),
    ))]
    blue = material("Blue slate inlay", (0.22, 0.33, 0.34))
    ochre = material("Ochre stone inlay", (0.58, 0.43, 0.26))
    tiles, faces, slots = [], [], []
    for row in range(16):
        bottom = -4 + 0.5 * row
        cuts = [-6] + [-6 + 0.5 * col + (row % 2) * 0.25 for col in range(1, 24)] + [6]
        for left, right in zip(cuts, cuts[1:]):
            top = bottom + 0.5
            gap = rng.uniform(0.008, 0.016)
            corner = rng.uniform(0.024, 0.050)
            x = (left + right) / 2
            y = (bottom + top) / 2
            # Mortar and stone share y=0 in the game, keeping every click on the same plane.
            border = [(left, bottom), (right, bottom), (right, top), (left, top)]
            inner = [
                (left + corner, bottom + gap), (right - corner, bottom + gap),
                (right - gap, bottom + corner), (right - gap, top - corner),
                (right - corner, top - gap), (left + corner, top - gap),
                (left + gap, top - corner), (left + gap, bottom + corner),
            ]
            index = len(tiles)
            tiles.extend((u, v, 0) for u, v in border + inner)
            tile_mat = rng.randint(1, 4)
            ring = max(abs(x) + 0.45 * abs(y), abs(y) + 0.45 * abs(x))
            if 1.53 <= ring <= 2.02 or (abs(x) >= 5.4 and 0 < row < 15) or row in (0, 15):
                tile_mat = 5
            elif 2.02 < ring <= 2.37:
                tile_mat = 6
            faces.extend(tuple(index + n for n in face) for face in (
                (0, 1, 5, 4, 11), (1, 2, 7, 6, 5), (2, 3, 9, 8, 7),
                (3, 0, 11, 10, 9), tuple(range(4, 12)),
            ))
            slots.extend((0, 0, 0, 0, tile_mat))
    obj = mesh("Ground_Courtyard", tiles, faces, [mortar, *stone, blue, ochre])
    for face, slot in zip(obj.data.polygons, slots):
        face.material_index = slot
    return obj


def stage():
    rng = Random(17)
    floor = ground(rng)
    assert all(v.co.z == 0 for v in floor.data.vertices)
    assert tuple(round(v, 4) for v in floor.dimensions) == (12, 8, 0)

    foundation = material("Harbor foundation", (0.19, 0.22, 0.22))
    limestone = [material(f"Limestone block {i + 1}", color) for i, color in enumerate((
        (0.36, 0.39, 0.38), (0.42, 0.42, 0.37), (0.30, 0.35, 0.34), (0.47, 0.45, 0.40),
    ))]
    coping = material("Pale coping", (0.55, 0.50, 0.41))
    sea = material("Harbor shallows", (0.055, 0.26, 0.28), 0.36)
    ripple = material("Pale ripples", (0.13, 0.38, 0.38), 0.44)
    scrub = material("Salt grass", (0.19, 0.28, 0.12))
    scrub_tips = material("Reed tips", (0.50, 0.45, 0.16))
    timber = material("Salt-weathered cedar", (0.27, 0.14, 0.070))
    end_grain = material("Cedar trim", (0.41, 0.24, 0.109))
    iron = material("Weathered iron", (0.08, 0.105, 0.105), 0.42, 0.35)
    amber = material("Amber glass", (0.92, 0.40, 0.075), 0.37)
    shader = next(node for node in amber.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Emission Color"].default_value = (0.9, 0.26, 0.05, 1)
    shader.inputs["Emission Strength"].default_value = 0.4
    banner = material("Harbor teal cloth", (0.055, 0.23, 0.24))
    brass = material("Cloth embroidery", (0.80, 0.53, 0.20))

    box("Quay_Platform", foundation, (0, 0.18, -0.215), (13.4, 9.25, 0.42), 0.09)
    box("Harbor_Water", sea, (0, 2, -0.42), (32, 20, 0.05), 0)
    wave_objects = []
    for i in range(70):
        x, y = rng.uniform(-15, 15), rng.uniform(-7, 11)
        if abs(x) > 7.6 or abs(y) > 5.4:
            length = rng.uniform(0.18, 0.9)
            width = rng.uniform(0.012, 0.032)
            wave_objects.append(mesh(f"Ripple {i}", [
                (x - length, y, -0.387), (x, y - width, -0.387),
                (x + length, y, -0.387), (x, y + width, -0.387),
            ], [(0, 1, 2, 3)], [ripple]))
    batch("Harbor_Ripples", wave_objects)

    stonework = []
    # The rear wall frames the arena, leaving the camera side and backswept entrance open.
    wall_runs = [(x, 4.35, False) for x in (-5.88, -5.24, -4.60, -3.96, -3.32, -2.68, -2.04,
                                             2.04, 2.68, 3.32, 3.96, 4.60, 5.24, 5.88)]
    wall_runs += [(s * 6.29, y, True) for s in (-1, 1) for y in (-1.3, -0.66, -0.02, 0.62, 1.26, 1.9, 2.54, 3.18, 3.82)]
    for i, (x, y, sideways) in enumerate(wall_runs):
        size = (0.38, 0.625) if sideways else (0.625, 0.38)
        for course in range(2):
            stonework.append(box(f"Quay wall {i}-{course}", rng.choice(limestone),
                                 (x, y, 0.13 + 0.255 * course), (*size, 0.248), 0.03))
        cap = (0.47, 0.642) if sideways else (0.642, 0.47)
        stonework.append(box(f"Quay cap {i}", coping, (x, y, 0.54), (*cap, 0.10), 0.035))

    fixtures = []
    for x in (-1.43, 1.43):
        stonework.append(box("Gate plinth", limestone[2], (x, 4.47, 0.16), (0.57, 0.67, 0.33), 0.05))
        for course in range(4):
            stonework.append(box("Gate pier", limestone[course], (x, 4.47, 0.44 + course * 0.235),
                                 (0.43, 0.52, 0.228), 0.037))
        stonework.append(box("Gate capital", coping, (x, 4.47, 1.27), (0.64, 0.68, 0.15), 0.065))
        fixtures.extend((box("Lantern base", iron, (x, 4.47, 1.38), (0.25, 0.25, 0.11)),
                         box("Lantern glass", amber, (x, 4.47, 1.54), (0.17, 0.17, 0.25), 0.017),
                         limb("Lantern roof", iron, (x, 4.47, 1.68), (x, 4.47, 1.81), 0.18, 0.02, 4)))
        for dx in (-0.095, 0.095):
            for dy in (-0.095, 0.095):
                fixtures.append(box("Lantern cage", iron, (x + dx, 4.47 + dy, 1.53), (0.025, 0.025, 0.26), 0))
    batch("Quay_Stonework", stonework)
    batch("Gate_Lanterns", fixtures)

    cloth_parts = []
    for x in (-3.23, 3.23):
        y = 4.62
        cloth_parts.extend((limb("Banner pole", timber, (x, y, 0), (x, y, 2.20), 0.083, 0.055),
                            limb("Banner crosspiece", end_grain, (x - 0.44, y, 2.00), (x + 0.44, y, 2.00), 0.035, 0.035),
                            limb("Banner finial", brass, (x, y, 2.20), (x, y, 2.30), 0.065, 0.006)))
        cloth_parts.append(mesh("Sea banner", [
            (x - 0.33, y - 0.055, 2.00), (x + 0.33, y - 0.055, 2.00), (x + 0.32, y - 0.12, 1.25),
            (x, y - 0.15, 1.12), (x - 0.32, y - 0.12, 1.25),
        ], [(0, 4, 3, 2, 1)], [banner]))
        cloth_parts.append(mesh("Embroidered compass", [
            (x, y - 0.128, 1.88), (x + 0.05, y - 0.128, 1.67), (x + 0.19, y - 0.128, 1.60),
            (x + 0.05, y - 0.128, 1.54), (x, y - 0.128, 1.33),
            (x - 0.05, y - 0.128, 1.54), (x - 0.19, y - 0.128, 1.60), (x - 0.05, y - 0.128, 1.67),
        ], [(7, 6, 5, 4, 3, 2, 1, 0)], [brass]))
    batch("Harbor_Banners", cloth_parts)

    supplies = []
    for x, y, z, size in ((4.73, 4.65, 0, 0.67), (5.47, 4.65, 0, 0.56), (4.75, 4.68, 0.67, 0.42)):
        supplies.append(box("Supply crate", timber, (x, y, z + size / 2), (size, size, size), 0.05))
        for dx in (-size * 0.38, size * 0.38):
            supplies.append(box("Crate end cap", end_grain, (x + dx, y - size / 2, z + size / 2),
                                (0.08, 0.03, size), 0.01))
        brace = box("Crate brace", end_grain, (x, y - size / 2 - 0.018, z + size / 2),
                    (0.06, 0.03, size * 0.96), 0.01)
        brace.rotation_euler.y = pi / 4
        supplies.append(brace)
    for x, y in ((-4.71, 4.76), (-5.40, 4.73)):
        supplies.extend((limb("Cask lower", timber, (x, y, 0), (x, y, 0.42), 0.23, 0.28, 12),
                         limb("Cask upper", timber, (x, y, 0.42), (x, y, 0.80), 0.28, 0.23, 12),
                         limb("Cask top", end_grain, (x, y, 0.80), (x, y, 0.815), 0.22, 0.22, 12)))
        for z in (0.18, 0.62):
            supplies.append(limb("Cask hoop", iron, (x, y, z), (x, y, z + 0.055), 0.266, 0.266, 12))
    batch("Quay_Supplies", supplies)

    vegetation = []
    for i in range(13):
        x = rng.choice((-1, 1)) * rng.uniform(6.35, 6.57)
        y = rng.uniform(-3.9, 4.2)
        vegetation.append(shape("Shore rock", bpy.ops.mesh.primitive_ico_sphere_add, rng.choice(limestone),
                                (x, y, 0.06), (rng.uniform(0.13, 0.22), rng.uniform(0.14, 0.31), 0.16), subdivisions=1))
        for _ in range(4):
            dx, dy = rng.uniform(-0.10, 0.10), rng.uniform(-0.14, 0.14)
            vegetation.append(limb("Wind-bent reed", rng.choice((scrub, scrub_tips)), (x, y, 0.12),
                                   (x + dx, y + dy, rng.uniform(0.23, 0.46)), 0.035, 0.005, 4))
    batch("Quay_Reeds", vegetation)


def traveler():
    leather = material("Walnut leather", (0.095, 0.048, 0.023))
    piping = material("Tan saddle stitching", (0.43, 0.25, 0.105))
    pants = material("Coal twill", (0.047, 0.062, 0.063))
    linen = material("Birch linen", (0.39, 0.32, 0.23))
    wool = material("Garnet wool", (0.26, 0.050, 0.067))
    mantle = material("Garnet mantle", (0.36, 0.076, 0.085))
    shadow = material("Warm cloth lining", (0.085, 0.034, 0.041))
    skin = material("Warm skin", (0.47, 0.24, 0.134))
    brass = material("Hammered brass", (0.76, 0.44, 0.13), 0.49, 0.28)
    metal = material("Brushed steel", (0.40, 0.48, 0.51), 0.42, 0.42)

    # +Z up and -Y faces the camera. Feet sit at Z=0 in the file.
    for side in (-1, 1):
        x = side * 0.116
        thigh = (side * 0.10, 0.014, 0.87)
        knee = (x * 1.14, -0.024, 0.50)
        ankle = (x * 1.22, 0.020, 0.15)
        limb("Trouser thigh", pants, thigh, knee, 0.110, 0.074)
        limb("Boot shaft", leather, ankle, knee, 0.079, 0.09)
        limb("Cuff", piping, (knee[0], knee[1], 0.42), knee, 0.092, 0.096)
        box("Boot toe", leather, (ankle[0], -0.062, 0.065), (0.177, 0.28, 0.13), 0.04)
        box("Boot sole", pants, (ankle[0], -0.063, 0.018), (0.184, 0.29, 0.036), 0.014)

        shoulder = (side * 0.222, 0.012, 1.23)
        elbow = (side * 0.306, -0.002, 1.02)
        wrist = (side * 0.315, -0.087, 0.84)
        limb("Linen sleeve", linen, shoulder, elbow, 0.106, 0.071)
        limb("Leather sleeve", leather, elbow, wrist, 0.075, 0.044)
        limb("Bracer band", piping, wrist, (wrist[0], -0.068, 0.88), 0.054, 0.058)
        oval("Hand", skin, (wrist[0], -0.090, 0.806), (0.044, 0.048, 0.069))

    oval("Tunic", linen, (0, -0.005, 1.052), (0.217, 0.14, 0.289))
    oval("Tunic skirt", pants, (0, 0.011, 0.83), (0.208, 0.14, 0.133))
    belt = limb("Waist belt", leather, (0, 0, 0.909), (0, 0, 0.967), 0.214, 0.204, 12)
    belt.scale.y = 0.73
    box("Belt buckle", brass, (0.027, -0.153, 0.939), (0.072, 0.028, 0.063), 0.009)
    box("Buckle inset", leather, (0.027, -0.171, 0.939), (0.04, 0.008, 0.035), 0.003)
    box("Leather satchel", leather, (-0.203, -0.058, 0.856), (0.104, 0.148, 0.168), 0.031)
    box("Satchel clasp", brass, (-0.229, -0.131, 0.89), (0.03, 0.020, 0.026), 0.006)

    # Wide shoulder drape, narrowed below the elbows, with full folds towards the hem.
    angles = 16
    cape_vertices = []
    for row, (height, width, depth, span) in enumerate((
        (1.335, 0.22, 0.12, 2.45), (1.255, 0.327, 0.18, 2.33),
        (1.115, 0.331, 0.17, 1.92), (0.882, 0.299, 0.198, 1.67),
        (0.646, 0.320, 0.247, 1.56), (0.443, 0.354, 0.30, 1.49),
    )):
        for i in range(angles + 1):
            t = span * (2 * i / angles - 1)
            fold = cos(7 * t) * (0.006 + 0.005 * row)
            cape_vertices.append((sin(t) * (width + fold), cos(t) * (depth + fold),
                                  height + (0.009 + 0.004 * row) * sin(4 * t)))
    cape_faces = [(i, i + 1, i + angles + 2, i + angles + 1)
                  for i in range(len(cape_vertices) - angles - 1) if (i + 1) % (angles + 1)]
    cloak = mesh("Folded cloak and shoulder mantle", cape_vertices, cape_faces, [wool, mantle])
    for face in list(cloak.data.polygons)[:2 * angles]:
        face.material_index = 1
    thickness = cloak.modifiers.new("Wool weight", "SOLIDIFY")
    thickness.thickness = 0.012

    oval("Head", skin, (0, -0.039, 1.439), (0.113, 0.102, 0.142))
    oval("Nose", skin, (0, -0.138, 1.421), (0.026, 0.041, 0.035))
    for x in (-0.043, 0.043):
        oval("Eye", pants, (x, -0.134, 1.454), (0.016, 0.008, 0.010))
    # An open hood shell leaves the face and eyes visible from the game camera.
    hood_rings = [(0.060, 1.438, 0.095, 0.125), (0.028, 1.453, 0.144, 0.162),
                  (-0.058, 1.455, 0.155, 0.185), (-0.135, 1.439, 0.123, 0.144)]
    hood_vertices = [(rx * cos(2 * pi * i / 16), y, z + rz * sin(2 * pi * i / 16))
                     for y, z, rx, rz in hood_rings for i in range(16)]
    hood_faces = [(row * 16 + i, row * 16 + (i + 1) % 16,
                   (row + 1) * 16 + (i + 1) % 16, (row + 1) * 16 + i)
                  for row in range(3) for i in range(16)]
    hood_faces.append(tuple(reversed(range(16))))
    hood = mesh("Open hood", hood_vertices, hood_faces, [wool, shadow])
    for face in list(hood.data.polygons)[32:48]:
        face.material_index = 1
    thickness = hood.modifiers.new("Hood seam", "SOLIDIFY")
    thickness.thickness = 0.015
    oval("Scarf knot", mantle, (0.019, -0.115, 1.290), (0.138, 0.048, 0.047))
    oval("Compass brooch", brass, (0.127, -0.113, 1.282), (0.043, 0.02, 0.046))
    oval("Brooch center", metal, (0.127, -0.132, 1.282), (0.020, 0.010, 0.021))
    limb("Bedroll", linen, (-0.166, 0.187, 1.187), (0.166, 0.187, 1.116), 0.069, 0.069, 10)
    for x in (-0.097, 0.097):
        z = 1.152 - x * 0.21
        limb("Bedroll strap", leather, (x - 0.014, 0.187, z + 0.003), (x + 0.014, 0.187, z - 0.003), 0.073, 0.073)

    body = list(bpy.context.scene.objects)
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
    root = bpy.context.object
    root.name = "Traveler"
    for obj in body:
        obj.parent = root
    bpy.context.view_layer.update()
    bounds = [obj.matrix_world @ Vector(corner) for obj in body for corner in obj.bound_box]
    assert abs(min(v.z for v in bounds)) < 0.001 and 1.60 < max(v.z for v in bounds) < 1.69


def export_glb(name):
    bpy.ops.export_scene.gltf(
        filepath=str(RUNTIME / f"{name}.glb"), export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
    )


def build_original(name, build):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    collection = bpy.data.collections.new(f"COL_Harbor_{name.title()}")
    bpy.context.scene.collection.children.link(collection)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[collection.name]
    build()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / f"{name}.blend"), compress=True)
    export_glb(name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dummy", type=Path, required=True, help="Read-only delivered dummy.blend")
    parser.add_argument("--asset", choices=("all", "stage", "traveler", "dummy"), default="all")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    SOURCE.mkdir(parents=True, exist_ok=True)
    RUNTIME.mkdir(parents=True, exist_ok=True)
    if args.asset in ("all", "dummy"):
        bpy.ops.wm.open_mainfile(filepath=str(args.dummy.resolve()), use_scripts=False)
        bpy.ops.object.select_all(action="DESELECT")
        collection = bpy.data.collections["COL_Runehaven_Dummy"]
        assert bpy.data.images["T_Dummy_BaseColor_1024"].packed_file
        for obj in collection.all_objects:
            obj.select_set(True)
        export_glb("dummy")
    for name, build in (("stage", stage), ("traveler", traveler)):
        if args.asset in ("all", name):
            build_original(name, build)


if __name__ == "__main__":
    main()
