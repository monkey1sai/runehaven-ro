"""Rebuild the meadow road verges and worked ground over the existing continent surface."""

import json
from math import ceil, cos, floor, hypot, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import stage_material, stage_surfaces
from continent_environment import FARM_PLOTS, Surface, clamp, ground_grain, mix, tile_uv

ROOT = Path(__file__).resolve().parents[2]
WORLD = ROOT / "src/data/world"
OUTPUT = ROOT / "assets_raw/world/harbor/field-art"
REPLACED_FIELD_TILES = {(-1, 1), (-2, 1), (-2, 2), (-3, 2), (-5, 3)}
PIGMENT = "Meadow field pigments"


class Layers:
    def __init__(self, material):
        self.material = material
        self.vertices = []
        self.faces = []
        self.colors = []

    def add(self, points, faces, color):
        offset = len(self.vertices)
        self.vertices.extend(points)
        self.faces.extend(tuple(offset + n for n in face) for face in faces)
        self.colors.extend(color)

    def mesh(self, name, textured=False):
        if not self.faces:
            return
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        data.update()
        assert not data.validate(), name
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        data.materials.append(self.material)
        colors = data.color_attributes.new(name=PIGMENT, type="FLOAT_COLOR", domain="POINT")
        for item, color in zip(colors.data, self.colors):
            item.color = color
        for polygon in data.polygons:
            polygon.use_smooth = True
        if textured:
            tile_uv(obj, 5.4)


def colors_material(name, opacity=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .91
    layer = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    layer.layer_name = PIGMENT
    if opacity:
        ground_grain(mat, 5.4)
        texel = shader.inputs["Base Color"].links[0].from_socket
        tint = mat.node_tree.nodes.new("ShaderNodeMix")
        tint.data_type = "RGBA"
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1
        mat.node_tree.links.new(texel, tint.inputs[6])
        mat.node_tree.links.new(layer.outputs["Color"], tint.inputs[7])
        mat.node_tree.links.new(tint.outputs[2], shader.inputs["Base Color"])
        mat.node_tree.links.new(layer.outputs["Alpha"], shader.inputs["Alpha"])
        mat.surface_render_method = "BLENDED"
    else:
        mat.node_tree.links.new(layer.outputs["Color"], shader.inputs["Base Color"])
    return mat


def face(a, b, c, d):
    return ((a, b, d), (b, c, d))


def closer_roads(layout):
    edges = [edge for route in layout["sections"].values() for edge in zip(route, route[1:])]

    def gap(x, y):
        best = (float("inf"), 0)
        for (ax, ay, aw, _), (bx, by, bw, _) in edges:
            dx, dy = bx - ax, by - ay
            t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
            dist = hypot(x - ax - t * dx, y - ay - t * dy)
            if dist < best[0]:
                best = (dist, aw + (bw - aw) * t)
        return best[0] - best[1]

    return gap


def verge_layers(layout, surface, earth, plants):
    road = layout["sections"]["valley"]
    painted = tuple(range(1, len(road) - 1))
    rng = Random(709581)
    distance_before = hypot(road[1][0] - road[0][0], road[1][1] - road[0][1])
    for segment in painted:
        ax, ay, aw, ah = road[segment]
        bx, by, bw, bh = road[segment + 1]
        length = hypot(bx - ax, by - ay)
        inland = segment >= 7
        count = ceil(length / (1.72 if inland else 1.12))
        corners = []
        for j in (segment, segment + 1):
            previous, following = road[j - 1], road[min(j + 1, len(road) - 1)]
            dx, dy = following[0] - previous[0], following[1] - previous[1]
            length_normal = hypot(dx, dy)
            corners.append((-dy / length_normal, dx / length_normal))
        verge, grass = Layers(earth), Layers(plants)
        for sample in range(count + 1):
            s = sample / count
            x, y, width, deck = (a + (b - a) * s for a, b in zip((ax, ay, aw, ah), (bx, by, bw, bh)))
            nx, ny = (corners[0][j] + (corners[1][j] - corners[0][j]) * s for j in (0, 1))
            distance = distance_before + s * length
            wiggle = .40 * sin(x * .19 + y * .13) + .18 * sin(x * .58 - y * .43)
            ratios = (-1.51, -1.30, -1.12, -1, -.82)
            rail = (-1.62, -1.33, -1.02, -.79, 0, .77, 1.01, 1.28, 1.59)
            offsets = tuple(width * ratio + wiggle * (ratio * ratio - .90) for ratio in ratios)
            offsets += rail
            offsets += tuple(-width * ratio - wiggle * (ratio * ratio - .90) for ratio in reversed(ratios))
            profile = []
            pigments = []
            end_fade = (clamp(s * length / 12) if segment == painted[0] else
                        clamp((1 - s) * length / 24) if segment == painted[-1] else 1)
            for offset in offsets:
                u, v = x + nx * offset, y + ny * offset
                ground = surface.sample(u, v)
                if ground is None:
                    ground = deck - .1
                roadside = abs(offset) / width
                apron = clamp((roadside - .99) / .31)
                height = deck + (ground - deck) * apron
                color = mix((.410, .284, .14), (.236, .365, .124), clamp((roadside - .74) / .61))
                color = mix(color, (.217, .145, .080), .43 * clamp(1 - abs(abs(offset) - 1.14) / .37))
                tone = 1 + .095 * sin(distance * .31 + offset) + .055 * cos(distance * .07 - offset * 2)
                alpha = end_fade * (1 - clamp((roadside - 1.13) / .32))
                profile.append((u, v, max(ground + .027, height + .035)))
                pigments.append((*tuple(value * tone for value in color), alpha))
            strip = [] if sample == 0 else [
                triangle for i in range(len(profile) - 1)
                for triangle in face(i - len(profile), i, i + 1, i + 1 - len(profile))]
            verge.add(profile, strip, pigments)
            if sample % (11 if inland else 5) != 1 or end_fade < .72:
                continue
            for side in (-1, 1):
                if rng.random() > .85:
                    continue
                for i in range(rng.randint(4, 7) if inland else rng.randint(5, 10)):
                    offset = side * (width + rng.uniform(.48, 2.32))
                    u, v = x + nx * offset + rng.uniform(-.30, .30), y + ny * offset + rng.uniform(-.44, .44)
                    ground = surface.sample(u, v)
                    if ground is not None and ground > surface.water + .17:
                        blade(grass, u, v, ground, rng.uniform(.19, .46), (.228, .349, .105), rng)
        verge.mesh(f"FieldArt_Road_graded_verge_{segment}", textured=True)
        grass.mesh(f"FieldArt_Road_rough_grasses_{segment}")
        distance_before += length


def blade(layer, x, y, z, height, tint, rng):
    a = rng.uniform(0, tau)
    broad = height * .092
    bx, by = cos(a) * broad, sin(a) * broad
    lean = rng.uniform(.11, .72) * height
    lx, ly = sin(a) * lean, -cos(a) * lean
    pts = ((x - bx, y - by, z), (x + bx, y + by, z),
           (x + bx * .72 + lx * .31, y + by * .72 + ly * .31, z + height * .57),
           (x - bx * .72 + lx * .31, y - by * .72 + ly * .31, z + height * .57),
           (x + lx, y + ly, z + height))
    layers = ((.57, tint), (.86, tint), (.96, tint), (.78, tint), (1.23, tint))
    colors = [(*tuple(v * d for v in base), 1) for d, base in layers]
    layer.add(pts, ((0, 1, 2, 3), (3, 2, 4)), colors)


def worked_fields(layout, surface, soil, plants, discoveries):
    rng = Random(802300)
    gap = closer_roads(layout)
    output = {key: (Layers(soil), Layers(plants)) for key in REPLACED_FIELD_TILES}
    planting = {"oats": (.59, .48, .15), "leaf": (.25, .42, .109), "fallow": (.36, .27, .16)}
    for cx, cy, heading, width, depth, crop in FARM_PLOTS:
        c, s = cos(heading), sin(heading)
        for row in range(int(depth / 1.65)):
            across = row * 1.65 - depth / 2
            for col in range(int(width / 2)):
                along = col * 2 - width / 2 + sin(row * 1.5) * .47
                offset = across + sin(along / 9) * 1.2
                x, y = cx + along * c - offset * s, cy + along * s + offset * c
                key = (floor(x / 130), floor(y / 130))
                if key not in output or not surface.dry(x, y, 1.2) or gap(x, y) < 2.4:
                    continue
                if any(hypot(x - site["x"], y - site["z"]) < 6 for site in discoveries):
                    continue
                ridges, growth = output[key]
                vertices, colors = [], []
                for side in (-1, 1):
                    # A darker sloped face under the ridge remains visible from the uphill camera.
                    for i, local_width in enumerate((-.57, -.34, 0, .32, .53)):
                        w = local_width + .04 * sin(row * 1.7 + side + col)
                        u = x + c * side - s * w
                        v = y + s * side + c * w
                        level = surface.sample(u, v)
                        if level is None:
                            level = surface.sample(x, y)
                        lift = (.026, .106, .174, .102, .019)[i] * (.71 + .28 * cos(row * .44 + col))
                        vertices.append((u, v, level + lift))
                        band = (.63, .87, 1.02, .86, .60)[i] * (1 + .11 * cos(col * .31 + row * .72))
                        earth = planting["fallow"] if crop == "fallow" else (.397, .254, .123)
                        colors.append((*tuple(value * band for value in earth), 1))
                ridges.add(vertices, tuple(t for i in range(4) for t in face(i, i + 5, i + 6, i + 1)), colors)
                if crop == "fallow":
                    continue
                for row_position in (-.69, -.23, .27, .73):
                    spread = rng.uniform(-.17, .17)
                    u, v = x + c * row_position - s * spread, y + s * row_position + c * spread
                    level = surface.sample(u, v)
                    if level is None:
                        continue
                    z = level + .12
                    for _ in range(2):
                        height = rng.uniform(.26, .65) if crop == "oats" else rng.uniform(.14, .44)
                        tint = mix(planting[crop], (.45, .50, .15), rng.uniform(.03, .41))
                        blade(growth, u, v, z, height, tint, rng)
    for (x, y), (ridges, growth) in sorted(output.items()):
        assert ridges.faces, (x, y)
        ridges.mesh(f"FieldArt_Plowed_earth_{x}_{y}")
        growth.mesh(f"FieldArt_Ripe_plants_{x}_{y}")


def fork_apron(layout, surface, material):
    valley, mine, dock = (layout["sections"][key] for key in ("valley", "mine", "dock"))
    cx, cy, _, level = mine[0]
    edges = ((valley[-1], valley[-2]), (mine[0], mine[1]), (dock[0], dock[1]))
    joints = []
    for (ax, ay, width_a, ha), (bx, by, width_b, hb) in edges:
        dx, dy = bx - ax, by - ay
        length = hypot(dx, dy)
        joints.append((dx / length, dy / length, length, width_a, width_b, ha, hb))

    def sample(dx, dy):
        distance = hypot(dx, dy)
        gap = distance - 9
        deck = level
        for nx, ny, length, width_a, width_b, ha, hb in joints:
            t = max(0, (dx * nx + dy * ny) / length)
            side = abs(dx * ny - dy * nx)
            width = width_a + (width_b - width_a) * t
            if t > 0 and side - width < 2.05:
                gap = min(gap, side - width)
                deck = max(deck, ha + (hb - ha) * t)
        if distance > 81 or gap > 2.05:
            return None
        height = surface.sample(cx + dx, cy + dy)
        if height is None:
            return None
        halt = clamp((80 - distance) / 21)
        grain = .96 + .13 * cos(dx * .44 + dy * .59) + .07 * sin(dx * .7 - dy * .23)
        pigment = mix((.385, .273, .143), (.193, .285, .135), clamp((gap + 2.0) / 4))
        # High enough to conceal both existing road surfaces, with a faded shoulder.
        alpha = halt * (1 - clamp((gap + .13) / 2.03))
        grade = max(height + .082, deck + .078) if gap < .30 else height + .082
        return (cx + dx, cy + dy, grade), (*tuple(v * grain for v in pigment), alpha)

    points, colors, idx, quads = [], [], {}, []
    for j in range(-58, 59):
        for i in range(-58, 59):
            result = sample(i * 1.42, j * 1.42)
            if result is not None:
                idx[i, j] = len(points)
                point, color = result
                points.append(point)
                colors.append(color)
    for (i, j), key in idx.items():
        corners = ((i + 1, j), (i + 1, j + 1), (i, j + 1))
        if all(corner in idx for corner in corners):
            quads.append((key, *(idx[corner] for corner in corners)))
    assert len(quads) > 900
    mat = material.copy()
    mat.name = "Continuous ravine fork and wagon aprons"
    layers = Layers(mat)
    layers.add(points, quads, colors)
    layers.mesh("FieldArt_Fork_Apron", textured=True)


def fork_sign(layout, surface):
    cx, cy, _, deck = layout["sections"]["mine"][0]
    x, y = cx + 12, cy
    grade = max(deck - .19, surface.sample(x, y))
    readable = Vector((-.571, .822, 0))
    horizontal = Vector((.822, .571, 0))
    upright = Vector((0, 0, 1))
    wood = Layers(colors_material("Fork sign ochre oak"))
    markings = Layers(colors_material("Fork plaques ivory and blued iron"))

    def point(u, height, fore):
        return tuple(Vector((x, y, grade)) + horizontal * u + upright * height + readable * fore)

    def prism(outline, before, front, pigment, layer=wood):
        points = [point(u, h, d) for d in (before, front) for u, h in outline]
        n = len(outline)
        faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        colors = [(*tuple(c * shade for c in pigment), 1) for shade in (.59, 1) for _ in outline]
        layer.add(points, faces, colors)

    def plate(outline, depth, color):
        prism(outline, depth, depth + .047, color, markings)

    post = ((-.21, -.5), (.26, -.50), (.26, 5.72), (.09, 5.95), (-.21, 5.83))
    prism(post, -.27, .27, (.44, .249, .088))
    prism(((-.44, -.14), (.52, -.14), (.55, .53), (-.45, .49)), -.51, .52, (.25, .25, .20))
    ivory = (.92, .87, .62)
    # Positive U points screen-left on entry. The north road bends sharply back.
    prism(((-1.98, 4.26), (2.02, 4.26), (2.02, 4.08), (2.93, 4.72), (2.02, 5.44),
           (2.02, 5.23), (-1.98, 5.26)), -.24, .49, (.49, .25, .095))
    prism(((-2.43, 2.86), (1.92, 2.86), (2.56, 2.51), (2.98, 2.67), (2.76, 3.14),
           (2.18, 3.83), (-2.43, 3.83)), -.23, .50, (.113, .265, .29))
    # Cart and rail wheels on the upper plaque, snowy ridgeline on the lower.
    plate(((-1.57, 4.63), (-1.02, 4.63), (-.89, 4.98), (-1.69, 4.98)), .51, ivory)
    for wheel in (-1.49, -1.08):
        plate(tuple((wheel + .084 * cos(i * tau / 9), 4.51 + .084 * sin(i * tau / 9)) for i in range(9)), .54, ivory)
    plate(((-2.16, 3.03), (-1.78, 3.67), (-1.58, 3.36), (-1.38, 3.58), (-1.09, 3.03)), .53, ivory)
    plate(((2.10, 3.55), (2.30, 3.55), (2.30, 3.18), (2.51, 3.17), (2.51, 3.30),
           (2.77, 2.99), (2.37, 2.79), (2.40, 2.97), (2.12, 2.99)), .55, ivory)
    wood.mesh("FieldArt_Fork_TimberAndStone")
    markings.mesh("FieldArt_Fork_MineAndSnowPictograms")

    font_path = Path("C:/Windows/Fonts/msjhbd.ttc")
    font = bpy.data.fonts.load(str(font_path))
    letters = bpy.data.materials.new("Fork sign painted ivory")
    letters.use_nodes = True
    shader = letters.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*ivory, 1)
    shader.inputs["Emission Color"].default_value = (*ivory, 1)
    shader.inputs["Emission Strength"].default_value = .12
    orientation = Matrix((-horizontal, upright, readable)).transposed().to_4x4()
    for name, title, u, h in (("Mine", "迴音礦場", 1.81, 4.53), ("Snow", "霜脊山脈", 1.78, 3.12)):
        text = bpy.data.curves.new(name, type="FONT")
        text.font = font
        text.body = title
        text.size = .67
        text.resolution_u = 3
        text.materials.append(letters)
        obj = bpy.data.objects.new(f"FieldArt_Fork_{name}Lettering", text)
        bpy.context.collection.objects.link(obj)
        obj.matrix_world = Matrix.Translation(point(u, h, .566)) @ orientation
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target="MESH")
        obj.select_set(False)


def road_surfaces():
    # U is a single left-to-right cross-section; V repeats every 6 m of travel.
    # Preserve the wheel gauge while allowing cut stones and loose aggregate to vary.
    width, length = 512, 144
    u, v = np.meshgrid(np.arange(width) / width, np.arange(length) / length)
    _, relief, strength = stage_surfaces()["stone"]
    drift = .005 * np.sin(v * tau * 2) + .004 * np.cos(v * tau * 3)
    ruts = np.exp(-((abs(u - .5 + drift) - .071) / .020) ** 2)
    wash = .38 * np.sin(tau * (7 * u - 2 * v)) + .33 * np.sin(tau * (11 * u + 3 * v)) +        + .29 * np.cos(tau * (3 * u + v))
    rng = np.random.default_rng(2734)
    for label, pal in (
        ("mine", ((.72, .67, .70), (.30, .27, .30), (.94, .83, .75))),
        ("dock", ((.67, .64, .58), (.37, .36, .33), (.93, .94, .90))),
        ("ridge", ((.68, .70, .78), (.38, .39, .49), (.90, .87, .89))),
    ):
        base, shadows, highlights = (np.array(c, dtype=np.float32) for c in pal)
        noise = rng.standard_normal(u.shape) * .037
        pigments = np.repeat((.85 + .17 * wash + noise)[:, :, None], 3, axis=2) * base
        pigments -= (.23 if label == "mine" else .14) * ruts[:, :, None]
        # Map gravel to near-world-metre aspect and wrap every stamp over both edges.
        for _ in range(1010):
            cx, cy = rng.integers((width, length))
            if rng.random() < ruts[cy, cx] * .72:
                continue
            radius = rng.choice((1, 2, 3, 4, 6, 8), p=(.24, .27, .23, .13, .095, .035))
            aspect = rng.uniform(.54, 1.4)
            yy, xx = np.mgrid[-radius:radius + 1, -radius:radius + 1]
            dist = (abs(xx + .27 * yy) + abs(yy - .24 * xx) / aspect) / radius
            patches = ((cy + yy) % length, (cx + xx) % width)
            tile = pigments[patches]
            weight = np.maximum(0, 1 - dist) ** .48 * rng.uniform(.40, .98)
            pigment = highlights if rng.random() < .57 else shadows
            pigment = pigment * rng.uniform(.73, 1.13)
            pigments[patches] = tile * (1 - weight[:, :, None]) + pigment * weight[:, :, None]
        if label == "ridge":
            # Broken masonry joints: broad blocks, stepped bond, uneven old edges.
            courses = v * 7 + .032 * np.sin(u * tau * 9)
            brick_x = u * 18 + (np.floor(courses) % 2) / 2 + .018 * np.sin(v * tau * 11)
            joint_y = np.minimum(courses % 1, 1 - courses % 1)
            joint_x = np.minimum(brick_x % 1, 1 - brick_x % 1)
            joints = np.maximum(np.maximum(0, 1 - joint_y / .09), np.maximum(0, 1 - joint_x / .06))
            pigments *= 1 - .34 * joints[:, :, None]
        image = bpy.data.images.new(f"{label} road / tiling pigments", width=width, height=length, alpha=False)
        pixels = np.ones((length, width, 4), dtype=np.float32)
        pixels[:, :, :3] = np.clip(pigments, 0, 1)
        image.pixels.foreach_set(pixels.ravel())
        image.pack()
        mat = bpy.data.materials.new(f"Road finish / {label}")
        mat.use_nodes = True
        mat.diffuse_color = (1, 1, 1, 1)
        mat.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = .88
        stage_material(mat, (image, relief, strength))
        name = f"FieldArt_Surface_{label}"
        data = bpy.data.meshes.new(name)
        data.from_pydata([(0, 0, -50), (1, 0, -50), (0, 1, -50)], [], [(0, 1, 2)])
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        data.materials.append(mat)
        tile_uv(obj, 1)


def main():
    layout = json.loads((WORLD / "world-blockout.json").read_text(encoding="utf-8"))
    surface = Surface(json.loads((WORLD / "continent-surface.json").read_text(encoding="utf-8")))
    discoveries = json.loads((WORLD / "continent-discoveries.json").read_text(encoding="utf-8"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.preferences.filepaths.save_version = 0
    earth = colors_material("Weathered road soil and wheel ruts", opacity=True)
    plants = colors_material("Folded spring and ripe meadow blades")
    soil = colors_material("Worked soil banking, faces and crests")
    verge_layers(layout, surface, earth, plants)
    worked_fields(layout, surface, soil, plants, discoveries)
    road_surfaces()
    fork_apron(layout, surface, earth)
    fork_sign(layout, surface)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    assert bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "continent-field-art.blend"), compress=True) == {"FINISHED"}
    assert bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "continent-field-art.glb"), export_format="GLB",
                                    export_yup=True, export_vertex_color="MATERIAL", export_cameras=False,
                                    export_lights=False) == {"FINISHED"}


if __name__ == "__main__":
    main()
