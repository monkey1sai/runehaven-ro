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


def stage_surfaces():
    import numpy as np
    from numpy import sin as wave

    size = 256
    samples = np.arange(size) * (2 * pi / size)
    x, y = np.meshgrid(samples, samples)
    rng = np.random.default_rng(83)
    grain = rng.normal(0, 1, x.shape)

    def image(name, channels, data_map=False):
        pixels = np.ones((size, size, 4), dtype=np.float32)
        for i, channel in enumerate(channels):
            pixels[:, :, i] = np.clip(channel, 0, 1)
        texture = bpy.data.images.new(name, width=size, height=size, alpha=False)
        if data_map:
            texture.colorspace_settings.name = "Non-Color"
        texture.pixels.foreach_set(pixels.ravel())
        texture.pack()
        return texture

    def surface(name, channels, height, strength):
        du = np.roll(height, 1, 1) - np.roll(height, -1, 1)
        dv = np.roll(height, 1, 0) - np.roll(height, -1, 0)
        length = np.sqrt(1 + du**2 + dv**2)
        return (image(f"{name} / colour", channels),
                image(f"{name} / relief", (0.5 + 0.5 * du / length, 0.5 + 0.5 * dv / length,
                                             0.5 + 0.5 / length), data_map=True),
                strength)

    clouds = 0.43 * wave(x + 2 * y) + 0.27 * wave(3 * x - y) + 0.3 * wave(4 * x + y)
    aggregate = wave(43 * x + 28 * y + 1.2 * clouds) * wave(32 * x - 44 * y)
    grain_pits = np.minimum(0, grain + 0.8)
    stone = 0.90 + 0.068 * clouds + 0.04 * aggregate + 0.038 * grain_pits
    wood_bend = 0.78 * wave(y + x) + 0.48 * wave(3 * y - x)
    growth_rings = wave(25 * x + 2 * y + wood_bend) + 0.34 * wave(53 * x - 3 * y + wood_bend)
    wood = 0.86 + 0.068 * growth_rings + 0.034 * clouds + 0.018 * grain
    weave = wave(42 * x) * wave(43 * y)
    cloth = 0.86 + 0.045 * weave + 0.093 * clouds
    cross_current = wave(5 * x - 3 * y + 1.4 * wave(2 * x + y))
    swell = 0.48 * wave(2 * x + 9 * y + 2.8 * wave(3 * x - 2 * y))
    swell += 0.26 * wave(14 * y - 4 * x - 1.7 * wave(4 * x - 2 * y))
    capillary = 0.23 * wave(23 * y + 7 * x + 2.6 * clouds) * cross_current
    glint = np.maximum(0, swell + capillary - 0.47) * np.maximum(0.12, 0.57 + 0.43 * cross_current)
    water = 0.82 + 0.10 * (0.61 + 0.39 * cross_current) * swell + 0.058 * clouds
    return {
        "stone": surface("Pitted limestone", (stone + 0.032 * clouds, stone, stone - 0.045 * clouds),
                         0.48 * aggregate + 0.21 * grain_pits + 1.17 * clouds, 0.22),
        "wood": surface("Longitudinal cedar grain", (wood + 0.032 * clouds, wood, wood - 0.048 * clouds),
                        0.54 * growth_rings + 0.08 * grain, 0.21),
        "cloth": surface("Dyed linen weave", (cloth, cloth, cloth), 0.31 * weave, 0.16),
        "water": surface("Harbor tidal swells", (water + 0.20 * glint, water + 0.13 * glint, water + 0.10 * glint),
                         0.51 * swell + 0.23 * capillary, 0.33),
    }


def stage_material(mat, surface, vertex_tint=None):
    color_map, normal_map, strength = surface
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.location = (380, 130)
    color = nodes.new("ShaderNodeTexImage")
    color.image = color_map
    color.location = (-640, 320)
    def multiply_color():
        node = nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        node.blend_type = "MULTIPLY"
        node.clamp_result = False
        node.inputs[0].default_value = 1
        return node

    tint = multiply_color()
    tint.inputs[7].default_value = mat.diffuse_color
    tint.location = (0, 320)
    color_out = color.outputs["Color"]
    if vertex_tint:
        wear = nodes.new("ShaderNodeVertexColor")
        wear.layer_name = vertex_tint
        wear.location = (-640, 70)
        multiply = multiply_color()
        multiply.location = (-310, 320)
        links.new(color_out, multiply.inputs[6])
        links.new(wear.outputs["Color"], multiply.inputs[7])
        color_out = multiply.outputs[2]
    links.new(color_out, tint.inputs[6])
    links.new(tint.outputs[2], shader.inputs["Base Color"])

    normal_image = nodes.new("ShaderNodeTexImage")
    normal_image.image = normal_map
    normal_image.location = (-640, -290)
    normal = nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value = strength
    normal.location = (-10, -100)
    links.new(normal_image.outputs["Color"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], shader.inputs["Normal"])


def projected_uv(obj, repeat):
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new(name="Surface UV")
    for face in obj.data.polygons:
        # Use the dominant face axis so little bevels inherit texture from the adjoining surface.
        axis = max(range(3), key=lambda n: abs(face.normal[n]))
        u, v = ((1, 2), (0, 2), (0, 1))[axis]
        for loop in face.loop_indices:
            p = obj.matrix_world @ obj.data.vertices[obj.data.loops[loop].vertex_index].co
            uv.data[loop].uv = (p[u] / repeat[0], p[v] / repeat[1])


def ground(rng, surface):
    mortar = material("Limestone joints", (0.145, 0.147, 0.121), 0.94)
    stone = material("Weathered golden limestone", (0.48, 0.423, 0.326), 0.76)
    blue = material("Blue slate inlay", (0.235, 0.335, 0.353), 0.68)
    ochre = material("Ochre stone inlay", (0.53, 0.414, 0.273), 0.73)
    materials = [mortar, stone, blue, ochre]
    for mat in materials:
        stage_material(mat, surface, vertex_tint="Stone wear")
    tiles, faces, slots, shades = [], [], [], []
    for row in range(16):
        bottom = -4 + 0.5 * row
        cuts = [-6] + [-6 + 0.5 * col + (row % 2) * 0.25 for col in range(1, 24)] + [6]
        for left, right in zip(cuts, cuts[1:]):
            top = bottom + 0.5
            gap = rng.uniform(0.0055, 0.0125)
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
            crown = [(u + 0.10 * (x - u), v + 0.10 * (y - v)) for u, v in inner]
            index = len(tiles)
            tiles.extend((u, v, 0) for u, v in border + inner + crown)
            stone_tone = rng.uniform(0.64, 0.98)
            shades.extend([0.79] * 4)
            shades.extend(stone_tone * rng.uniform(0.66, 0.86) for _ in inner)
            shades.extend(stone_tone * rng.uniform(0.91, 1.0) for _ in crown)
            tile_mat = 1
            ring = max(abs(x) + 0.45 * abs(y), abs(y) + 0.45 * abs(x))
            if 1.53 <= ring <= 2.02 or (abs(x) >= 5.4 and 0 < row < 15) or row in (0, 15):
                tile_mat = 2
            elif 2.02 < ring <= 2.37:
                tile_mat = 3
            faces.extend(tuple(index + n for n in face) for face in (
                (0, 1, 5, 4, 11), (1, 2, 7, 6, 5), (2, 3, 9, 8, 7),
                (3, 0, 11, 10, 9),
            ))
            for n in range(8):
                nxt = (n + 1) % 8
                faces.append(tuple(index + v for v in (4 + n, 4 + nxt, 12 + nxt, 12 + n)))
            faces.append(tuple(index + n for n in range(12, 20)))
            slots.extend([0] * 4 + [tile_mat] * 9)
    obj = mesh("Ground_Courtyard", tiles, faces, materials)
    for face, slot in zip(obj.data.polygons, slots):
        face.material_index = slot
    projected_uv(obj, (1.57, 1.57))
    stain = obj.data.color_attributes.new(name="Stone wear", type="FLOAT_COLOR", domain="POINT")
    stain.data.foreach_set("color", [c for shade in shades for c in (shade, shade, shade, 1)])
    return obj


def stage():
    rng = Random(17)
    surfaces = stage_surfaces()
    floor = ground(rng, surfaces["stone"])
    assert all(v.co.z == 0 for v in floor.data.vertices)
    assert tuple(round(v, 4) for v in floor.dimensions) == (12, 8, 0)

    foundation = material("Harbor foundation", (0.18, 0.205, 0.188))
    limestone = [material(f"Limestone block {i + 1}", color) for i, color in enumerate((
        (0.32, 0.35, 0.34), (0.42, 0.405, 0.34), (0.26, 0.31, 0.305), (0.46, 0.442, 0.37),
    ))]
    coping = material("Pale coping", (0.51, 0.456, 0.365), 0.67)
    sea = material("Harbor tidal water", (0.055, 0.218, 0.254), 0.29)
    ripple = material("Silver waterline", (0.078, 0.265, 0.286), 0.32)
    scrub = material("Salt grass", (0.19, 0.28, 0.12))
    scrub_tips = material("Reed tips", (0.50, 0.45, 0.16))
    timber = material("Salt-weathered cedar", (0.27, 0.14, 0.070))
    end_grain = material("Cedar trim", (0.41, 0.24, 0.109))
    iron = material("Oxidised dark bronze", (0.073, 0.081, 0.076), 0.38, 0.62)
    amber = material("Amber glass", (0.95, 0.51, 0.16), 0.23)
    shader = next(node for node in amber.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Emission Color"].default_value = (0.95, 0.38, 0.067, 1)
    shader.inputs["Emission Strength"].default_value = 0.78
    banner = material("Harbor indigo cloth", (0.047, 0.156, 0.174))
    brass = material("Cloth embroidery", (0.76, 0.491, 0.218), 0.7)

    for mat in (foundation, *limestone, coping):
        stage_material(mat, surfaces["stone"])
    for mat in (timber, end_grain):
        stage_material(mat, surfaces["wood"])
    for mat in (banner, brass):
        stage_material(mat, surfaces["cloth"])
    stage_material(sea, surfaces["water"], vertex_tint="Water depth")

    platform = box("Quay_Platform", foundation, (0, 0.18, -0.24), (13.4, 9.25, 0.464), 0.075)
    bpy.ops.object.modifier_apply(modifier=platform.modifiers[0].name)
    projected_uv(platform, (1.4, 1.4))

    water_columns, water_rows = 30, 32
    water_vertices = [(4.4 * i - 66, 3.1 * j - 24, -0.41)
                      for j in range(water_rows) for i in range(water_columns + 1)]
    water_faces = [(n, n + 1, n + water_columns + 2, n + water_columns + 1)
                   for n in range(len(water_vertices) - water_columns - 1) if (n + 1) % (water_columns + 1)]
    water = mesh("Harbor_Water", water_vertices, water_faces, [sea])
    projected_uv(water, (14.2, 6.3))
    depth = water.data.color_attributes.new(name="Water depth", type="FLOAT_COLOR", domain="POINT")
    for value, (x, y, _) in zip(depth.data, water_vertices):
        shore = max(0, 1 - (max(abs(x) * 0.74, abs(y) * 0.95) / 31) ** 1.4)
        shift = 0.05 * sin(0.32 * x + 0.17 * y)
        value.color = (0.64 + 0.23 * shore + shift, 0.78 + 0.20 * shore + shift, 0.91 + shift, 1)
    wave_objects = []
    for i in range(31):
        x, y = rng.uniform(-19, 19), rng.uniform(5.8, 28)
        length = rng.uniform(0.18, 0.88)
        width = rng.uniform(0.009, 0.022)
        wave_objects.append(mesh(f"Water crest {i}", [
            (x - length, y - 0.04, -0.407), (x - 0.3 * length, y - width, -0.407),
            (x + 0.3 * length, y - width, -0.407), (x + length, y + 0.028, -0.407),
            (x + 0.3 * length, y + 0.69 * width, -0.407), (x - 0.3 * length, y + width, -0.407),
        ], [(0, 1, 2, 3, 4, 5)], [ripple]))
    batch("Harbor_Ripples", wave_objects)

    stonework = []
    # The rear wall frames the arena, leaving the camera side and backswept entrance open.
    wall_runs = [(x, 4.35, False) for x in (-5.88, -5.24, -4.60, -3.96, -3.32, -2.68, -2.04,
                                             2.04, 2.68, 3.32, 3.96, 4.60, 5.24, 5.88)]
    wall_runs += [(s * 6.29, y, True) for s in (-1, 1) for y in (-1.3, -0.66, -0.02, 0.62, 1.26, 1.9, 2.54, 3.18, 3.82)]
    for i, (x, y, sideways) in enumerate(wall_runs):
        for course in range(2):
            # Alternating cut points keep the top course within the original wall envelope.
            cut = 0.30 if course == 0 else (0.19 if i % 2 else 0.40)
            for start, end in ((-0.3125, cut - 0.318), (cut - 0.309, 0.3125)):
                offset = (start + end) * 0.5
                center = (x, y + offset) if sideways else (x + offset, y)
                size = (0.378, end - start) if sideways else (end - start, 0.378)
                brick = box(f"Dressed quay ashlar {i}-{course}", rng.choice(limestone),
                            (*center, 0.13 + 0.255 * course), (*size, 0.248), rng.uniform(0.014, 0.026))
                brick.modifiers[0].segments = 2
                stonework.append(brick)
        cap = (0.47, 0.642) if sideways else (0.642, 0.47)
        coping_stone = box(f"Rounded quay cap {i}", coping, (x, y, 0.54), (*cap, 0.10), 0.029)
        coping_stone.modifiers[0].segments = 3
        stonework.append(coping_stone)

    fixtures = []
    for x in (-1.43, 1.43):
        stonework.append(box("Gate plinth", limestone[2], (x, 4.47, 0.16), (0.57, 0.67, 0.33), 0.05))
        for course in range(4):
            stonework.append(box("Gate pier", limestone[course], (x, 4.47, 0.44 + course * 0.235),
                                 (0.43, 0.52, 0.228), 0.037))
        stonework.append(box("Gate capital", coping, (x, 4.47, 1.27), (0.64, 0.68, 0.15), 0.065))
        fixtures.extend((box("Lantern base", iron, (x, 4.47, 1.38), (0.25, 0.25, 0.11)),
                         box("Lantern glass", amber, (x, 4.47, 1.54), (0.17, 0.17, 0.25), 0.017),
                         limb("Lantern eave", iron, (x, 4.47, 1.67), (x, 4.47, 1.70), 0.18, 0.18, 8),
                         limb("Lantern roof", iron, (x, 4.47, 1.70), (x, 4.47, 1.825), 0.17, 0.024, 8),
                         oval("Lantern finial", brass, (x, 4.47, 1.826), (0.031, 0.031, 0.043))))
        for dx in (-0.095, 0.095):
            for dy in (-0.095, 0.095):
                fixtures.append(box("Lantern mullion", iron, (x + dx, 4.47 + dy, 1.53), (0.023, 0.023, 0.26), 0.004))
        fixtures.append(box("Lantern sash", iron, (x, 4.47, 1.512), (0.205, 0.205, 0.020), 0.006))
    batch("Quay_Stonework", stonework)
    batch("Gate_Lanterns", fixtures)

    cloth_parts = []
    for x in (-3.23, 3.23):
        y = 4.62
        cloth_parts.extend((limb("Banner pole", timber, (x, y, 0), (x, y, 2.20), 0.083, 0.055),
                            limb("Banner crosspiece", end_grain, (x - 0.44, y, 2.00), (x + 0.44, y, 2.00), 0.035, 0.035),
                            limb("Banner finial", brass, (x, y, 2.20), (x, y, 2.30), 0.065, 0.006)))
        def drape(u, v, inset=0):
            return (x + u * (0.349 - 0.025 * v) + 0.087 * v**2,
                    y - 0.047 - 0.106 * v**2 + 0.030 * sin(5.1 * u + 1.62 * v) * v - inset,
                    2.00 - v * (0.86 - 0.14 * abs(u)))

        stitches = [-1, -0.95, -0.78, -0.56, -0.30, 0, 0.30, 0.56, 0.78, 0.95, 1]
        width = len(stitches)
        rows = [0, 0.028, 0.20, 0.38, 0.58, 0.78, 0.97, 1]
        cloth = mesh("Tailored compass pennant", [drape(u, v) for v in rows for u in stitches],
                     [(n, n + width, n + width + 1, n + 1)
                      for n in range(width * (len(rows) - 1)) if (n + 1) % width], [banner, brass])
        for face in cloth.data.polygons:
            face.use_smooth = True
            if face.index < width - 1 or face.index >= (width - 1) * (len(rows) - 2) or face.index % (width - 1) in (0, width - 2):
                face.material_index = 1
        cloth_parts.append(cloth)
        needles = []
        for i in range(8):
            a = i * pi / 4
            radius = 0.54 if i % 2 == 0 else 0.16
            needles.append(drape(radius * cos(a), 0.53 - radius * sin(a) * 0.64, 0.008))
        cloth_parts.append(mesh("Embroidered wind rose", [drape(0, 0.53, 0.009), *needles],
                                [(0, i + 1, (i + 1) % 8 + 1) for i in range(8)], [brass]))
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
    for name, repeat in (
        ("Quay_Stonework", (1.33, 1.33)), ("Gate_Lanterns", (0.68, 0.68)),
        ("Harbor_Banners", (0.67, 0.67)), ("Quay_Supplies", (0.54, 1.39)), ("Quay_Reeds", (0.85, 0.85)),
    ):
        projected_uv(bpy.data.objects[name], repeat)
    harbor_backdrop(rng, surfaces, limestone, coping, timber, end_grain, iron, amber, brass)


def harbor_backdrop(rng, surfaces, limestone, coping, timber, end_grain, iron, amber, brass):
    distance_rock = material("Salt-stained coastal schist", (0.19, 0.248, 0.237), 0.86)
    heather = material("Coastal heather", (0.22, 0.292, 0.213), 0.9)
    horizon = material("Bluegrass on outlying island", (0.142, 0.217, 0.220), 0.92)
    stage_material(distance_rock, surfaces["stone"])
    stage_material(heather, surfaces["stone"])
    stage_material(horizon, surfaces["stone"])

    terrain = []
    for x0, x1, y0, extent, elevation, phase, cover in (
        (-37, -5.6, 17.0, 20, 3.9, 0.9, heather), (8.2, 43, 25.2, 24, 4.4, 2.7, heather),
        (-32, 6.8, 42.0, 15, 4.1, 1.7, horizon), (2.1, 26.5, 48.1, 10, 2.6, -0.8, horizon),
    ):
        vertices = []
        segments = 33
        for i in range(segments):
            t = i / (segments - 1)
            land = sin(pi * t) ** 0.91
            x = x0 + (x1 - x0) * t
            y = y0 + 4.3 * cos(2.34 * pi * t + phase) + 1.67 * sin(9.0 * t + phase)
            height = elevation * land * (0.66 + 0.18 * sin(17 * t + phase) + 0.15 * cos(8 * t))
            detail = 0.10 * sin(i * 2.64 + phase)
            vertices.extend([
                (x, y, -0.52), (x + detail, y + 0.34 + 0.65 * land, 0.07 + 0.30 * land),
                (x - detail, y + extent * 0.16, (height + detail) * 0.52),
                (x + detail, y + extent * 0.39, height + detail),
                (x, y + extent * 0.62, height * 0.64), (x, y + extent, -0.55),
            ])
        faces = [(6 * i + j, 6 * (i + 1) + j, 6 * (i + 1) + j + 1, 6 * i + j + 1)
                 for i in range(segments - 1) for j in range(5)]
        cliffs = mesh("Eroded inlet landform", vertices, faces, [distance_rock, cover])
        for face in cliffs.data.polygons:
            face.material_index = int(face.index % 5 >= 2)
            face.use_smooth = face.material_index == 1
        terrain.append(cliffs)
    for i in range(15):
        x = rng.uniform(-13, -7) if i < 9 else rng.uniform(7.7, 17)
        y = rng.uniform(16, 19.4) if i < 9 else rng.uniform(23, 25)
        rock = shape("Tide-worn shoreline boulder", bpy.ops.mesh.primitive_ico_sphere_add, distance_rock,
                     (x, y, -0.22), (rng.uniform(0.62, 1.51), rng.uniform(0.45, 0.87),
                                      rng.uniform(0.18, 0.54)), subdivisions=2)
        rock.rotation_euler.z = rng.uniform(0, pi)
        terrain.append(rock)
    batch("Harbor_Headlands", terrain)

    pier = []
    pier_x = 4.92
    for i in range(19):
        y = 4.90 + i * 0.298
        pier.append(box("Dock deck cedar plank", rng.choice((timber, end_grain)), (pier_x, y, -0.052),
                        (rng.uniform(1.53, 1.61), 0.279, 0.109), 0.014))
    for x in (pier_x - 0.67, pier_x + 0.67):
        pier.append(box("Dock longitudinal beam", timber, (x, 7.61, -0.14), (0.13, 5.65, 0.15), 0.024))
        for y in (5.30, 6.87, 8.55, 10.11):
            top = rng.uniform(0.40, 0.53)
            pier.extend((limb("Pier piling", timber, (x, y, -0.66), (x, y, top), 0.11, 0.084),
                         limb("Piling bronze band", iron, (x, y, top - 0.130), (x, y, top - 0.09), 0.089, 0.089)))
    batch("Harbor_Pier", pier)

    boat_x, boat_y = 2.20, 15.96
    hull_clinker = material("Oiled sailboat strakes", (0.105, 0.113, 0.086), 0.53)
    cream = material("Unbleached sailcloth", (0.69, 0.556, 0.365), 0.83)
    sail_seam = material("Sail seams", (0.53, 0.420, 0.281), 0.82)
    stage_material(hull_clinker, surfaces["wood"])
    stage_material(cream, surfaces["cloth"])
    stage_material(sail_seam, surfaces["cloth"])

    def aboard(x, y, z):
        return boat_x + x * 0.96 - y * 0.28, boat_y + x * 0.28 + y * 0.96, z

    def rail_ring(length, width, height, keel):
        return [aboard(length * cos(a), width * sin(a) * (1 - 0.17 * cos(2 * a)),
                       height + keel * cos(a)**4) for a in (i * pi / 14 for i in range(28))]

    boat_verts = [p for dimensions in ((1.52, 0.41, -0.53, 0.17), (1.78, 0.54, -0.23, 0.18),
                                       (1.89, 0.61, -0.03, 0.22), (1.91, 0.64, 0.045, 0.22))
                  for p in rail_ring(*dimensions)]
    boat_faces = [(i, 28 * (i // 28) + (i + 1) % 28, 28 * (i // 28 + 1) + (i + 1) % 28, i + 28)
                  for i in range(84)]
    boat_faces.append(tuple(range(84, 112)))
    hull = mesh("Carvel fishing cutter", boat_verts, boat_faces, [hull_clinker, end_grain, timber])
    for face in hull.data.polygons:
        face.material_index = 2 if face.index == 84 else int(face.index >= 56)
        face.use_smooth = face.index < 84
    mast_base, masthead = aboard(0.04, 0, 0.02), aboard(0.07, 0, 3.10)
    boat = [hull, limb("Sailboat mast", timber, mast_base, masthead, 0.065, 0.033)]
    boat.append(limb("Main sail boom", timber, aboard(-0.01, 0.02, 0.70), aboard(-1.49, 0.06, 0.60), 0.038, 0.027))
    for target_x in (-1.72, 1.77):
        boat.append(limb("Standing rigging", iron, masthead, aboard(target_x, 0, 0.19), 0.009, 0.009, 5))
    for tail, tip, base, height in ((-1.42, -0.04, 0.72, 3.0), (1.68, 0.19, 0.43, 2.58)):
        sail_rows, sail_cols = 9, 7
        vertices = []
        for i in range(sail_rows):
            t = i / (sail_rows - 1)
            for j in range(sail_cols):
                u = j / (sail_cols - 1)
                q = 1 - 0.98 * t
                vertices.append(aboard(tip + u * (tail - tip) * q,
                                       0.085 - 0.32 * sin(pi * u) * sin(pi * (0.20 + 0.80 * t)),
                                       base + t * (height - base) - 0.104 * u * q))
        sail = mesh("Billowing stitched sail", vertices,
                    [(n, n + sail_cols, n + sail_cols + 1, n + 1)
                     for n in range(sail_cols * (sail_rows - 1)) if (n + 1) % sail_cols], [cream, sail_seam])
        for face in sail.data.polygons:
            face.use_smooth = True
            face.material_index = int(face.index % (sail_cols - 1) == sail_cols - 2)
        cream.use_backface_culling = False
        boat.append(sail)
    batch("Harbor_Sailboat", boat)

    bx, by = -9.55, 17.9
    beacon = [
        limb("Beacon footing", distance_rock, (bx, by, -0.43), (bx, by, 0.36), 1.24, 1.06, 12),
        limb("Beacon plinth", limestone[2], (bx, by, 0.24), (bx, by, 0.79), 0.82, 0.76, 16),
    ]
    for course in range(14):
        z = 0.77 + 0.225 * course
        lower = 0.76 - 0.017 * course
        ashlar = limestone[1] if course % 5 in (0, 1) else coping
        beacon.append(limb("Beacon tower ashlar ring", ashlar, (bx, by, z), (bx, by, z + 0.215),
                           lower, lower - 0.016, 16))
    beacon.extend((
        limb("Beacon balcony", coping, (bx, by, 3.87), (bx, by, 4.08), 0.57, 0.78, 16),
        limb("Beacon drum", iron, (bx, by, 4.07), (bx, by, 4.25), 0.57, 0.53, 12),
        limb("Beacon lens", amber, (bx, by, 4.21), (bx, by, 4.64), 0.41, 0.39, 12),
        limb("Beacon roof", iron, (bx, by, 4.64), (bx, by, 4.99), 0.62, 0.070, 12),
        oval("Beacon ridge finial", brass, (bx, by, 5.02), (0.093, 0.093, 0.10)),
    ))
    for i in range(8):
        a = 2 * pi * i / 8
        x, y = bx + 0.42 * cos(a), by + 0.42 * sin(a)
        beacon.append(limb("Beacon glazing stile", iron, (x, y, 4.20), (x, y, 4.68), 0.026, 0.023, 6))
    for z in (1.43, 2.58, 3.38):
        radius = 0.79 - (z - 0.60) * 0.075
        beacon.append(box("Beacon slit window", iron, (bx, by - radius, z), (0.14, 0.037, 0.25), 0.009))
        beacon.append(box("Beacon slit stone sill", coping, (bx, by - radius - 0.025, z - 0.137),
                          (0.21, 0.102, 0.06), 0.012))
    batch("Harbor_Beacon", beacon)
    for name, repeat in (
        ("Harbor_Pier", (0.62, 1.92)), ("Harbor_Sailboat", (0.68, 0.65)),
        ("Harbor_Headlands", (7.1, 7.1)), ("Harbor_Beacon", (1.24, 1.24)),
    ):
        projected_uv(bpy.data.objects[name], repeat)


def traveler():
    from math import exp

    leather = material("Burnished walnut leather", (0.122, 0.059, 0.035), 0.52)
    welt = material("Saddle leather edge", (0.239, 0.103, 0.048), 0.64)
    twill = material("Ink-grey twill", (0.042, 0.058, 0.068), 0.86)
    linen = material("Oat linen", (0.56, 0.40, 0.26), 0.81)
    wool = material("Wine-red wool", (0.286, 0.027, 0.047), 0.69)
    lining = material("Cranberry cloak lining", (0.089, 0.011, 0.026), 0.80)
    piping = material("Rust-red woven binding", (0.401, 0.056, 0.060), 0.72)
    thread = material("Honey-gold embroidery", (0.67, 0.371, 0.113), 0.70)
    skin = material("Warm terracotta skin", (0.60, 0.309, 0.186), 0.57)
    lip = material("Soft rose mouth", (0.32, 0.093, 0.075), 0.61)
    hair = material("Chestnut hair", (0.064, 0.025, 0.019), 0.46)
    hair_light = material("Copper hair ribbon", (0.139, 0.055, 0.030), 0.54)
    sclera = material("Ivory eye white", (0.70, 0.632, 0.53), 0.42)
    iris = material("Hazel iris", (0.167, 0.143, 0.054), 0.38)
    brass = material("Honey brass hardware", (0.69, 0.395, 0.104), 0.39, 0.39)
    enamel = material("Midnight blue compass enamel", (0.036, 0.11, 0.147), 0.33, 0.19)

    def smooth(obj):
        for face in obj.data.polygons:
            face.use_smooth = True
        return obj

    def soft_oval(name, mat, center, size):
        segments, rings = (20, 12) if max(size) > 0.03 else (12, 8)
        return smooth(shape(name, bpy.ops.mesh.primitive_uv_sphere_add, mat, center, size,
                            segments=segments, ring_count=rings))

    def samples(points, steps):
        points = [Vector(point) for point in points]
        for i, (a, b) in enumerate(zip(points, points[1:])):
            m = (b - points[max(0, i - 1)]) * 0.5
            n = (points[min(i + 2, len(points) - 1)] - a) * 0.5
            for step in range(steps):
                t = step / steps
                yield a * (2*t**3 - 3*t**2 + 1) + b * (3*t**2 - 2*t**3) + m * (t**3 - 2*t**2 + t) + n * (t**3 - t**2)
        yield points[-1]

    def shell(name, mat, rows, wrap=False, caps=False, flip=False, rim=None):
        width = len(rows[0])
        faces = []
        for row in range(len(rows) - 1):
            for i in range(width if wrap else width - 1):
                a = row * width + i
                b = row * width + (i + 1) % width
                faces.append((a, b, b + width, a + width))
        if caps:
            end = (len(rows) - 1) * width
            faces.extend((tuple(reversed(range(width))), tuple(range(end, end + width))))
        if flip:
            faces = [tuple(reversed(face)) for face in faces]
        obj = smooth(mesh(name, [p for row in rows for p in row], faces, [mat] + ([rim] if rim else [])))
        if caps:
            for face in list(obj.data.polygons)[-2:]:
                face.use_smooth = False
        if rim:
            seam = obj.modifiers.new("Turned fabric edge", "SOLIDIFY")
            seam.thickness = 0.009
            seam.material_offset = 1
            seam.material_offset_rim = 1
        return obj

    def tailored(name, mat, profiles, sides=24):
        rows = []
        for x, y, z, rx, ry in samples(profiles, 2):
            rows.append([(x + rx * sin(a), y - ry * cos(a), z)
                         for a in (2 * pi * i / sides for i in range(sides))])
        return shell(name, mat, rows, wrap=True, caps=True)

    def cord(name, mat, points, radius, closed=False, sides=6, tapered=False):
        points = [Vector(point) for point in points]
        if closed:
            points.append(points[0])
        rows = []
        for i, point in enumerate(points):
            before = points[i - 1] if i or closed else points[0]
            if closed and i == 0:
                before = points[-2]
            after = points[i + 1] if i + 1 < len(points) else points[1 if closed else i]
            tangent = (after - before).normalized()
            guide = Vector((0, 1, 0)) if abs(tangent.y) < 0.92 else Vector((0, 0, 1))
            axis = tangent.cross(guide).normalized()
            cross = tangent.cross(axis).normalized()
            thickness = radius * min(1, (min(i, len(points) - i - 1) + 0.5) / 3) if tapered else radius
            rows.append([point + thickness * (axis * cos(a) + cross * sin(a))
                         for a in (2 * pi * j / sides for j in range(sides))])
        return shell(name, mat, rows, wrap=True, caps=not closed)

    # +Z up and -Y forward. The boot outsoles define the ground pivot.
    for side in (-1, 1):
        x = side * 0.125
        tailored("Twill trouser", twill, [
            (x, -0.019, 0.45, 0.065, 0.072), (x, -0.020, 0.56, 0.079, 0.083),
            (x, 0.002, 0.71, 0.096, 0.102), (side * 0.099, 0.011, 0.88, 0.106, 0.110),
        ])
        foot = x * 1.12
        # The swept boot profile includes the toe box and tapers through the ankle.
        for name, mat, profile in (
            ("Layered outsole", twill, [(0, 0.088, 0.139), (0.010, 0.091, 0.143), (0.028, 0.090, 0.142)]),
            ("Stacked leather welt", welt, [(0.027, 0.089, 0.141), (0.037, 0.089, 0.139)]),
        ):
            tailored(name, mat, [(foot, -0.061, z, rx, ry) for z, rx, ry in profile])
        tailored("Turned leather boot", leather, [
            (foot, -0.061, 0.036, 0.086, 0.135), (foot, -0.054, 0.078, 0.084, 0.134),
            (foot, -0.007, 0.136, 0.074, 0.090), (foot, 0.019, 0.218, 0.070, 0.077),
            (x, 0.005, 0.355, 0.081, 0.084), (x, -0.015, 0.461, 0.089, 0.091),
        ])
        tailored("Folded boot cuff", welt, [
            (x, -0.012, 0.416, 0.083, 0.089), (x, -0.015, 0.435, 0.091, 0.096),
            (x, -0.015, 0.478, 0.091, 0.097), (x, -0.015, 0.488, 0.084, 0.089),
        ])

        tailored("Gathered linen sleeve", linen, [
            (side * 0.308, -0.058, 0.883, 0.042, 0.042), (side * 0.303, -0.036, 0.951, 0.054, 0.059),
            (side * 0.290, -0.006, 1.023, 0.069, 0.067), (side * 0.244, -0.002, 1.131, 0.084, 0.084),
            (side * 0.205, 0.015, 1.238, 0.080, 0.085),
        ])
        tailored("Cut leather vambrace", leather, [
            (side * 0.308, -0.059, 0.863, 0.049, 0.051), (side * 0.309, -0.053, 0.881, 0.051, 0.053),
            (side * 0.301, -0.035, 0.945, 0.064, 0.071), (side * 0.298, -0.028, 0.967, 0.062, 0.066),
        ])
        bracer = [(side * 0.308 + 0.051 * sin(a), -0.057 - 0.054 * cos(a), 0.872 + 0.003 * cos(a))
                  for a in (2 * pi * i / 32 for i in range(32))]
        cord("Vambrace bound edge", welt, bracer, 0.004, closed=True)
        hand = soft_oval("Relaxed hand", skin, (side * 0.309, -0.065, 0.821), (0.039, 0.033, 0.054))
        hand.rotation_euler.y = side * 0.155
        thumb = soft_oval("Resting thumb", skin, (side * 0.281, -0.083, 0.831), (0.017, 0.021, 0.030))
        thumb.rotation_euler.y = side * 0.28

    tailored("Linen travel coat", linen, [
        (0, 0.009, 0.773, 0.247, 0.157), (0, 0.005, 0.841, 0.235, 0.154),
        (0, -0.010, 0.933, 0.177, 0.129), (0, -0.009, 1.069, 0.195, 0.133),
        (0, 0.001, 1.187, 0.224, 0.141), (0, 0.017, 1.278, 0.180, 0.115),
        (0, -0.007, 1.323, 0.075, 0.076),
    ])
    cord("Tailored coat placket", welt, list(samples([
        (0.025, -0.149, 0.788), (0.019, -0.151, 0.855), (0.020, -0.140, 1.019),
        (0.014, -0.142, 1.164), (0.0, -0.106, 1.278),
    ], 4)), 0.008)
    buttons = [soft_oval("Coat stud", brass, (0.020, y, z), (0.010, 0.0045, 0.010))
               for z, y in ((0.812, -0.161), (0.856, -0.157), (1.015, -0.149), (1.064, -0.149),
                            (1.112, -0.149), (1.160, -0.149))]
    batch("Coat fasteners", buttons)

    tailored("Leather waist belt", leather, [
        (0, -0.010, 0.907, 0.192, 0.144), (0, -0.010, 0.920, 0.198, 0.148),
        (0, -0.010, 0.959, 0.189, 0.145), (0, -0.010, 0.969, 0.184, 0.142),
    ])
    buckle = [(0.035 + 0.034 * cos(a), -0.162, 0.939 + 0.025 * sin(a))
              for a in (2 * pi * i / 24 for i in range(24))]
    cord("Waist buckle", brass, buckle, 0.006, closed=True)
    cord("Buckle tongue", brass, [(0.009, -0.163, 0.939), (0.040, -0.176, 0.941), (0.067, -0.163, 0.942)], 0.004)
    box("Leather map case", leather, (-0.196, -0.075, 0.861), (0.104, 0.136, 0.159), 0.020)
    box("Fold-over map case flap", welt, (-0.200, -0.135, 0.904), (0.096, 0.024, 0.071), 0.010)
    soft_oval("Map case stud", brass, (-0.200, -0.150, 0.883), (0.012, 0.005, 0.012))

    # Soft, deeper folds fall from the shoulder seams to the scalloped hem.
    cloak_rows = []
    segments = 40
    for z, width, depth, span, gather, hem in samples([
        (1.325, 0.131, 0.098, 2.78, 0.002, 0.005), (1.277, 0.265, 0.180, 2.68, 0.005, 0.014),
        (1.207, 0.353, 0.216, 2.47, 0.010, 0.016), (1.105, 0.381, 0.221, 2.24, 0.010, 0.014),
        (0.997, 0.384, 0.231, 1.91, 0.016, 0.009), (0.894, 0.379, 0.242, 1.74, 0.021, 0.012),
        (0.770, 0.366, 0.267, 1.65, 0.031, 0.019), (0.569, 0.365, 0.288, 1.64, 0.042, 0.038),
        (0.405, 0.378, 0.311, 1.74, 0.046, 0.045),
    ], 3):
        row = []
        for i in range(segments + 1):
            u = 2 * i / segments - 1
            a = u * span
            fold = gather * (0.66 * cos(12.9 * u + 0.55 + z) + 0.34 * cos(23.3 * u - 1.10 * z))
            row.append(Vector((sin(a) * (width + fold), cos(a) * (depth + fold) + 0.017,
                               z + hem * (0.53 * sin(10.1 * u + 0.40) + 0.47 * cos(7.9 * u)))))
        cloak_rows.append(row)
    shell("Draped wool cloak", wool, cloak_rows, rim=lining)
    edge = [row[0] for row in cloak_rows[:-1]] + cloak_rows[-1] + [row[-1] for row in reversed(cloak_rows[:-1])]
    cord("Turned scarlet hem", piping, edge, 0.0075)
    seam = [row[1] for row in cloak_rows[:-1]] + cloak_rows[-2] + [row[-2] for row in reversed(cloak_rows[:-1])]
    seam = [p + 0.004 * Vector((p.x, p.y - 0.017, 0)).normalized() for p in seam]
    cord("Gold thread along cloak hem", thread, seam, 0.0028)
    hem_links = []
    for index in range(1, segments - 1, 2):
        p, q = cloak_rows[-2][index], cloak_rows[-3][index + 1]
        lift = 0.005 * Vector((p.x, p.y - 0.017, 0)).normalized()
        hem_links.append(cord("Diagonal stitch", thread, [p + lift, p.lerp(q, 0.68) + lift], 0.0025, sides=5))
    batch("Gold blanket stitches", hem_links)

    # The cheek, nose bridge, lids and chin share one smooth facial surface.
    head_profile = [
        (1.307, 0.031, 0.038, -0.027), (1.328, 0.060, 0.069, -0.038),
        (1.355, 0.079, 0.078, -0.040), (1.392, 0.095, 0.085, -0.039),
        (1.433, 0.106, 0.094, -0.036), (1.474, 0.106, 0.097, -0.030),
        (1.518, 0.098, 0.089, -0.023), (1.555, 0.077, 0.077, -0.011),
        (1.580, 0.034, 0.048, -0.003), (1.585, 0.002, 0.004, 0),
    ]

    def face_y(x, z, front):
        def bump(px, pz, width, height):
            return exp(-(((x - px) / width)**2 + ((z - pz) / height)**2))
        return front - 0.043 * bump(0, 1.414, 0.027, 0.024) - 0.021 * bump(0, 1.446, 0.025, 0.037) \
            - 0.012 * bump(0, 1.365, 0.046, 0.016) - 0.010 * bump(0, 1.340, 0.048, 0.017) \
            - 0.014 * (bump(0.063, 1.414, 0.030, 0.028) + bump(-0.063, 1.414, 0.030, 0.028)) \
            + 0.012 * bump(0.048, 1.457, 0.027, 0.017) + 0.012 * bump(-0.048, 1.457, 0.027, 0.017)

    head_rows = []
    for z, rx, depth, cy in samples(head_profile, 4):
        row = []
        for i in range(52):
            a = 2 * pi * i / 52
            x = rx * sin(a)
            front = cy - depth * cos(a)
            y = front + (face_y(x, z, front) - front) * max(0, cos(a))**2
            row.append((x, y, z))
        head_rows.append(row)
    shell("Sculpted head", skin, head_rows, wrap=True, caps=True)
    soft_oval("Neck", skin, (0, -0.018, 1.305), (0.060, 0.063, 0.082))
    for side in (-1, 1):
        soft_oval("Recessed eyelid", lip, (side * 0.047, -0.112, 1.458), (0.024, 0.012, 0.011))
        soft_oval("Eye white", sclera, (side * 0.046, -0.122, 1.457), (0.021, 0.009, 0.008))
        soft_oval("Hazel iris", iris, (side * 0.045, -0.130, 1.457), (0.009, 0.004, 0.008))
        soft_oval("Pupil", hair, (side * 0.045, -0.133, 1.457), (0.004, 0.0025, 0.005))
        soft_oval("Eye catchlight", sclera, (side * 0.045 - 0.002, -0.1355, 1.460), (0.0019, 0.0011, 0.0019))
        cord("Upper lash line", hair, list(samples([
            (side * 0.024, -0.125, 1.458), (side * 0.040, -0.132, 1.465),
            (side * 0.058, -0.123, 1.465), (side * 0.067, -0.116, 1.459),
        ], 4)), 0.0024, tapered=True)
        cord("Sculpted eyebrow", hair, list(samples([
            (side * 0.023, -0.132, 1.478), (side * 0.041, -0.131, 1.484),
            (side * 0.058, -0.121, 1.485), (side * 0.074, -0.111, 1.480),
        ], 4)), 0.0041, tapered=True)
        soft_oval("Nostril shadow", lip, (side * 0.017, -0.153, 1.402), (0.005, 0.0025, 0.0027))
    soft_oval("Rounded lower lip", lip, (0.0, -0.131, 1.359), (0.022, 0.006, 0.004))
    cord("Mouth line", lip, list(samples([
        (-0.028, -0.123, 1.367), (-0.012, -0.133, 1.365), (0.0, -0.137, 1.364),
        (0.014, -0.132, 1.365), (0.029, -0.122, 1.369),
    ], 5)), 0.0028, tapered=True)

    # The hood keeps the eyes in light while its lower sides gather into the scarf.
    hood_rows = []
    for y, z, rx, rz, fullness in samples([
        (-0.128, 1.456, 0.110, 0.135, 0.003), (-0.111, 1.459, 0.120, 0.148, 0.005),
        (-0.073, 1.459, 0.140, 0.168, 0.007), (-0.019, 1.456, 0.143, 0.176, 0.008),
        (0.032, 1.451, 0.134, 0.164, 0.009), (0.083, 1.442, 0.104, 0.137, 0.005),
        (0.111, 1.443, 0.064, 0.094, 0.003), (0.120, 1.452, 0.016, 0.023, 0.0),
    ], 3):
        row = []
        for i in range(40):
            a = 2 * pi * i / 40
            lift = sin(a)
            fold = fullness * (0.63 * sin(5 * a + 0.6) + 0.37 * cos(9 * a))
            row.append(Vector((cos(a) * (rx + fold) * (0.91 + 0.10 * lift),
                               y - 0.020 * lift - 0.010 * cos(2 * a), z + lift * (rz + fold))))
        hood_rows.append(row)
    shell("Tailored open hood", wool, hood_rows, wrap=True, flip=True, rim=lining)
    mesh("Hood crown seam", hood_rows[-1], [tuple(reversed(range(40)))], [wool])
    cord("Hood bound opening", piping, hood_rows[0], 0.008, closed=True)
    cord("Embroidered hood opening", thread, [p + Vector((0, -0.008, 0)) for p in hood_rows[0]], 0.0028, closed=True)
    seam = [row[10] + Vector((0, 0, 0.001)) for row in hood_rows[2:]]
    cord("Tailored hood crown stitch", piping, seam, 0.0023, tapered=True)

    # Tapered locks form one recognizable off-centre sweep under the hood.
    def lock(name, shade, points):
        rows = []
        for x, y, z, width, depth in samples(points, 4):
            rows.append([(x + width * cos(a), y + depth * sin(a), z + 0.22 * width * cos(a))
                         for a in (2 * pi * i / 10 for i in range(10))])
        shell(name, shade, rows, wrap=True, caps=True, flip=True)

    lock("Swept chestnut fringe", hair, [
        (0.020, -0.096, 1.565, 0.055, 0.025), (-0.022, -0.128, 1.536, 0.064, 0.021),
        (-0.050, -0.130, 1.510, 0.044, 0.015), (-0.080, -0.112, 1.477, 0.013, 0.010),
        (-0.078, -0.105, 1.452, 0.001, 0.003),
    ])
    lock("Chestnut temple curl", hair, [
        (0.066, -0.101, 1.539, 0.030, 0.020), (0.082, -0.118, 1.505, 0.023, 0.018),
        (0.089, -0.112, 1.471, 0.015, 0.013), (0.079, -0.105, 1.445, 0.001, 0.003),
    ])
    lock("Copper streak on the fringe", hair_light, [
        (0.029, -0.114, 1.557, 0.013, 0.006), (-0.007, -0.149, 1.536, 0.015, 0.007),
        (-0.043, -0.148, 1.510, 0.011, 0.004), (-0.073, -0.122, 1.486, 0.001, 0.003),
    ])

    tailored("Wrapped scarlet neckerchief", piping, [
        (0.003, -0.015, 1.257, 0.150, 0.118), (0.002, -0.020, 1.274, 0.157, 0.124),
        (-0.007, -0.009, 1.308, 0.146, 0.122), (-0.003, -0.009, 1.336, 0.121, 0.116),
    ])
    cord("Scarf cross fold", wool, list(samples([
        (-0.122, -0.090, 1.305), (-0.044, -0.136, 1.286), (0.048, -0.140, 1.277), (0.120, -0.105, 1.278),
    ], 5)), 0.009)
    brooch = (0.112, -0.138, 1.274)
    soft_oval("Compass clasp", brass, brooch, (0.037, 0.011, 0.037))
    soft_oval("Blue compass dial", enamel, (brooch[0], brooch[1] - 0.010, brooch[2]), (0.027, 0.005, 0.027))
    for a in (0, pi / 2, pi, 3 * pi / 2):
        cord("Compass point", brass, [(brooch[0], -0.156, brooch[2]),
             (brooch[0] + 0.022 * cos(a), -0.154, brooch[2] + 0.022 * sin(a))], 0.0025)

    roll_start, roll_end = (-0.175, 0.207, 1.182), (0.174, 0.213, 1.109)
    roll_vector = Vector(roll_end) - Vector(roll_start)
    roll = soft_oval("Canvas bedroll", linen, (Vector(roll_start) + Vector(roll_end)) / 2,
                     (0.068, 0.068, roll_vector.length * 0.59))
    roll.rotation_euler = roll_vector.to_track_quat("Z", "Y").to_euler()
    for t in (0.23, 0.77):
        center = Vector(roll_start).lerp(Vector(roll_end), t)
        ring = [center + roll.rotation_euler.to_matrix() @ Vector((0.066 * cos(a), 0.066 * sin(a), 0))
                for a in (2 * pi * i / 24 for i in range(24))]
        cord("Leather bedroll strap", leather, ring, 0.0085, closed=True)

    # Keep the sculpted skin and draped pieces editable, and batch smaller rigid pieces for WebGL.
    groups = {}
    for obj in bpy.context.scene.objects:
        if len(obj.data.materials) == 1 and obj.name != "Sculpted head":
            groups.setdefault(obj.data.materials[0].name, []).append(obj)
    for name, parts in groups.items():
        if len(parts) > 1:
            batch(f"{name} pieces", parts)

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
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from refine_harbor_dummy import refine_dummy

        bpy.ops.wm.open_mainfile(filepath=str(args.dummy.resolve()), use_scripts=False)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.object.select_all(action="DESELECT")
        collection = bpy.data.collections["COL_Runehaven_Dummy"]
        assert bpy.data.images["T_Dummy_BaseColor_1024"].packed_file
        refine_dummy(collection)
        for obj in collection.all_objects:
            obj.select_set(True)
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "dummy.blend"), compress=True)
        export_glb("dummy")
    for name, build in (("stage", stage), ("traveler", traveler)):
        if args.asset in ("all", name):
            build_original(name, build)


if __name__ == "__main__":
    main()
