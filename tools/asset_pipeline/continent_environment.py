"""Build the playable terrain and grounded landmarks from the continent's navigation grid."""

from collections import defaultdict
from math import ceil, cos, floor, hypot, pi, sin, tau
from random import Random

import bpy
from mathutils import Vector


PALETTES = {
    "harbor": ((0.17, 0.28, 0.105), (0.35, 0.48, 0.165), (0.54, 0.43, 0.24)),
    "grassland": ((0.20, 0.32, 0.105), (0.43, 0.58, 0.154), (0.51, 0.42, 0.23)),
    "forest": ((0.11, 0.19, 0.12), (0.20, 0.30, 0.15), (0.12, 0.16, 0.19)),
    "mine": ((0.23, 0.19, 0.15), (0.36, 0.28, 0.19), (0.22, 0.29, 0.30)),
    "mountain": ((0.36, 0.36, 0.33), (0.71, 0.78, 0.78), (0.28, 0.33, 0.40)),
    "sanctuary": ((0.26, 0.22, 0.23), (0.40, 0.37, 0.29), (0.24, 0.21, 0.30)),
}

# The harbor fields sit on either side of the long slope and give way to pasture by the village.
FARM_PLOTS = (
    (-44, 87, -.24, 28, 18, "oats"), (47, 108, .31, 35, 19, "fallow"),
    (-68, 121, -.20, 34, 24, "leaf"), (48, 143, .42, 44, 20, "oats"),
    (-105, 143, -.38, 42, 22, "oats"), (-113, 223, .22, 50, 24, "fallow"),
    (-183, 194, -.43, 38, 20, "leaf"), (-202, 247, -.22, 36, 24, "oats"),
    (-260, 276, .19, 35, 22, "leaf"), (-289, 353, -.27, 35, 21, "oats"),
    (-232, 355, .12, 34, 24, "leaf"), (-255, 374, -.27, 43, 19, "fallow"),
    (-558, 407, .06, 22, 19, "leaf"),
)
COPSES = (
    (-61, 88, 15, 8), (-17, 94, 13, 6), (68, 93, 16, 9), (106, 117, 25, 11),
    (-64, 153, 14, 8), (-19, 193, 24, 12), (-147, 152, 25, 13), (-168, 212, 15, 8),
    (-156, 272, 27, 13), (-261, 243, 19, 9), (-242, 318, 16, 6), (-277, 380, 20, 9),
)


def clamp(value):
    return max(0, min(1, value))


def mix(first, second, weight):
    return tuple(a + (b - a) * weight for a, b in zip(first, second))


def plot_coordinates(x, y, plot):
    cx, cy, heading, _, _, _ = plot
    dx, dy = x - cx, y - cy
    return (dx * cos(heading) + dy * sin(heading), -dx * sin(heading) + dy * cos(heading))


class Surface:
    def __init__(self, data):
        self.x, self.y = data["origin"]
        self.step = data["step"]
        self.width = data["columns"]
        self.depth = data["rows"]
        self.rows = data["cells"]
        self.height = data["heights"]
        self.regions = data["regions"]
        self.water = data["waterLevel"]
        assert len(self.height) == (self.width + 1) * (self.depth + 1)
        assert len(self.rows) == self.depth and all(len(row) == self.width for row in self.rows)

    def vertex(self, col, row):
        return (self.x + self.step * col, self.y + self.step * row,
                self.height[row * (self.width + 1) + col])

    def cell(self, x, y):
        dx, dy = (x - self.x) / self.step, (y - self.y) / self.step
        col, row = floor(dx), floor(dy)
        if 0 <= col < self.width and 0 <= row < self.depth:
            return col, row, dx - col, dy - row
        return None

    def sample(self, x, y):
        cell = self.cell(x, y)
        if cell is None:
            return None
        col, row, u, v = cell
        if self.rows[row][col] == "0":
            return None
        sw = self.vertex(col, row)[2]
        ne = self.vertex(col + 1, row + 1)[2]
        if u >= v:
            se = self.vertex(col + 1, row)[2]
            return sw + u * (se - sw) + v * (ne - se)
        nw = self.vertex(col, row + 1)[2]
        return sw + u * (ne - nw) + v * (nw - sw)

    def region(self, x, y):
        cell = self.cell(x, y)
        ident = int(self.rows[cell[1]][cell[0]]) if cell else 0
        return self.regions[ident - 1] if ident else None

    def dry(self, x, y, radius):
        points = [self.sample(x + dx * radius, y + dy * radius)
                  for dx, dy in ((0, 0), (-1, -1), (-1, 1), (1, -1), (1, 1))]
        return all(point is not None and point > self.water + .20 for point in points)

    def ground_color(self, col, row):
        x, y, height = self.vertex(col, row)
        colors = []
        variation = (.47 + .26 * sin(x / 57 + y / 92) + .17 * cos(y / 24 - x / 31)
                     + .11 * sin(x / 17 + y / 12) * cos(y / 29 - x / 39))
        for dr in (-1, 0):
            for dc in (-1, 0):
                rr = min(self.depth - 1, max(0, row + dr))
                cc = min(self.width - 1, max(0, col + dc))
                ident = int(self.rows[rr][cc])
                if not ident:
                    continue
                region = self.regions[ident - 1]
                shade, lit, stone = PALETTES[region]
                varied = variation
                if region == "mountain":
                    varied = clamp((height - 55) / 105 + .25 * cos(y / 48 + x / 55))
                delta = abs(height - self.vertex(cc, rr)[2])
                rocky = clamp((delta - 1.4) / 6 + .17 * sin(x / 35 - y / 45))
                tint = mix(mix(shade, lit, clamp(varied)), stone, rocky)
                if height < self.water + 2:
                    tint = mix((.34, .29, .20), tint, clamp((height - self.water) / 2))
                if region in ("harbor", "grassland") and height > self.water + .5:
                    for plot in FARM_PLOTS:
                        px, py = plot_coordinates(x, y, plot)
                        influence = clamp((1 - max(abs(px) * 2 / plot[3], abs(py) * 2 / plot[4])) * 2.8)
                        tint = mix(tint, (.35, .29, .12), influence * .55)
                colors.append(tint)
        return tuple(sum(color[channel] for color in colors) / len(colors) for channel in range(3))


def build_terrain(surface, mesh, material):
    earth = material("Land pigment across grass, rock and coast", (1, 1, 1))
    ground_grain(earth, 28.0)
    terrain = bpy.data.objects.new("Study_Terrain", None)
    bpy.context.scene.collection.objects.link(terrain)
    tile = 32
    for row in range(0, surface.depth, tile):
        for col in range(0, surface.width, tile):
            vertices, faces, indices = [], [], {}
            for r in range(row, min(row + tile, surface.depth)):
                for c in range(col, min(col + tile, surface.width)):
                    if surface.rows[r][c] == "0":
                        continue
                    ring = []
                    for coord in ((c, r), (c + 1, r), (c + 1, r + 1), (c, r + 1)):
                        if coord not in indices:
                            indices[coord] = len(vertices)
                            vertices.append(surface.vertex(*coord))
                        ring.append(indices[coord])
                    faces.extend(((ring[0], ring[1], ring[2]), (ring[0], ring[2], ring[3])))
            if not faces:
                continue
            obj = mesh(f"Study_Terrain_{col}_{row}", vertices, faces, [earth])
            obj.parent = terrain
            pigment = obj.data.color_attributes.new(name="Ground pigment", type="FLOAT_COLOR", domain="POINT")
            for coord, index in indices.items():
                pigment.data[index].color = (*surface.ground_color(*coord), 1)
            tile_uv(obj, 28.0)
            for polygon in obj.data.polygons:
                polygon.use_smooth = True


def ground_grain(material, stride):
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    image = bpy.data.images.get("Seamless earthen grain")
    if not image:
        size = 256
        image = bpy.data.images.new("Seamless earthen grain", width=size, height=size, alpha=False)
        rng = Random(8489)
        texels = []
        noise = [[rng.random() for _ in range(16)] for _ in range(16)]

        def wash(i, j, scale):
            x, y = i * scale / size, j * scale / size
            cell_x, cell_y = floor(x), floor(y)
            a, b = x - cell_x, y - cell_y
            a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
            left = noise[cell_y % scale][cell_x % scale] * (1 - a) + noise[cell_y % scale][(cell_x + 1) % scale] * a
            right = noise[(cell_y + 1) % scale][cell_x % scale] * (1 - a) + noise[(cell_y + 1) % scale][(cell_x + 1) % scale] * a
            return left + (right - left) * b

        for j in range(size):
            for i in range(size):
                value = .79 + .12 * wash(i, j, 5) + .08 * wash(i, j, 16) + rng.uniform(-.007, .007)
                texels.extend((value, value, value, 1))
        image.pixels.foreach_set(texels)
        image.pack()
    painter = nodes.new("ShaderNodeTexImage")
    painter.image = image
    painter.label = f"{stride:g} m ground tile"
    material.node_tree.links.new(painter.outputs["Color"], shader.inputs["Base Color"])
    return material


def tile_uv(obj, stride):
    uv = obj.data.uv_layers.new(name="Ground tile")
    for loop in obj.data.loops:
        x, y, _ = obj.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = x / stride, y / stride


def import_piece(path, name, target, location, scale=1):
    """Flatten the source's one piece to its own ground base before planting it."""
    with bpy.data.libraries.load(str(path), link=False) as (_, incoming):
        incoming.objects = [name]
    (obj,) = incoming.objects
    assert obj and obj.type == "MESH", name
    source = obj.matrix_world.copy()
    obj.data = obj.data.copy()
    obj.data.transform(source)
    bounds = tuple((min(v.co[i] for v in obj.data.vertices), max(v.co[i] for v in obj.data.vertices))
                   for i in range(3))
    anchor = Vector(((bounds[0][0] + bounds[0][1]) / 2,
                     (bounds[1][0] + bounds[1][1]) / 2, bounds[2][0]))
    for vertex in obj.data.vertices:
        vertex.co = (vertex.co - anchor) * scale
    obj.parent = target
    obj.matrix_parent_inverse.identity()
    obj.rotation_euler = (0, 0, 0)
    obj.scale = (1, 1, 1)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    return obj


def dress_discoveries(surface, discoveries, root, mesh, box, roof, spire, material, distance, timber, stone):
    bronze = material("Weathered hardware", (.30, .22, .12))
    cloth = material("Rope and canvas", (.64, .43, .20))
    iron = material("Riveted fire-dark iron", (.13, .16, .18))
    embers = material("Amber enclosure glass", (.63, .25, .055))
    spell = material("Glyph in lavender quartz", (.41, .26, .68))
    for mat, strength in ((embers, .8), (spell, .65)):
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Emission Color"].default_value = mat.diffuse_color
        shader.inputs["Emission Strength"].default_value = strength

    for site in discoveries:
        ident, region, x, y = (site[key] for key in ("id", "region", "x", "z"))
        level = surface.sample(x, y)
        assert level is not None and level > surface.water, (ident, x, y)
        group = bpy.data.objects.new(f"WorldSite_{ident}", None)
        bpy.context.scene.collection.objects.link(group)
        # Keep room for a player reading the site while its tall elements stay behind it.
        px, py = x, y + 4.5
        if ident == "harbor-boat-yard":
            py += 3
        pz = surface.sample(px, py)
        if pz is None or pz <= surface.water:
            py = y - 4.5
            pz = surface.sample(px, py)
        assert pz is not None and pz > surface.water, (ident, px, py)
        pz -= .20
        if ident == "harbor-boat-yard":
            for index in range(9):
                dy = -4 + index
                beam = 1.9 * (1 - .70 * (dy / 4.3) ** 2)
                if index in (2, 6):
                    box("SolidWorld_Shipwright stocks", (px, py + dy, pz + .30),
                        (5.05, .47, .7), timber, group)
                points = [(px + beam * sin(t * pi / 8), py + dy, pz + 1.75 - 1.20 * cos(t * pi / 8))
                          for t in range(-4, 5)]
                for a, b in zip(points, points[1:]):
                    tube("SolidWorld_Shipwright bent ribs", a, b, .12, timber, group)
            tube("SolidWorld_Boat keel", (px, py - 4.9, pz + .58), (px, py + 4.9, pz + .58), .20, timber, group)
            for dx in (-1, 1):
                tube("SolidWorld_Keel frame strake", (px + dx * .50, py - 4.1, pz + .90),
                     (px + dx * .50, py + 4.1, pz + .90), .12, bronze, group)
        elif ident == "terrace-reservoir":
            for dx, dy, width, depth in ((-3, 0, .72, 5.6), (3, 0, .72, 5.6), (0, 2.7, 6.0, .75)):
                box("SolidWorld_Terrace masonry reservoir", (px + dx, py + dy, pz + .55),
                    (width, depth, 1.40), stone, group)
            box("DetailWorld_Irrigation stored rainwater", (px, py, pz + .74), (5.28, 4.50, .06), iron, group)
            for dx in (-1.15, 1.15):
                box("SolidWorld_Outflow gate support", (px + dx, py - 2.55, pz + .63),
                    (.37, .43, 1.63), timber, group)
            for index in range(6):
                box("SolidWorld_Outflow stop-log", (px, py - 2.55, pz + .18 + index * .19),
                    (2.22, .28, .17), timber, group)
        elif ident == "timber-staging":
            for dx in (-2.7, 2.7):
                for dy in (-1.80, 1.8):
                    box("SolidWorld_Forest sorting rack posts", (px + dx, py + dy, pz + .94),
                        (.29, .31, 2.02), timber, group)
                tube("SolidWorld_Loading rack beam", (px + dx, py - 2.05, pz + .63),
                     (px + dx, py + 2.05, pz + .63), .17, timber, group)
            for index in range(8):
                dy = (index % 4) * .64 - 1.15 + .20 * (index // 4)
                z = pz + .87 + (index // 4) * .53
                end = 3.7 - (index % 3) * .19
                tube("SolidWorld_Debarked saw logs", (px - end, py + dy - .1, z),
                     (px + end, py + dy + .1, z), .25, cloth, group)
        elif ident == "ore-sorting":
            for dx in (-2.55, 2.55):
                for dy in (-1.7, 1.65):
                    height = 1.9 if dy > 0 else 1.2
                    box("SolidWorld_Grizzly screen prop", (px + dx, py + dy, pz + height / 2),
                        (.29, .32, height), timber, group)
            for index in range(13):
                dx = -2.65 + index * .44
                tube("SolidWorld_Grizzly screen iron grate", (px + dx, py - 1.7, pz + 1.18),
                     (px + dx, py + 1.65, pz + 1.9), .08, iron, group)
            for index in range(11):
                sign = -1 if index % 2 else 1
                dx, dy = sign * (2.8 + (index % 4) * .52), (index % 3) * .66 - .75
                spire(group, "DetailWorld_Sorted ore sample", px + dx, py + dy, pz, .24, .42 + .13 * (index % 4),
                      spell if sign > 0 else stone, 5, index)
        elif ident == "ridge-beacon":
            spire(group, "SolidWorld_Dry stone beacon base", px, py, pz - .24, 2.25, 1.12, stone, 11, .4)
            for i in range(8):
                angle = i * tau / 8
                x0, y0 = px + cos(angle) * .65, py + sin(angle) * .65
                x1, y1 = px + cos(angle) * 1.6, py + sin(angle) * 1.6
                tube("SolidWorld_Blackened fire bowl ribs", (x0, y0, pz + .6), (x1, y1, pz + 2.1), .12, iron, group)
                dx, dy = cos(angle + tau / 8) * 1.6, sin(angle + tau / 8) * 1.6
                tube("SolidWorld_Beacon rim", (x1, y1, pz + 2.1), (px + dx, py + dy, pz + 2.1), .12, iron, group)
                spire(group, "DetailWorld_Guarded beacon fire", x0, y0, pz + .83,
                      .39, 1.62 + .3 * sin(angle * 3), embers, 5, angle)
        elif ident == "rune-outfall":
            for i in range(7):
                dy = i * .57 - 1.7
                for sign in (-1, 1):
                    box("SolidWorld_Broken rune drain wall", (px + sign * 1.6, py + dy, pz + .44 + .15 * sin(i * 4)),
                        (.57, .49, 1.13), stone, group)
                box("DetailWorld_Quartz outfall seam", (px, py + dy, pz + .14), (.20 + i * .025, .53, .13), spell, group)
            spire(group, "SolidWorld_Fractured spell weir", px, py + 3.2, pz - .19, 1.35, 3.75, stone, 5, .84)
        elif region == "harbor":
            for dx in (-2.4, 2.4):
                box("SolidWorld_Net rack upright", (px + dx, py, pz + 1.2), (.35, .38, 2.6), timber, group)
            box("DetailWorld_Net rack crossbar", (px, py, pz + 2.4), (5.2, .3, .2), timber, group)
            points, faces = [], []
            for index in range(1, 12):
                t = index / 12
                left = px - 2.3 + t * 4.6
                for slope in (-1, 1):
                    offset = len(points)
                    points.extend(((left, py - .11, pz + 2.32),
                                   (left + .045, py - .11, pz + 2.32),
                                   (left + slope * .70 + .045, py - .13, pz + .60),
                                   (left + slope * .70, py - .13, pz + .60)))
                    faces.append((offset, offset + 1, offset + 2, offset + 3))
            mesh("DetailWorld_Hanging diamond net", points, faces, [cloth]).parent = group
            op = root / "assets_raw/world/harbor/pilot/shore-rescue/shore-rescue-modules.blend"
            import_piece(op, "Twisted flax strand 1", group, (px + 2.65, py + 1.2, pz + .18))
        elif region == "grassland":
            for dx in (-1.7, 1.7):
                box("SolidWorld_Sluice stone headwall", (px + dx, py, pz + .65), (.85, 3.2, 1.65), stone, group)
            for index in range(8):
                box("SolidWorld_Cedared sluice gate stave",
                    (px - 1.13 + .32 * index, py, pz + .53), (.28, .27, 1.55), timber, group)
            box("DetailWorld_Sluice handwheel hub", (px, py, pz + 1.7), (.64, .26, .45), iron, group)
            import_piece(root / "assets_raw/world/harbor/pilot/shore-rescue/shore-rescue-modules.blend",
                         "Hand_hewn_perforated_millstone", group, (px + 2.25, py - 1.0, pz + .15))
        elif region == "forest":
            spire(group, "SolidWorld_Leaning waystone", px, py, pz - .42, 1.5, 4, stone, 5, .39)
            for index in range(3):
                box("DetailWorld_Inlaid way glyph", (px, py - 1.05, pz + 1.1 + index * .34),
                    (.58 - .08 * index, .34, .09), spell, group)
            for index in range(4):
                spire(group, "DetailWorld_Bluebell undergrowth", px + 1.7 * cos(index * 2.4),
                      py + 1.7 * sin(index * 2.4), pz - .08, .18, .55 + .1 * index, spell, 5)
        elif region == "mine":
            spire(group, "SolidWorld_Stone turntable", px, py, pz - .1, 2.5, .65, stone, 12)
            for lateral in (-.53, .53):
                box("DetailWorld_Turntable rail", (px + lateral, py, pz + .49), (.055, 4.8, .08), iron, group)
            for index in range(7):
                box("DetailWorld_Rail sleeper", (px, py - 1.95 + .64 * index, pz + .43),
                    (1.35, .20, .13), timber, group)
            box("SolidWorld_Ore car iron tub", (px, py + 1, pz + .95), (1.16, 1.96, .68), iron, group)
            spire(group, "DetailWorld_Spilled echo quartz", px, py + 1, pz + 1.18, .30, .79, spell, 5)
        elif region == "mountain":
            for dx in (-2.2, 2.2):
                box("SolidWorld_Snow shelter side wall", (px + dx, py, pz + 1.25),
                    (.45, 4.7, 2.8), stone, group)
            box("SolidWorld_Windbreak back", (px, py + 2.1, pz + 1.25), (4.5, .45, 2.8), stone, group)
            roof(group, (px, py, pz + 2.65), 5.6, 5.9, 1.38, timber)
            roof(group, (px, py, pz + 2.71), 5.5, 5.8, 1.43, material("Wind-packed roof snow", (.75, .82, .85)))
        else:
            for dx in (-2.6, 2.6):
                box("SolidWorld_Shattered terrace pier", (px + dx, py, pz + 1),
                    (.94, .90, 2.5), stone, group)
            box("SolidWorld_Inscription reading table", (px, py, pz + .95),
                (1.85, 1.0, .28), stone, group)
            box("SolidWorld_Table foundation", (px, py, pz + .37), (.85, .78, 1), stone, group)
            for index in range(5):
                box("DetailWorld_Lavender carved strokes",
                    (px - .68 + index * .34, py, pz + 1.08),
                    (.083, .54, .035), spell, group)
        for offset in (-1, 1):
            lx, ly = x + offset * 3.3, y + 1.25
            if not surface.dry(lx, ly, .24) or distance(lx, ly) < 3:
                continue
            lamp = surface.sample(lx, ly)
            box("SolidWorld_Marker lamp post", (lx, ly, lamp + .62), (.14, .14, 1.35), timber, group)
            box("DetailWorld_Marker light", (lx, ly, lamp + 1.44), (.28, .28, .35), embers, group)
            roof(group, (lx, ly, lamp + 1.64), .52, .52, .18, iron)


def tube(name, a, b, radius, mat, parent):
    start, end = Vector(a), Vector(b)
    axis = end - start
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius, depth=axis.length,
                                        location=(start + end) * .5)
    piece = bpy.context.object
    piece.name = name
    piece.rotation_euler = axis.to_track_quat("Z", "Y").to_euler()
    piece.data.materials.append(mat)
    piece.parent = parent


class Details:
    def __init__(self, tile_width=130):
        self.batches = defaultdict(lambda: [[], [], []])
        self.tile_width = tile_width

    def add(self, name, origin, material, points, faces):
        x, y, z = origin
        vertices, polygons, palette = self.batches[name, floor(x / self.tile_width), floor(y / self.tile_width)]
        index = len(vertices)
        vertices.extend((x + a, y + b, z + c) for a, b, c in points)
        polygons.extend(tuple(index + i for i in face) for face in faces)
        palette.extend([tuple(material.diffuse_color)] * len(points))

    def write(self, mesh, prefix="DetailWorld_"):
        mat = bpy.data.materials.get("Painted foliage and ground detail")
        if mat is None:
            mat = bpy.data.materials.new("Painted foliage and ground detail")
        for (name, col, row), (vertices, faces, palette) in self.batches.items():
            obj = mesh(f"{prefix}{name}_{col}_{row}", vertices, faces, [mat])
            colors = obj.data.color_attributes.new(name="Painted detail", type="FLOAT_COLOR", domain="POINT")
            for color, pigment in zip(colors.data, palette):
                color.color = pigment
            if name == "Vegetation":
                for face in obj.data.polygons:
                    face.use_smooth = True


def vegetation(surface, data, discoveries, edges, nearest, mesh, material, tree_sites=None):
    rng = Random(411920)
    details = Details(tile_width=180)
    solids = Details(tile_width=180)
    footprints = []
    bark = material("Roots and coppiced branches", (.19, .11, .06))
    leaf_colors = {
        "harbor": (.23, .34, .115), "grassland": (.33, .48, .10), "forest": (.095, .24, .13),
        "mine": (.24, .28, .145), "mountain": (.20, .28, .22), "sanctuary": (.285, .26, .13),
    }
    leaves = {region: material(f"{region} new leaves", color) for region, color in leaf_colors.items()}
    tips = {region: material(f"{region} sunlit leaves", tuple(value * 1.25 for value in color))
            for region, color in leaf_colors.items()}
    stems = {region: material(f"{region} stems and low plants", mix(color, (.42, .38, .16), .3))
             for region, color in leaf_colors.items()}
    seed_heads = material("Gold wild-oat heads", (.66, .52, .23))
    slate = material("Split slate and beach cobbles", (.28, .30, .30))
    flowering = material("Cream field flowers", (.70, .65, .37))

    def crown(x, y, z, width, depth, height, mat, angle):
        sides = 7
        rings = ((-.62, .49), (-.18, .95), (.29, .89), (.64, .35))
        points = []
        for index, (elevation, spread) in enumerate(rings):
            for step in range(sides):
                a = step * tau / sides + angle + .13 * index
                irregular = .92 + .11 * sin(step * 1.83 + angle) + .065 * cos(index + step * 3.16)
                points.append((width * cos(a) * spread * irregular, depth * sin(a) * spread * irregular,
                               height * elevation + .07 * height * cos(a * 2)))
        faces = [(offset + i, offset + (i + 1) % sides, offset + (i + 1) % sides + sides, offset + i + sides)
                 for offset in (0, sides, sides * 2) for i in range(sides)]
        faces.extend((tuple(range(sides - 1, -1, -1)), tuple(range(sides * 3, sides * 4))))
        details.add("Vegetation", (x, y, z), mat, points, faces)

    def solid(origin, mat, points, faces):
        x, y, _ = origin
        footprints.append([round(x + min(a for a, _, _ in points), 4),
                           round(y + min(b for _, b, _ in points), 4),
                           round(x + max(a for a, _, _ in points), 4),
                           round(y + max(b for _, b, _ in points), 4)])
        solids.add("Woodland and weathered stone", origin, mat, points, faces)

    def grass(x, y, region, scale):
        z = surface.sample(x, y)
        if z is None or z < surface.water + .06:
            return
        angle = rng.uniform(0, tau)
        for blade in range(3):
            a = angle + blade * tau / 3
            sx, sy = .06 * scale * cos(a), .06 * scale * sin(a)
            height = rng.uniform(.11, .29) * scale
            points = ((sx, sy, -.025), (-sx, -sy, -.025), (-sy * 1.9, sx * 1.9, height))
            details.add("Vegetation", (x, y, z), stems[region], points, ((0, 1, 2),))

    def tree(x, y, region, height, broadleaf=False):
        h = surface.sample(x, y) - .21
        angle = rng.uniform(0, tau)
        if tree_sites is not None:
            tree_sites.append([round(x, 3), round(y, 3), round(h, 3),
                               round(height, 3), round(angle, 3), int(broadleaf)])
        width = height * rng.uniform(.16, .25)
        root_radius = height * .065
        angles = [angle + tau * i / 6 for i in range(6)]
        points = [(cos(a) * root_radius * taper + cos(angle) * level * .105,
                   sin(a) * root_radius * taper + sin(angle) * level * .105, level)
                  for level, taper in ((0, 1), (height * .23, .67), (height * .69, .36)) for a in angles]
        faces = [(i + band, (i + 1) % 6 + band, (i + 1) % 6 + band + 6, i + band + 6)
                 for band in (0, 6) for i in range(6)]
        faces.append(tuple(range(12, 18)))
        solid((x, y, h), bark, points, faces)
        if broadleaf:
            lobes = rng.randint(3, 5)
            for index in range(lobes):
                branch_turn = angle + index * tau / lobes
                reach = width * rng.uniform(.34, .77)
                cx, cy = x + reach * cos(branch_turn), y + reach * sin(branch_turn)
                canopy = width * rng.uniform(.70, 1.04)
                crown(cx, cy, h + height * rng.uniform(.53, .76), canopy, canopy * rng.uniform(.76, 1.2),
                      height * rng.uniform(.28, .48), tips[region] if index % 3 == 0 else leaves[region],
                      branch_turn)
            return
        for level, scale in enumerate((1, .82, .59)):
            if region in ("forest", "mountain"):
                wiggle = scale * .2
                tier_height = height * (.42 if level == 2 else .39)
            else:
                wiggle = scale * width * .42
                tier_height = height * .34
            tx = x + cos(angle + level * 2.1) * wiggle
            ty = y + sin(angle + level * 2.1) * wiggle
            radius = width * scale
            points = tuple((radius * cos(i * tau / 7), radius * sin(i * tau / 7), 0)
                           for i in range(7)) + ((width * .18, 0, tier_height), (0, 0, -.32))
            faces = tuple((i, (i + 1) % 7, 7) for i in range(7)) + tuple((i, 8, (i + 1) % 7) for i in range(7))
            details.add("Vegetation", (tx, ty, h + height * (.43 + level * .107)),
                        leaves[region] if level < 2 else tips[region], points, faces)

    work_sites = [(site["x"], site["z"], 17) for site in discoveries]
    occupied = list(work_sites)
    occupied += [(landmark["x"], landmark["z"], 78 if landmark["id"] in ("meadow", "lumber") else 47)
                 for landmark in data["landmarks"]]
    trail_segments = [(ax, ay, bx - ax, by - ay) for site in discoveries
                      for (ax, ay), (bx, by) in zip(site.get("trail", []), site.get("trail", [])[1:])
                      if (ax, ay) != (bx, by)]

    def clear(x, y, radius, reservations=occupied):
        limit = radius + 2.1
        if any(hypot(x - tx, y - ty) <= gap + radius for tx, ty, gap in reservations):
            return False
        for ax, ay, dx, dy in trail_segments:
            t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
            if hypot(x - ax - t * dx, y - ay - t * dy) <= limit:
                return False
        return True

    def clear_field(x, y, margin):
        for plot in FARM_PLOTS:
            px, py = plot_coordinates(x, y, plot)
            if abs(px) <= plot[3] / 2 + margin and abs(py) <= plot[4] / 2 + margin:
                return False
        return True

    span = 47
    for iy in range(0, int(surface.step * surface.depth), span):
        for ix in range(0, int(surface.step * surface.width), span):
            x, y = surface.x + ix + rng.uniform(0, span), surface.y + iy + rng.uniform(0, span)
            region = surface.region(x, y)
            if not region or not surface.dry(x, y, 2.4) or not clear(x, y, 4) or not clear_field(x, y, 1):
                continue
            roll = rng.random()
            pocket = sin(x / 150 + y / 100) + .61 * cos(y / 74 - x / 88)
            gap = nearest(x, y)
            if gap > 7 and roll < (.55 if region == "forest" else .23) + .15 * pocket:
                for index in range(2 if region == "forest" else 1):
                    bx = x + index * 3.5
                    by = y + index * 2
                    if surface.dry(bx, by, 1.7) and nearest(bx, by) > 7 and clear(bx, by, 2.4):
                        tree(bx, by, region, rng.uniform(4.0, 7.5))
            elif gap > 4 and (roll > .68 or region in ("mountain", "mine")):
                radius = rng.uniform(.32, 1.45)
                z = surface.sample(x, y)
                height = radius * rng.uniform(.58, 1.22)
                angles = [roll * tau + i * tau / 5 for i in range(5)]
                points = [(cos(a) * radius * scale, sin(a) * radius * scale, lift)
                          for lift, scale in ((0, 1), (height * .58, .66)) for a in angles]
                points.append((.20 * radius, -.19 * radius, height))
                faces = [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)]
                faces.extend((i + 5, (i + 1) % 5 + 5, 10) for i in range(5))
                solid((x, y, z - .31 * radius), slate, points, faces)
            if region != "mountain" or roll > .73:
                for _ in range(6):
                    grass(x + rng.uniform(-7, 7), y + rng.uniform(-7, 7), region, rng.uniform(.7, 1.2))

    for a, b in edges:
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = hypot(dx, dy)
        nx, ny = -dy / length, dx / length
        for step in range(0, int(length), 13):
            ratio = step / length
            for side in (-1, 1):
                offset = side * ((1 - ratio) * a[2] + ratio * b[2] + rng.uniform(1.0, 4.6))
                x, y = a[0] + dx * ratio + nx * offset, a[1] + dy * ratio + ny * offset
                region = surface.region(x, y)
                if not region or not clear(x, y, 0) or nearest(x, y) < .5:
                    continue
                for _ in range(5):
                    px, py = x + rng.uniform(-1.3, 1.3), y + rng.uniform(-1.3, 1.3)
                    if nearest(px, py) > .42:
                        grass(px, py, region, rng.uniform(.8, 1.2))
                z = surface.sample(x, y)
                if z is not None and z > surface.water + .10 and rng.random() < .1 and region != "mountain":
                    points = ((-.12, 0, 0), (.12, 0, 0), (.07, 0, .26), (-.07, 0, .26))
                    details.add("Vegetation", (x, y, z), seed_heads, points, ((0, 1, 2, 3),))

    farmsteads = work_sites + [(-240, 268, 10), (-184, 284, 10), (-239, 322, 9),
                              (-207, 314, 8), (-184, 316, 8)]
    woodland = ((-446, 789, 19, 11), (-474, 833, 26, 16), (-505, 785, 25, 14),
                (-552, 821, 22, 16), (-593, 747, 31, 17), (-631, 790, 34, 17),
                (-670, 731, 29, 15), (-696, 799, 37, 22), (-752, 783, 32, 16),
                (-755, 727, 23, 13), (-799, 760, 29, 15), (-725, 826, 42, 21))
    for cx, cy, radius, population in COPSES + woodland:
        cluster = []
        for index in range(population * 2):
            angle = rng.uniform(0, tau)
            offset = radius * rng.uniform(.25, 1)
            x, y = cx + cos(angle) * offset, cy + sin(angle) * offset * .72
            region = surface.region(x, y)
            if not region or nearest(x, y) < 4 or not surface.dry(x, y, 1.1) or not clear_field(x, y, .7):
                continue
            if not clear(x, y, 2.4, farmsteads):
                continue
            if any(hypot(x - a, y - b) < 2.65 for a, b in cluster):
                continue
            cluster.append((x, y))
            height = rng.uniform(5.5, 14.2) if region == "forest" else rng.uniform(4.0, 9.2)
            tree(x, y, region, height, broadleaf=region != "forest" or rng.random() < .34)
            if len(cluster) == population:
                break
        for _ in range(population * 3):
            angle = rng.uniform(0, tau)
            offset = radius * rng.uniform(.72, 1.35)
            x, y = cx + cos(angle) * offset, cy + sin(angle) * offset * .76
            region = surface.region(x, y)
            z = surface.sample(x, y)
            if not region or z is None or z < surface.water + .38 or nearest(x, y) < 1 or not clear_field(x, y, .22):
                continue
            spread = rng.uniform(.35, .9)
            crown(x, y, z + spread * .42, spread, spread * rng.uniform(.58, .91), spread,
                  leaves[region], angle)

    for a, b in edges:
        if max(a[1], b[1]) > 450 or min(a[1], b[1]) < 65:
            continue
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = hypot(dx, dy)
        for step in range(2, int(length), 4):
            t = step / length
            side = -1 if rng.random() < .5 else 1
            offset = side * ((1 - t) * a[2] + t * b[2] + rng.uniform(1.35, 3.2))
            cx, cy = a[0] + dx * t - dy / length * offset, a[1] + dy * t + dx / length * offset
            for index in range(13):
                x, y = cx + rng.uniform(-1.5, 1.5), cy + rng.uniform(-1.25, 1.25)
                region = surface.region(x, y)
                z = surface.sample(x, y)
                if not region or z is None or z < surface.water + .36 or nearest(x, y) < .9:
                    continue
                grass(x, y, region, rng.uniform(1.1, 1.83))
                if index % 6 == 0:
                    points = ((-.07, -.04, .24), (.08, -.06, .28), (.05, .04, .35), (-.04, .08, .31))
                    details.add("Vegetation", (x, y, z), flowering, points, ((0, 1, 2, 3),))
    if mesh is not None:
        details.write(mesh)
        solids.write(mesh, prefix="DecorationWorld_")
    return footprints


def farm_rows(surface, discoveries, distance, mesh, material):
    soil = material("Damp plow furrows", (.30, .185, .077))
    crown_tints = {"oats": material("Ripened barley rows", (.65, .55, .185)),
                   "leaf": material("Dark leaf kitchen rows", (.24, .45, .125)),
                   "fallow": material("Turned resting terraces", (.355, .251, .11))}
    details = Details()
    rng = Random(588123)
    for x, y, heading, width, depth, crop in FARM_PLOTS:
        c, s = cos(heading), sin(heading)
        for row in range(int(depth / 1.65)):
            dy = row * 1.65 - depth / 2
            for col in range(int(width / 2)):
                dx = col * 2 - width / 2 + sin(row * 1.5) * .47
                offset = dy + sin(dx / 9) * 1.2
                px, py = x + dx * c - offset * s, y + dx * s + offset * c
                if not surface.dry(px, py, 1.2) or distance(px, py) < 2.4:
                    continue
                if any(hypot(px - site["x"], py - site["z"]) < 6 for site in discoveries):
                    continue
                z = surface.sample(px, py)
                corners = [(u * c - v * s, u * s + v * c)
                           for u, v in ((-1, -.42), (1, -.42), (1, .42), (-1, .42))]
                base = tuple((u, v, surface.sample(px + u, py + v) - z + .065) for u, v in corners)
                details.add("Cultivated terraces", (px, py, z), soil if crop != "fallow" else crown_tints[crop],
                            base, ((0, 1, 2, 3),))
                if crop == "fallow":
                    continue
                for along in (-.68, -.23, .23, .68):
                    rise = rng.uniform(.37, .78) if crop == "oats" else rng.uniform(.15, .47)
                    cross = rng.uniform(-.17, .17)
                    bx, by = along * c - cross * s, along * s + cross * c
                    ground = surface.sample(px + bx, py + by)
                    points = ((-.17, -.03, 0), (.18, .02, 0), (.04, .14, rise), (-.035, -.17, rise * .56))
                    details.add("Cultivated terraces", (px + bx, py + by, ground), crown_tints[crop],
                                points, ((0, 1, 2), (0, 2, 3)))
    details.write(mesh)


def use_trails(surface, discoveries, edges, mesh, material):
    footpath = material("Compacted earth from repeated foot traffic", (.36, .29, .185))
    details = Details()
    for site in discoveries:
        x, y = site["x"], site["z"]
        closest = None
        gap = float("inf")
        for a, b in edges:
            dx, dy = b[0] - a[0], b[1] - a[1]
            projection = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))
            point = (a[0] + dx * projection, a[1] + dy * projection)
            candidate = hypot(x - point[0], y - point[1])
            if candidate < gap:
                gap, closest = candidate, point
        trail = site.get("trail", [closest, (x, y)] if gap >= 4 else [])
        if not trail:
            continue
        for (ax, ay), (bx, by) in zip(trail, trail[1:]):
            length = hypot(bx - ax, by - ay)
            if length < .01:
                continue
            ux, uy = (bx - ax) / length, (by - ay) / length
            vertices, faces, previous = [], [], None
            steps = ceil(length)
            for step in range(steps + 1):
                ratio = step / steps
                curve = min(.90, length / 22) * sin(ratio * pi)
                px, py = ax + (bx - ax) * ratio - uy * curve, ay + (by - ay) * ratio + ux * curve
                pair = []
                for offset in (-.76 - .14 * cos(step), .77 + .12 * sin(step * 2)):
                    tx, ty = px - uy * offset, py + ux * offset
                    level = surface.sample(tx, ty)
                    if level is None or level < surface.water + .09:
                        break
                    pair.append((tx - ax, ty - ay, level + .055))
                if len(pair) != 2:
                    previous = None
                    continue
                if previous is not None:
                    faces.append((previous + 1, previous, len(vertices), len(vertices) + 1))
                previous = len(vertices)
                vertices.extend(pair)
            if faces:
                details.add(site["id"] + " approach path", (ax, ay, 0), footpath, vertices, faces)
    details.write(mesh)
