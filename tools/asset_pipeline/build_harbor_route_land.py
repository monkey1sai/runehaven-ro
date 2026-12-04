"""Build the Blender terrain and traversable surface between Rune Harbor and the ferry."""

from math import cos, pi, sin
from pathlib import Path
from random import Random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import (SOURCE, batch, box, export_glb, limb, material, mesh, oval,
                          projected_uv, stage_material, stage_surfaces)

# Positions match the game's road profile, with Blender Y corresponding to world Z.
CENTER = ((4, 0), (24, 0), (38, 12), (68, 12))
WIDTH = ((4, 0.95), (6, 0.95), (9, 2.2), (18, 2.2), (24, 3.5), (68, 3.5))


def route_surfaces():
    size = 256
    rng = np.random.default_rng(232)
    frequencies = np.fft.fftfreq(size) * size
    radius2 = frequencies[:, None] ** 2 + frequencies[None, :] ** 2

    def period_noise(detail):
        spectrum = np.fft.fft2(rng.standard_normal((size, size)))
        field = np.fft.ifft2(spectrum * np.exp(-radius2 / (2 * detail**2))).real
        return np.tanh((field - field.mean()) / field.std())

    def embed(name, channels, normal=False):
        image = bpy.data.images.new(name, size, size, alpha=False)
        if normal:
            image.colorspace_settings.name = "Non-Color"
        pixels = np.ones((size, size, 4), dtype=np.float32)
        pixels[:, :, :3] = np.clip(np.stack(channels, axis=-1), 0, 1)
        image.pixels.foreach_set(pixels.ravel())
        image.pack()
        return image

    def surface(name, colors, height, strength):
        du = np.roll(height, 1, 1) - np.roll(height, -1, 1)
        dv = np.roll(height, 1, 0) - np.roll(height, -1, 0)
        length = np.sqrt(1 + du**2 + dv**2)
        return (embed(name + " pigment", colors),
                embed(name + " relief", (0.5 + 0.5 * du / length, 0.5 + 0.5 * dv / length,
                                        0.5 + 0.5 / length), normal=True),
                strength)

    earth = period_noise(6)
    sand = period_noise(37)
    pebble = np.clip((period_noise(23) + 0.28 * sand - 0.71) * 2.0, 0, 1)
    turf = period_noise(9)
    thatch = period_noise(41)
    return (
        surface("Mill track earth and gravel",
                (0.88 + 0.036 * earth + 0.13 * pebble + 0.022 * sand,
                 0.87 + 0.038 * earth + 0.15 * pebble + 0.021 * sand,
                 0.85 + 0.043 * earth + 0.18 * pebble + 0.019 * sand),
                0.27 * pebble + 0.07 * sand + 0.15 * earth, 0.24),
        surface("River meadow turf",
                (0.90 + 0.041 * turf + 0.028 * thatch,
                 0.91 + 0.025 * turf + 0.021 * thatch,
                 0.86 - 0.022 * turf + 0.018 * thatch),
                0.19 * turf + 0.068 * thatch, 0.22),
    )


def profile(knots, y):
    for (start, a), (end, b) in zip(knots, knots[1:]):
        if y <= end:
            return a + (b - a) * max(0, (y - start) / (end - start))
    return knots[-1][1]


def edge(y, side):
    return profile(CENTER, y) + side * profile(WIDTH, y)


def tinted(obj, name, tones):
    attr = obj.data.color_attributes.new(name=name, type="FLOAT_COLOR", domain="POINT")
    attr.data.foreach_set("color", [value for rgb in tones for value in (*rgb, 1)])
    return obj


def grayscale(value):
    return (value, value, value)


def grid_faces(row_count, column_count):
    return [(a, a + 1, a + column_count + 1, a + column_count)
            for row in range(row_count - 1) for col in range(column_count - 1)
            for a in (row * column_count + col,)]


def apply_road_tones(name, vertices, faces, tones, materials, slots):
    obj = mesh(name, vertices, faces, materials)
    for face, slot in zip(obj.data.polygons, slots):
        face.material_index = slot
    projected_uv(obj, (2.3, 2.7) if name == "Road_MillTrack" else (1.6, 1.6))
    return tinted(obj, "Road pigment", tones)


def road(rng, stones, timber, earth):
    # Flush stones and rubbed joints share a surface so click picking has no seams.
    vertices, faces, tones, slots = [], [], [], []
    for row in range(10):
        y0, y1 = 4 + 0.5 * row, 4.5 + 0.5 * row
        n = max(3, round(2 * profile(WIDTH, (y0 + y1) / 2) / 0.55))
        for col in range(n):
            u0, u1 = col / n, (col + 1) / n
            inset = 0.031
            tone = rng.uniform(0.72, 1)
            base = len(vertices)
            for t in (0, inset, 2 * inset):
                u = inset * t / (2 * inset)
                for side, y in ((u0 + u, y0 + t), (u1 - u, y0 + t),
                                (u1 - u, y1 - t), (u0 + u, y1 - t)):
                    left, right = edge(y, -1), edge(y, 1)
                    vertices.append((left + (right - left) * side, y, 0))
            tones.extend([grayscale(0.68)] * 4 + [grayscale(tone * 0.72)] * 4 + [grayscale(tone)] * 4)
            selected = 2 if col in (0, n - 1) else (3 if row in (3, 8) and col % 2 == 0 else 1)
            for layer in (0, 4):
                for i in range(4):
                    j = (i + 1) % 4
                    faces.append(tuple(base + layer + off for off in (i, j, 4 + j, 4 + i)))
                    slots.append(0 if layer == 0 else selected)
            faces.append(tuple(base + 8 + i for i in range(4)))
            slots.append(selected)
    apply_road_tones("Road_QuayStones", vertices, faces, tones, stones, slots)

    vertices, faces, tones, slots = [], [], [], []
    for row in range(30):
        for n, offset in enumerate((0, 0.013, 0.045, 0.254, 0.287, 0.3)):
            y = 9 + row * 0.3 + offset
            # A narrow dark bevel visually separates each deck board.
            z = -0.014 if n in (0, 5) else 0
            vertices.extend([(edge(y, -1), y, z), (edge(y, 1), y, z)])
            tone = 0.59 if n in (0, 5) else rng.uniform(0.77, 1)
            tones.extend([grayscale(tone * rng.uniform(0.94, 1.0)), grayscale(tone)])
        index = row * 12
        faces.extend((a, a + 1, a + 3, a + 2) for a in range(index, index + 10, 2))
        slots.extend([int(row % 8 == 0)] * 5)
    apply_road_tones("Road_CedarDeck", vertices, faces, tones, timber, slots)

    samples = sorted({18 + i * 0.5 for i in range(101)} | {24, 38, 58, 62, 65, 68})
    cols = 13
    vertices, tones = [], []
    for y in samples:
        for col in range(cols):
            u = col / (cols - 1)
            left, right = edge(y, -1), edge(y, 1)
            x = left + (right - left) * u
            vertices.append((x, y, 0))
            shoulder = abs(2 * u - 1) ** 3.5
            rut = max(0, 1 - 11 * min(abs(u - 0.33), abs(u - 0.68)))
            wear = rng.uniform(0.94, 1.025) + 0.06 * sin(1.6 * y + 2.8 * u)
            tones.append(((1 - 0.49 * shoulder - 0.08 * rut) * wear,
                          (0.95 - 0.20 * shoulder - 0.04 * rut) * wear,
                          (0.83 - 0.24 * shoulder - 0.02 * rut) * wear))
    faces = grid_faces(len(samples), cols)
    apply_road_tones("Road_MillTrack", vertices, faces, tones, [earth], [0] * len(faces))


def bridge(rng, wood, stone, metal):
    rails, base = [], []
    for y in (9.13, 10.72, 12.36, 14.02, 15.65, 17.29, 17.86):
        for side in (-1, 1):
            x = side * 2.16
            rails.append(box("Cedar rail post", wood, (x, y, 0.37), (0.16, 0.17, 0.87), 0.025))
            rails.append(box("Weather cap", stone, (x, y, 0.825), (0.24, 0.24, 0.09), 0.035))
            rails.append(box("Post bronze band", metal, (x, y, 0.62), (0.172, 0.19, 0.048), 0.012))
    for side in (-1, 1):
        x = side * 2.17
        for height, size in ((0.33, 0.09), (0.71, 0.12)):
            rails.append(box("Hand-hewn horizontal rail", wood, (x, 13.5, height), (0.12, 8.9, size), 0.019))
        base.append(box("Long bridge stringer", wood, (side * 1.9, 13.5, -0.16), (0.19, 8.98, 0.25), 0.03))
    for y in (8.95, 12.0, 15.0, 17.95):
        for x in (-1.83, 1.83):
            base.append(limb("Stone pier", stone, (x, y, -0.86), (x, y, -0.18), 0.24, 0.185, 8))
            base.append(box("Bridge pier saddle", wood, (x, y, -0.12), (0.48, 0.27, 0.14), 0.018))
    for y in (4.65, 5.42, 6.14, 6.85, 7.61, 8.42, 18.1, 18.86, 19.5):
        width = profile(WIDTH, y)
        x = profile(CENTER, y)
        base.append(box("Quarried causeway foot", stone, (x, y, -0.28),
                        (2 * width + 0.12, rng.uniform(0.78, 0.99), 0.49), 0.03))
    for name, parts in (("Rail_Causeway", rails), ("Causeway_Substructure", base)):
        batch(name, parts)
        projected_uv(bpy.data.objects[name], (1.4, 2.1))


def bank_span(y, side):
    if y < 18:
        return (-18.5, -10.8 + 0.45 * sin(y * 0.65)) if side < 0 else (17.0, 12.5 + 0.50 * cos(y))
    if side < 0:
        near = edge(y, -1)
        if 34 <= y <= 42:
            near = min(near, 5.48)
        elif y > 42:
            # The left bank makes room for the mill race and opens up at the ferry.
            delta = 4.8 * max(0, 1 - abs(y - 42) / 5) + min(5.5, 0.56 * max(0, y - 47))
            near -= delta
        return (-24.0, near)
    return (26.0, edge(y, 1)) if y < 38 else (30.0, edge(y, 1))


def bank_height(y, side, t):
    rolling = (0.28 * sin(y * 0.29 + side) + 0.11 * cos(y * 0.91 + side)) * sin(pi * t)
    high = 2.3 + 0.35 * sin(0.5 * y + 0.59 * side) + 0.85 * sin(y * 0.106 - side)
    low_land = -0.55 if y < 18 else -0.012
    # Mill foundations and the riverbed around its wheel are deliberately low.
    if side < 0 and 32 <= y <= 45:
        high *= 0.47
    finish = max(0, min(1, (y - 68) / 7))
    return (low_land * (1 - t) + high * t**2 + rolling) * (1 - finish) - 0.55 * finish


def banks(ground, slope, cliff):
    rows = [-2 + i * 1.0 for i in range(78)]
    cols = 12
    for side, label in ((-1, "West"), (1, "East")):
        vertices, colors = [], []
        for y in rows:
            far, near = bank_span(y, side)
            for i in range(cols):
                t = i / (cols - 1)
                x = near + t * (far - near)
                if i > 1:
                    x += 0.26 * sin(y * 0.53 + i * 0.79)
                z = bank_height(y, side, t)
                vertices.append((x, y, z))
                patch = 0.89 + 0.09 * sin(0.8 * x + 0.33 * y) + 0.07 * cos(0.24 * x - 0.7 * y)
                wetness = (1 - t) * max(0, 1 - min(abs(y - 16), abs(y - 39), abs(y - 62)) / 11)
                colors.append(((0.93 + 0.22 * wetness) * patch, (0.98 - 0.12 * wetness) * patch,
                               (0.95 - 0.14 * wetness) * patch))
        faces = grid_faces(len(rows), cols)
        if side < 0:
            faces = [face[::-1] for face in faces]
        bank = mesh(f"Shore_{label}", vertices, faces, [ground, slope, cliff])
        for face in bank.data.polygons:
            face.use_smooth = True
            face.material_index = 2 if face.center.z < -0.22 else int((face.index % (cols - 1)) >= 5)
        projected_uv(bank, (4.9, 4.1))
        tinted(bank, "Shore pigment", colors)


def hill_mesh(ground):
    vertices, faces = [], []
    for center_x, center_y, radius_x, radius_y, height in (
        (-30, 49, 20, 34, 7.8), (30, 61, 15, 36, 8.5), (-22, 82, 23, 25, 12),
        (24, 94, 22, 31, 10.8), (-47, 71, 18, 34, 8), (44, 81, 19, 30, 13),
    ):
        offset = len(vertices)
        for r in (1.0, 0.82, 0.58, 0.34, 0.16, 0.02):
            for i in range(24):
                angle = i * pi / 12
                phi = 0.92 + 0.10 * cos(3 * angle + center_x) + 0.08 * sin(5 * angle + center_y)
                ridge = 1 - r * r
                x = center_x + r * radius_x * phi * cos(angle) + 0.19 * radius_x * ridge
                y = center_y + r * radius_y * phi * sin(angle) - 0.16 * radius_y * ridge
                z = -0.58 + height * cos(pi * r / 2)**1.45 * (1 + 0.26 * r * r * sin(angle + center_y))
                vertices.append((x, y, z))
        for j in range(5):
            for i in range(24):
                a, b = offset + j * 24 + i, offset + j * 24 + (i + 1) % 24
                faces.append((a, b, b + 24, a + 24))
        faces.append(tuple(offset + 120 + i for i in range(24)))
    obj = mesh("Shore_DistantHills", vertices, faces, [ground])
    for face in obj.data.polygons:
        face.use_smooth = True
    projected_uv(obj, (9, 9))
    tinted(obj, "Shore pigment", [grayscale(0.91 + 0.07 * sin(x * 0.3 + y * 0.7))
                                 for x, y, _ in vertices])


def ash_lobes(rng, material, center, radii):
    obj = oval("Sculpted ash leaf cluster", material, center, radii)
    seed = rng.uniform(0, 2 * pi)
    colors = []
    for vertex in obj.data.vertices:
        x, y, z = (vertex.co[i] / radii[i] for i in range(3))
        wrinkle = sin(5.2 * x + 4.3 * y + seed) * sin(4.4 * z - 3.4 * y - seed)
        cleft = sin(4.7 * z - 3.2 * x + seed)
        vertex.co *= 1 + 0.102 * wrinkle + 0.046 * cleft
        pigment = 0.87 + 0.092 * wrinkle + 0.09 * z + 0.037 * cleft
        colors.append((pigment + 0.035 * z, pigment, pigment - 0.06 * z))
    tinted(obj, "Leaf pigment", colors)
    return obj


def tree(rng, x, y, z, size, bark, foliage, blocker=False):
    # Split branches with a layered crown so the trunk stays legible at ground level.
    parts = []
    root = x, y, z
    fork = x + 0.07 * size, y - 0.06 * size, z + 2.24 * size
    top = x - 0.24 * size, y + 0.24 * size, z + 3.64 * size
    base_radius = (0.48 if blocker else 0.29) * size
    for a, b, bottom, tip in ((root, fork, base_radius, 0.19 * size),
                              (fork, top, 0.19 * size, 0.058 * size)):
        parts.append(limb("Coastal ash trunk", bark, a, b, bottom, tip, 12))
    for i in range(6):
        angle = i * pi / 3 + rng.uniform(-0.27, 0.27)
        width = rng.uniform(0.59, 1.07) * size
        leaf_center = x + width * cos(angle), y + width * sin(angle), z + rng.uniform(2.85, 3.56) * size
        parts.append(limb("Ash branch", bark, fork, leaf_center, 0.122 * size, 0.021 * size, 8))
        for j in range(2):
            height = (0.42 + 0.46 * j) * size
            center = leaf_center[0] + height * 0.36 * cos(angle), leaf_center[1] + height * 0.28 * sin(angle), leaf_center[2] + height
            lobes = tuple(size * r for r in (rng.uniform(0.74, 0.97), rng.uniform(0.70, 0.89), rng.uniform(0.56, 0.79)))
            parts.append(ash_lobes(rng, foliage[(i + j) % 3], center, lobes))
    parts.append(ash_lobes(rng, foliage[1], (top[0], top[1], top[2] + 0.55 * size),
                           (1.05 * size, 0.96 * size, 0.78 * size)))
    for i in range(4):
        angle = i * pi / 2 + 0.4
        reach = (0.46 if blocker else 0.50) * size
        end = x + reach * cos(angle), y + reach * sin(angle), z - 0.055
        parts.append(limb("Ash root flare", bark, (x, y, z + 0.31 * size), end, 0.12 * size, 0.047 * size))
    for obj in parts:
        for face in obj.data.polygons:
            face.use_smooth = len(face.vertices) < 9
    return parts


def vegetation(rng, bark, foliage, grass, stone):
    blocker = tree(rng, 1, 22, -0.03, 1, bark, foliage, blocker=True)
    batch("Tree_Blocker", blocker)
    tree_root = bpy.data.objects["Tree_Blocker"]
    pivot = Vector((1, 22, 0))
    tree_root.data.transform(Matrix.Translation(-pivot) @ tree_root.matrix_world)
    tree_root.matrix_world = Matrix.Translation(pivot)
    projected_uv(tree_root, (1.4, 2.3))

    trees = []
    for y, side, progress, size in (
        (15, 1, 0.40, 0.88), (20, -1, 0.31, 0.95), (22, 1, 0.19, 0.80),
        (24, 1, 0.39, 0.91), (26, -1, 0.32, 1.04), (29, -1, 0.62, 0.87),
        (29, 1, 0.18, 1.02), (33, 1, 0.28, 0.90), (35, 1, 0.54, 1.23),
        (44, -1, 0.41, 0.92), (45, 1, 0.27, 0.86), (49, -1, 0.22, 0.90),
        (52, 1, 0.43, 0.91), (57, -1, 0.24, 0.97), (64, 1, 0.48, 0.85), (69, 1, 0.61, 0.98),
    ):
        far, near = bank_span(y, side)
        x = near + progress * (far - near)
        trees.extend(tree(rng, x, y, bank_height(y, side, progress) - 0.08, size, bark, foliage))
    batch("Shore_AshGrove", trees)
    projected_uv(bpy.data.objects["Shore_AshGrove"], (1.4, 2.3))

    stones = []
    blades, faces, colors = [], [], []
    for side in (-1, 1):
        for i in range(275):
            y, t = rng.uniform(18, 70), rng.uniform(0.018, 0.34)
            far, near = bank_span(y, side)
            x = near + t * (far - near)
            # Leave the mill's foreground, outflow and the ferry banks readable.
            if side < 0 and (32 < y < 46 or y > 57):
                continue
            height = bank_height(y, side, t) - 0.022
            if i % 11 == 0:
                rock = oval("River cobble", stone, (x, y, height),
                            (rng.uniform(0.17, 0.44), rng.uniform(0.14, 0.32), rng.uniform(0.10, 0.23)))
                rock.rotation_euler.z = rng.uniform(0, pi)
                for face in rock.data.polygons:
                    face.use_smooth = True
                stones.append(rock)
            for j in range(3):
                angle = rng.uniform(0, 2 * pi)
                lean, h = rng.uniform(0.06, 0.15), rng.uniform(0.13, 0.38)
                dx, dy = cos(angle), sin(angle)
                width = rng.uniform(0.011, 0.025)
                xb, yb = x + rng.uniform(-0.13, 0.13), y + rng.uniform(-0.15, 0.15)
                n = len(blades)
                blades.extend(((xb - dx * width, yb - dy * width, height),
                               (xb + dx * width, yb + dy * width, height),
                               (xb + lean * dy, yb - lean * dx, height + h)))
                faces.append((n, n + 1, n + 2))
                colors.extend(((0.5, 0.67, 0.40), (0.58, 0.83, 0.46),
                               (rng.uniform(0.95, 1.32), 0.99, rng.uniform(0.62, 0.90))))
    batch("Shore_RiverStones", stones)
    projected_uv(bpy.data.objects["Shore_RiverStones"], (0.81, 0.81))
    reeds = mesh("Shore_Grasses", blades, faces, [grass])
    grass.use_backface_culling = False
    projected_uv(reeds, (1.3, 1.7))
    tinted(reeds, "Shore pigment", colors)


def water_detail(mat, water):
    vertices, faces = [], []
    for y0, left, width, depth in ((35.5, 5.5, 5.5, 4.7), (58.0, 2.0, 6.0, 12.5)):
        for i in range(24):
            y = y0 + i * depth / 24
            span = width * (0.66 + 0.31 * sin(i * 0.78))
            center = left + span / 2 + 0.32 * cos(i * 0.52)
            offset = len(vertices)
            for j in range(9):
                f = j / 8
                x = center + (f - 0.5) * span
                wiggle = 0.034 * sin(7 * f + i * 0.7)
                half = 0.0046 + 0.0095 * sin(pi * f)
                vertices.extend(((x, y + wiggle - half, -0.397), (x, y + wiggle + half, -0.397)))
            for j in range(8):
                n = offset + 2 * j
                faces.append((n, n + 2, n + 3, n + 1))
    mesh("Shore_MillraceRipples", vertices, faces, [mat])

    # Match the quay's water edge, UVs and shoreline tint while extending it in all directions.
    vertices, faces, colors = [], [], []
    for x0, x1, y0, y1 in ((-11, 41, -24, 0), (-11, 0, 0, 31),
                           (30, 41, 0, 31), (-11, 41, 31, 58)):
        offset = len(vertices)
        columns = x1 - x0 + 1
        for row in range(y0, y1 + 1):
            for col in range(x0, x1 + 1):
                x, y = 4.4 * col - 66, 3.1 * row - 24
                vertices.append((x, y, -0.41))
                shore = max(0, 1 - (max(abs(x) * 0.74, abs(y) * 0.95) / 31) ** 1.4)
                shift = 0.05 * sin(0.32 * x + 0.17 * y)
                colors.append((0.64 + 0.23 * shore + shift, 0.78 + 0.20 * shore + shift, 0.91 + shift))
        faces.extend(tuple(offset + i for i in face)
                     for face in grid_faces(y1 - y0 + 1, columns))
    obj = mesh("Shore_WaterHorizon", vertices, faces, [water])
    projected_uv(obj, (14.2, 6.3))
    tinted(obj, "Water depth", colors)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    collection = bpy.data.collections.new("COL_Harbor_Route_Land")
    bpy.context.scene.collection.children.link(collection)
    layer = bpy.context.view_layer.layer_collection
    bpy.context.view_layer.active_layer_collection = layer.children[collection.name]
    rng = Random(156)
    surfaces = stage_surfaces()
    gravel, meadow = route_surfaces()

    stones = [material(name, color) for name, color in (
        ("Damp causeway joints", (0.18, 0.165, 0.131)),
        ("Golden harbor cobblestone", (0.48, 0.41, 0.32)),
        ("Weathered gray curb", (0.30, 0.36, 0.35)),
        ("Old ochre border stamp", (0.53, 0.40, 0.23)),
    )]
    timber = [material("Weathered gray cedar", (0.33, 0.267, 0.184), 0.83),
              material("Replaced deck board", (0.42, 0.289, 0.154), 0.82)]
    earth = material("Worn mill track gravel", (0.33, 0.262, 0.148), 0.94)
    soil = material("Sage bank grass", (0.25, 0.33, 0.131), 0.92)
    slope = material("Clover hillside", (0.188, 0.29, 0.147), 0.93)
    cliff = material("Silty cut bank", (0.238, 0.199, 0.134), 0.9)
    far = material("River valley silhouette", (0.171, 0.258, 0.208), 0.94)
    grass = material("Grass blade and reed", (0.255, 0.354, 0.123), 0.94)
    bark = material("Coastal ash bark", (0.215, 0.148, 0.085), 0.88)
    foliage = [material(f"Ash crown {name}", color, 0.9) for name, color in (
        ("shadow", (0.125, 0.255, 0.096)), ("sage", (0.175, 0.306, 0.108)), ("sunlit", (0.225, 0.343, 0.115)),
    )]
    paving = material("Causeway limestone support", (0.348, 0.365, 0.334), 0.89)
    rail = material("Weathered bridge rail", (0.245, 0.173, 0.100), 0.87)
    metal = material("Tarnished bridge hardware", (0.096, 0.105, 0.084), 0.53, 0.61)
    ripple = material("Mill race silver glints", (0.107, 0.317, 0.335), 0.56)
    water = material("Harbor tidal water extension", (0.055, 0.218, 0.254), 0.29)
    for mat in stones:
        stage_material(mat, surfaces["stone"], "Road pigment")
    stage_material(earth, gravel, "Road pigment")
    for mat in timber:
        stage_material(mat, surfaces["wood"], "Road pigment")
    for mat in (soil, slope, far, grass):
        stage_material(mat, meadow, "Shore pigment")
    stage_material(cliff, gravel, "Shore pigment")
    for mat in foliage:
        stage_material(mat, surfaces["stone"], "Leaf pigment")
    for mat in (rail, bark):
        stage_material(mat, surfaces["wood"])
    stage_material(paving, surfaces["stone"])
    stage_material(water, surfaces["water"], "Water depth")

    road(rng, stones, timber, earth)
    bridge(rng, rail, paving, metal)
    banks(soil, slope, cliff)
    hill_mesh(far)
    vegetation(rng, bark, foliage, grass, paving)
    water_detail(ripple, water)

    # The mill road must end at the ferry without shifting its walkable width or surface height.
    assert (edge(4, -1), edge(4, 1), edge(68, -1), edge(68, 1)) == (-0.95, 0.95, 8.5, 15.5)
    road_nodes = sorted(obj.name for obj in collection.objects if obj.name.startswith("Road_"))
    assert road_nodes == ["Road_CedarDeck", "Road_MillTrack", "Road_QuayStones"]
    assert bpy.data.objects["Tree_Blocker"].location.xy[:] == (1.0, 22.0)
    root = bpy.data.objects.new("Route_Land", None)
    for obj in list(collection.objects):
        obj.parent = root
    collection.objects.link(root)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "route-land.blend"), compress=True)
    export_glb("route-land")


if __name__ == "__main__":
    main()
