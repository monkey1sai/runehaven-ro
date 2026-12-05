"""Produce the reusable vegetation GLB and terrain tiles for the continent."""
from pathlib import Path
from math import cos, hypot, pi, sin, sqrt, tau
from random import Random
from types import SimpleNamespace
import json
import sys

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from continent_environment import FARM_PLOTS, Surface, vegetation

SAMPLE = ROOT / "assets_raw/terrain-study/forest-edge-20261022"
OUTPUT = ROOT / "assets_raw/world/harbor/pilot/continent-ecology"
DATA = ROOT / "src/data/world"
OAKS = ("SM_Oak_01", "SM_Oak_02", "SM_Oak_03")


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf8"))


def placements():
    world = read("world-blockout.json")
    ground = Surface(read("continent-surface.json"))
    discoveries = read("continent-discoveries.json")
    edges = [(a, b) for line in world["sections"].values() for a, b in zip(line, line[1:])]

    def gap(x, z):
        samples = []
        for (ax, az, aw, _), (bx, bz, bw, _) in edges:
            dx, dz = bx - ax, bz - az
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
            samples.append(((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2, aw + (bw - aw) * t))
        distance, width = min(samples)
        return sqrt(distance) - width

    trees = []
    vegetation(ground, world, discoveries, edges, gap, None,
               lambda _name, color: SimpleNamespace(diffuse_color=(*color, 1)), trees)
    assert len(trees) > 850
    (DATA / "continent-ecology.json").write_text(
        "{\"treeSites\":[\n" + ",\n".join(json.dumps(t, separators=(",", ":")) for t in trees)
        + "\n],\"farmPlots\":" + json.dumps([p[:5] for p in FARM_PLOTS], separators=(",", ":")) + "}\n",
        encoding="utf8")
    print("Trees at existing collision trunks:", len(trees), flush=True)


def make_mesh(name, vertices, faces, mat, colors=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    data.materials.append(mat)
    if colors:
        layer = data.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        for attr, color in zip(layer.data, colors, strict=True):
            attr.color = (*color, 1)
    return obj


def material(name, color, two_sided=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = not two_sided
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .9
    return mat


def atlas_detail(obj, column, row, span=2.4):
    mat = obj.data.materials[0]
    nodes = mat.node_tree.nodes
    image = next(node.image for node in bpy.data.materials["M_Atlas_GrassDirtStoneLeaf"].node_tree.nodes
                 if node.type == "TEX_IMAGE")
    if not any(node.type == "TEX_IMAGE" for node in nodes):
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        mat.node_tree.links.new(tex.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
    uv = obj.data.uv_layers.new(name="Pigment atlas")
    for face in obj.data.polygons:
        normal = face.normal
        axis = max(range(3), key=lambda i: abs(normal[i]))
        a, b = (i for i in range(3) if i != axis)
        for loop in face.loop_indices:
            position = obj.data.vertices[obj.data.loops[loop].vertex_index].co
            uv.data[loop].uv = (
                column * .5 + .25 + .232 * max(-1, min(1, position[a] / span)),
                row * .5 + .25 + .232 * max(-1, min(1, (position[b] - .4) / span)),
            )


def pinetree():
    wood = material("Fir bark", (.15, .105, .065))
    leaves = material("Fir needles and silver shoots", (1, 1, 1), True)
    heights, radii = (0, 1.3, 3.9, 6.2, 7.5), (.22, .15, .105, .063, .012)
    vertices = [(r * cos(i * tau / 7), r * sin(i * tau / 7), z)
                for z, r in zip(heights, radii) for i in range(7)]
    faces = [(i + j * 7, (i + 1) % 7 + j * 7, (i + 1) % 7 + (j + 1) * 7, i + (j + 1) * 7)
             for j in range(len(heights) - 1) for i in range(7)]
    make_mesh("Fir_Bark", vertices, faces, wood)
    points, needles, colors = [], [], []
    rng = Random(19222)

    def spray(x, y, z, angle, length, width, lift, shade):
        base = len(points)
        for along, across, up in ((0, 0, 0), (.24, -1, .17), (.65, -.61, .04), (1, 0, lift),
                                  (.62, .63, .03), (.23, 1, .15), (.39, 0, .23)):
            points.append((x + cos(angle) * length * along - sin(angle) * width * across,
                           y + sin(angle) * length * along + cos(angle) * width * across, z + up))
            colors.append(tuple(c * shade * (.92 + along * .38 + up * .12) for c in (.052, .158, .095)))
        needles.extend((base + i, base + (i + 1) % 6, base + 6) for i in range(6))

    for row in range(13):
        z = .92 + row * .51
        reach = (1.98 - row * .125) * rng.uniform(.82, 1.09)
        for branch in range(7):
            a = row * 2.36 + branch * tau / 7 + rng.uniform(-.17, .17)
            length = reach * rng.uniform(.79, 1.16)
            shade = .76 + rng.random() * .48
            spray(0, 0, z, a, length, reach * .29, -.34 + row * .034, shade)
            for side in (-1, 1):
                d = length * .42
                spray(d * cos(a), d * sin(a), z - .08, a + side * .62,
                      length * .6, reach * .158, -.15 if side == -1 else .06, shade * 1.19)
    make_mesh("Fir_Needles", points, needles, leaves, colors)


def background_form(name, seed, palette, rocky=False):
    rng = Random(seed)
    positions, faces, colors = [], [], []
    mat = bpy.data.materials.get("Understory and terrain pigments") or material(
        "Understory and terrain pigments", (1, 1, 1))
    offsets = ((-.72, -.17, .64), (-.16, .16, 1), (.53, -.23, .72), (.89, .21, .46))
    for cx, cy, stature in offsets:
        facets = 5 if rocky else 8
        yaw = rng.uniform(-.3, .3)
        first = len(positions)
        rings = ((-.27, .9), (.17, 1), (.55, .69), (.86, .28)) if rocky else (
            (-.21, .51), (.19, .88), (.56, .81), (.96, .36))
        for layer, (height, width) in enumerate(rings):
            for n in range(facets):
                angle = yaw + n * tau / facets + layer * (.13 if rocky else .26)
                radius = rng.uniform(.83, 1.15) * width * stature
                x = cx + cos(angle) * radius + (height * .63 if rocky else 0)
                y = cy + sin(angle) * radius * (.55 if rocky else .8)
                positions.append((x, y, (height + rng.uniform(-.09, .13)) * stature))
                color = palette[1 if layer in (1, 3) else 0]
                colors.append(tuple(channel * rng.uniform(.88, 1.05) for channel in color))
        for layer in range(3):
            for n in range(facets):
                a = first + layer * facets
                b = (n + 1) % facets
                faces.append((a + n, a + b, a + b + facets, a + n + facets))
        faces.append(tuple(range(first + 3 * facets, first + 4 * facets)))
    obj = make_mesh(name, positions, faces, mat, colors)
    atlas_detail(obj, int(name == "Forest_Understory"), int(name == "Meadow_Hedgerow"))
    for face in obj.data.polygons:
        face.use_smooth = not rocky


def woodland_birch():
    rng = Random(76833)
    positions, faces, colors = [], [], []
    branches = (
        ((0, 0, -.08, .15), (.04, 0, .65, .103), (.2, .02, 1.9, .072), (.36, .19, 3.6, .014)),
        ((.14, .02, 1.65, .08), (-.23, -.11, 2.37, .055), (-.61, -.32, 3.08, .016)),
        ((.19, .02, 1.92, .066), (.6, .03, 2.28, .041), (1.24, .02, 2.78, .014)),
        ((.18, .02, 2.17, .061), (.32, .34, 2.55, .038), (.53, .92, 3.07, .013)),
    )
    for branch in branches:
        lead = len(positions)
        for level, (x, y, z, radius) in enumerate(branch):
            for side in range(7):
                a = side * tau / 7
                positions.append((x + cos(a) * radius, y + sin(a) * radius, z + .025 * cos(a * 2)))
                bark = (.43, .39, .29) if (side + level) % 4 else (.23, .19, .145)
                colors.append(bark)
        for level in range(len(branch) - 1):
            for j in range(7):
                k = lead + level * 7
                faces.append((k + j, k + (j + 1) % 7, k + (j + 1) % 7 + 7, k + j + 7))
    bark = material("Birch bark and shallow scars", (1, 1, 1))
    make_mesh("Birch_Bark", positions, faces, bark, colors)

    positions, faces, colors = [], [], []
    crown = ((-.68, -.31, 3.14, .67, .52), (.05, -.12, 3.28, .49, .43),
             (.43, .17, 3.76, .62, .58), (1.23, .02, 2.91, .56, .42), (.50, .85, 3.24, .63, .44))
    for x, y, z, width, height in crown:
        lead = len(positions)
        for layer, (level, spread) in enumerate(((-.66, .42), (-.28, .95), (.35, .81), (.73, .39))):
            for n in range(9):
                angle = n * tau / 9 + layer * .17
                radius = width * spread * rng.uniform(.82, 1.39)
                positions.append((x + cos(angle) * radius, y + sin(angle) * radius * .82, z + level * height))
                light = rng.uniform(.88, 1.12) * (.72 + layer * .15)
                colors.append((.67 * light, .88 * light, .42 * light))
        for layer in range(3):
            for n in range(9):
                k = lead + layer * 9
                faces.append((k + n, k + (n + 1) % 9, k + (n + 1) % 9 + 9, k + n + 9))
        faces.extend((tuple(range(lead + 8, lead - 1, -1)), tuple(range(lead + 27, lead + 36))))
    leaves = material("Sunlit birch crown", (1, 1, 1))
    foliage = make_mesh("Birch_Crown", positions, faces, leaves, colors)
    atlas_detail(foliage, 0, 1)
    for face in foliage.data.polygons:
        face.use_smooth = True


def meadow_mesh(name, seed, species):
    rng = Random(seed)
    points, faces, colors = [], [], []

    def blade(x, y, angle, height, width, lean, tint):
        base = len(points)
        for t, breadth in ((0, .48), (.43, 1), (.79, .58), (1, 0)):
            for side in (-1, 1):
                points.append((x + lean * t * t * cos(angle) - width * breadth * side * sin(angle),
                               y + lean * t * t * sin(angle) + width * breadth * side * cos(angle),
                               height * t - .032))
                colors.append(tuple(channel * (.61 + .51 * t) * (.92 if side < 0 else 1.04) for channel in tint))
        faces.extend(((base, base + 1, base + 3, base + 2), (base + 2, base + 3, base + 5, base + 4),
                      (base + 4, base + 5, base + 6)))

    plots = {
        "green": ((.105, .244, .043), (.25, .386, .085), (.315, .41, .109)),
        "sedge": ((.139, .222, .064), (.22, .308, .075), (.49, .415, .102)),
        "alpine": ((.15, .167, .089), (.215, .234, .118), (.388, .315, .179)),
    }
    for i in range(9):
        theta = tau * rng.random()
        radius = rng.uniform(.035, .46)
        blade(radius * cos(theta), radius * sin(theta), theta, rng.uniform(.26, .56),
              rng.uniform(.023, .063), rng.uniform(.08, .32), rng.choice(plots[species]))
    if species == "green":
        for theta in (.3, 2.3, 4.4):
            x, y = .19 * cos(theta), .19 * sin(theta)
            height = rng.uniform(.32, .5)
            blade(x, y, theta, height, .013, .035, (.12, .31, .07))
            base = len(points)
            for i in range(7):
                angle = tau * i / 7
                radius = .058 if i % 2 == 0 else .039
                points.append((x + radius * cos(angle), y + radius * sin(angle), height + .018 * sin(angle)))
                colors.append((.84, .77, .48))
            points.append((x, y, height + .018))
            colors.append((.82, .51, .065))
            faces.extend((base + i, base + (i + 1) % 7, base + 7) for i in range(7))
    mat = bpy.data.materials.get("Meadow foliage pigment") or material("Meadow foliage pigment", (1, 1, 1), True)
    make_mesh(name, points, faces, mat, colors)


def ground_tile(image, label, column, row, scale, offset):
    src = np.empty(image.size[0] * image.size[1] * 4, dtype=np.float32)
    image.pixels.foreach_get(src)
    src = src.reshape((image.size[1], image.size[0], 4))
    n = 512
    left = image.size[0] * column // 2 + 36
    bottom = image.size[1] * row // 2 + 36
    rgb = src[bottom:bottom+n, left:left+n, :3]
    luminance = np.sum(rgb * np.array((.24, .65, .11)), axis=-1)
    elastic = (luminance - np.median(luminance)) * scale + offset
    # Fold only a narrow band, preserving the center of the hand-painted surface.
    def weld(values):
        over = 34
        result = values.copy()
        t = (np.linspace(1, 0, over)[:, None] ** 2) * .5
        shift = (values[:over] + values[:-over-1:-1]) * .5
        result[:over] = values[:over] * (1-t) + shift * t
        result[:-over-1:-1] = values[:-over-1:-1] * (1-t) + shift * t
        result[0] = result[-1] = (result[0] + result[-1]) * .5
        return result

    elastic = weld(weld(elastic).T).T
    rgba = np.ones((n, n, 4), dtype=np.float32)
    for i, factor in enumerate((1, 1, .99)):
        rgba[:,:,i] = np.clip(elastic * factor, .39, 1)
    tile = bpy.data.images.new(label, width=n, height=n, alpha=False)
    tile.pixels.foreach_set(rgba.ravel())
    tile.filepath_raw = str(OUTPUT / (label + ".png"))
    tile.file_format = "PNG"
    tile.save()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    OUTPUT.mkdir(parents=True, exist_ok=True)
    placements()
    with bpy.data.libraries.load(str(SAMPLE / "generated/ForestEdge_Original.blend")) as (source, target):
        target.objects = list(OAKS)
    for obj in target.objects:
        bpy.context.scene.collection.objects.link(obj)
        obj.hide_viewport = obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        decimate = obj.modifiers.new("Game foliage triangle budget", "DECIMATE")
        decimate.ratio = .52
        bpy.ops.object.modifier_apply(modifier=decimate.name)
        obj.select_set(False)
    pinetree()
    woodland_birch()
    meadow_mesh("Meadow_Grass", 442, "green")
    meadow_mesh("Bank_Sedge", 338, "sedge")
    meadow_mesh("Alpine_Fescue", 184, "alpine")
    background_form("Meadow_Hedgerow", 3191, ((.56, .69, .25), (.72, .84, .44)))
    background_form("Forest_Understory", 7611, ((.37, .56, .38), (.57, .79, .57)))
    background_form("Ridge_Strata", 2771, ((.5, .54, .62), (.78, .79, .76)), rocky=True)
    bpy.context.scene["source"] = str(SAMPLE.relative_to(ROOT))
    atlas = bpy.data.images.load(str(SAMPLE / "textures/T_ForestAtlas.png"), check_existing=True)
    ground_tile(atlas, "meadow-surface", 0, 1, 1.78, .82)
    ground_tile(atlas, "forest-litter", 1, 0, 1.2, .84)
    ground_tile(atlas, "weathered-stone", 0, 0, 1.19, .86)
    for image in bpy.data.images:
        if image.name.startswith("T_ForestAtlas"):
            image.scale(1024, 1024)
            image.pack()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "continent-ecology.blend"))
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "continent-ecology.glb"),
                              export_format="GLB", export_image_format="JPEG", export_image_quality=71,
                              export_vertex_color="ACTIVE",
                              export_cameras=False, export_lights=False)


if __name__ == "__main__":
    main()
