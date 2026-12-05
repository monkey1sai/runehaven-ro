"""Build the Runehaven route study in Blender, or run with Python and --measure-area."""

import json
import sys
from math import ceil, cos, floor, hypot, sin, sqrt, tau
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = json.loads((ROOT / "src/data/world/world-blockout.json").read_text(encoding="utf-8"))


def distance_to_segment(x, y, edge):
    ax, ay, aw, ah = edge[0]
    bx, by, bw, bh = edge[1]
    dx, dy = bx - ax, by - ay
    along = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    distance = (x - ax - along * dx) ** 2 + (y - ay - along * dy) ** 2
    return distance, aw + (bw - aw) * along, ah + (bh - ah) * along


def measure_walkable_area(sections, player_radius, step):
    """Return center-sampled area and conservative cell bounds in horizontal square meters."""
    cell_radius = step / sqrt(2)
    rounding_guard = 1e-8
    edges = [edge for points in sections.values() for edge in zip(points, points[1:])]
    max_clearance = max(point[2] for edge in edges for point in edge) - player_radius
    # A possibly walkable cell has a center no farther than max_clearance + cell_radius.
    # Index every edge that could compete for the closest road anywhere inside that cell.
    reach = max_clearance + 3 * cell_radius + rounding_guard
    candidate_edges = {}
    for a, b in edges:
        width_slope = abs(b[2] - a[2]) / hypot(b[0] - a[0], b[1] - a[1])
        uncertainty = cell_radius * (1 + width_slope) + rounding_guard
        first_row = ceil((min(a[1], b[1]) - reach) / step - 0.5)
        last_row = floor((max(a[1], b[1]) + reach) / step - 0.5)
        for row in range(first_row, last_row + 1):
            z = (row + 0.5) * step
            dz = b[1] - a[1]
            low = max(0, min(1, (z - reach - a[1]) / dz)) if dz else 0
            high = max(0, min(1, (z + reach - a[1]) / dz)) if dz else 1
            low_x, high_x = sorted((a[0] + low * (b[0] - a[0]), a[0] + high * (b[0] - a[0])))
            first_col = ceil((low_x - reach) / step - 0.5)
            last_col = floor((high_x + reach) / step - 0.5)
            for col in range(first_col, last_col + 1):
                candidate_edges.setdefault((col, row), []).append(((a, b), uncertainty))

    estimated = guaranteed = possible = 0
    for (col, row), nearby in candidate_edges.items():
        x, z = (col + 0.5) * step, (row + 0.5) * step
        samples = []
        for edge, uncertainty in nearby:
            squared_distance, width, _ = distance_to_segment(x, z, edge)
            gap = sqrt(squared_distance)
            margin = width - player_radius - gap
            samples.append((gap, margin, uncertainty))
        # Equal distances keep the first road, matching closestBlockoutRoad in the browser.
        nearest, margin, _ = min(samples, key=lambda sample: sample[0])
        if nearest > max_clearance + cell_radius + rounding_guard:
            continue
        estimated += margin >= 0
        # Segment distances can each change by at most a cell radius. The picker's nearest
        # segment may switch within the cell, so consider every segment within two radii.
        competing = [sample for sample in samples if sample[0] <= nearest + 2 * cell_radius + rounding_guard]
        guaranteed += all(clearance >= uncertainty for _, clearance, uncertainty in competing)
        possible += any(clearance >= -uncertainty for _, clearance, uncertainty in competing)

    square_meters = step ** 2
    assert guaranteed <= estimated <= possible
    return tuple(count * square_meters for count in (estimated, guaranteed, possible))


if "--measure-area" in sys.argv:
    capsule = [[0, 0, 2.3, 0], [0, 20, 2.3, 0]]
    single = measure_walkable_area({"road": capsule}, 0.3, 0.5)
    duplicate = measure_walkable_area({"road": capsule, "overlap": capsule}, 0.3, 0.5)
    assert single == duplicate and single[1] <= 80 + 2 * tau <= single[2]
    for step in (1, 0.5):
        estimate, lower, upper = measure_walkable_area(DATA["sections"], DATA["playerRadiusM"], step)
        print(f"{step:g} m grid: {estimate:,.2f} m^2 (conservative interval {lower:,.2f} to {upper:,.2f} m^2)")
    sys.exit(0)

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from continent_environment import (Surface, build_terrain, dress_discoveries, farm_rows,
                                   use_trails, vegetation)
from continent_landscapes import regional_landscapes
from build_harbor import projected_uv

surface = Surface(json.loads((ROOT / "src/data/world/continent-surface.json").read_text(encoding="utf-8")))
discoveries = json.loads((ROOT / "src/data/world/continent-discoveries.json").read_text(encoding="utf-8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
bpy.context.preferences.filepaths.save_version = 0
textured = {}


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = 0.85
    return mat


def mesh(name, vertices, faces, materials):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(vertices, [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    scene.collection.objects.link(obj)
    for mat in materials:
        geometry.materials.append(mat)
    if len(materials) == 1 and materials[0].name in textured:
        projected_uv(obj, textured[materials[0].name])
    return obj


def box(name, location, size, mat, parent):
    x, y, z = location
    sx, sy, sz = (value / 2 for value in size)
    vertices = [(x + dx * sx, y + dy * sy, z + dz * sz)
                for dz in (-1, 1) for dy in (-1, 1) for dx in (-1, 1)]
    faces = [(2, 3, 1, 0), (4, 5, 7, 6), (0, 1, 5, 4), (3, 2, 6, 7), (2, 0, 4, 6), (1, 3, 7, 5)]
    obj = mesh(name, vertices, faces, [mat])
    obj.parent = parent
    return obj


colors = {
    "harbor": (0.62, 0.46, 0.28),
    "valley": (0.52, 0.37, 0.22),
    "dock": (0.53, 0.32, 0.16),
    "mine": (0.49, 0.35, 0.34),
    "ridge": (0.71, 0.51, 0.30),
}
edges = []
road_materials = {}
endpoints = {}
for name, points in DATA["sections"].items():
    edges.extend(zip(points, points[1:]))
    for point in (points[0], points[-1]):
        endpoints.setdefault(tuple(point), []).append(name)
    vertices = []
    for index, point in enumerate(points):
        x, y, half_width, height = point
        a, b = points[max(0, index - 1)], points[min(len(points) - 1, index + 1)]
        normal = Vector((a[1] - b[1], b[0] - a[0])).normalized()
        for offset in (half_width, 0, -half_width):
            vertices.append((x + offset * normal.x, y + offset * normal.y, height))
    road = material(f"Clay and gravel — {name}", colors[name])
    road_materials[name] = road
    faces = []
    for index in range(len(points) - 1):
        left = index * 3
        faces.extend(((left, left + 1, left + 4, left + 3),
                      (left + 1, left + 2, left + 5, left + 4)))
    deck = mesh(f"Road_{name}", vertices, faces, [road])
    tint = deck.data.color_attributes.new(name="Road pigment", type="FLOAT_COLOR", domain="POINT")
    for index, pigment in enumerate(tint.data):
        tone = .92 + .05 * sin(index * 2.1) if index % 3 == 1 else .72 + .09 * cos(index * 3.1)
        pigment.color = (tone, tone, tone, 1)

for index, (point, roads) in enumerate(endpoints.items()):
    x, y, half_width, height = point
    # Round join pads cover the angle between two differently oriented strip endpoints.
    rim = [(x + half_width * cos(step * tau / 24),
            y + half_width * sin(step * tau / 24), height + 0.018) for step in range(24)]
    mesh(f"Road_Junction_{index}", rim, [tuple(range(len(rim)))], [road_materials[roads[0]]])

def relief(x, y):
    height = surface.sample(x, y)
    return surface.water if height is None else height


def shoulder_gap(x, y):
    distance, width, _ = min(distance_to_segment(x, y, edge) for edge in edges)
    return sqrt(distance) - width


build_terrain(surface, mesh, material)
water = material("Tidal river and coastal sea", (0.046, 0.17, 0.22))
water.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = .37
left, bottom, level = surface.x - 400, surface.y - 400, surface.water
right, top = surface.x + surface.width * surface.step + 400, surface.y + surface.depth * surface.step + 400
mesh("Study_Water", [(left, bottom, level), (right, bottom, level), (right, top, level),
                    (left, top, level)], [(0, 1, 2, 3)], [water])

landmark_materials = ROOT / "assets_raw/world/harbor/pilot/landmark-modules/harbor-landmark-modules.blend"
with bpy.data.libraries.load(str(landmark_materials), link=False) as (_, append):
    append.materials = ["Cream-cut limestone", "Honey cedar", "Verdigris-blue shakes"]
stone, timber, patina = append.materials
textured.update({stone.name: (1.1, .8), timber.name: (1.45, .62), patina.name: (1.2, 1.3)})
roof_tile = material("Burnt clay roof", (0.45, 0.22, 0.15))
pine = material("Deep teal foliage", (0.035, 0.18, 0.132))
oak = material("Sunlit grassland foliage", (0.26, 0.43, 0.10))
forest_stone = material("Blue forest ruins", (0.18, 0.31, 0.33))
coal = material("Blue-grey fractured rock", (0.075, 0.105, 0.16))
snow = material("Sunlit snow", (0.78, 0.86, 0.94))
obsidian = material("Sanctuary dark stone", (0.115, 0.075, 0.19))
linen = material("Harbor flax sail", (0.84, 0.73, 0.48))


def luminous(name, color, strength):
    mat = material(name, color)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Emission Color"].default_value = (*color, 1)
    shader.inputs["Emission Strength"].default_value = strength
    return mat


amber = luminous("Deep mine amber braziers", (0.85, 0.27, 0.027), 0.8)
crystal = luminous("Echo quartz", (0.035, 0.43, 0.56), 0.65)
rune = luminous("Sanctuary violet rune light", (0.46, 0.09, 0.78), 1.2)


def spire(parent, name, x, y, z, width, height, mat, sides=6, twist=0):
    rim = [(x + width * cos(index * tau / sides + twist),
            y + width * sin(index * tau / sides + twist), z) for index in range(sides)]
    upper = [(x + (a - x) * 0.63, y + (b - y) * 0.63, z + height * 0.55) for a, b, _ in rim]
    vertices = rim + upper + [(x + width * 0.21, y, z + height)]
    faces = [(index, (index + 1) % sides, (index + 1) % sides + sides, index + sides)
             for index in range(sides)]
    faces.extend((index + sides, (index + 1) % sides + sides, sides * 2) for index in range(sides))
    obj = mesh(name, vertices, faces, [mat])
    obj.parent = parent


def grove(parent, x, y, canopy, count, height, radius):
    for index in range(count):
        angle = index * 2.4
        distance = radius * (0.45 + 0.55 * (index % 8) / 7)
        tx, ty = x + cos(angle) * distance, y + sin(angle) * distance
        gap, width, _ = min(distance_to_segment(tx, ty, edge) for edge in edges)
        if gap ** 0.5 < width + height * 0.35:
            continue
        ground = relief(tx, ty) - 0.45
        size = height * (0.72 + 0.13 * (index % 5))
        box("Tapered grove trunk", (tx, ty, ground + size * 0.31), (size * 0.11, size * 0.11, size * 0.62), timber, parent)
        for tier in range(2):
            spire(parent, "Layered canopy", tx, ty, ground + size * (0.24 + 0.28 * tier),
                  size * (0.29 - 0.06 * tier), size * (0.58 - 0.09 * tier), canopy, 7, angle)


def roof(parent, point, width, depth, height, mat):
    x, y, z = point
    w, d = width / 2, depth / 2
    vertices = [(x - w, y - d, z), (x + w, y - d, z), (x, y - d, z + height),
                (x - w, y + d, z), (x + w, y + d, z), (x, y + d, z + height)]
    obj = mesh("Gabled roof", vertices, [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (2, 1, 4, 5), (0, 3, 4, 1)], [mat])
    obj.parent = parent


def house(parent, x, y, z, scale=1, roof_mat=roof_tile):
    box("Stone house", (x, y, z + 2.2 * scale), (6 * scale, 7 * scale, 4.4 * scale), stone, parent)
    roof(parent, (x, y, z + 4.4 * scale), 7 * scale, 8 * scale, 2.3 * scale, roof_mat)
    box("Door recess", (x, y - 3.52 * scale, z + 1.25 * scale), (1.3 * scale, 0.13 * scale, 2.5 * scale), timber, parent)
    for offset in (-1, 1):
        box("Door-side timber brace", (x + offset * 2.65 * scale, y - 3.53 * scale, z + 2.2 * scale),
            (.28 * scale, .23 * scale, 4.5 * scale), timber, parent)
        box("Shuttered window", (x + offset * 1.52 * scale, y - 3.54 * scale, z + 2.5 * scale),
            (.95 * scale, .15 * scale, 1.13 * scale), timber, parent)
        box("Projecting window sill", (x + offset * 1.52 * scale, y - 3.59 * scale, z + 1.92 * scale),
            (1.18 * scale, .38 * scale, .17 * scale), stone, parent)
    box("Masonry chimney", (x + .95 * scale, y + 2.2 * scale, z + 5.7 * scale),
        (.78 * scale, 1.1 * scale, 2.9 * scale), stone, parent)


def tower(parent, x, y, z, size, height, tile=patina):
    box("Stone tower", (x, y, z + height / 2), (size, size, height), stone, parent)
    box("Capping band", (x, y, z + height - 0.32), (size + 0.55, size + 0.55, 0.64), timber, parent)
    roof(parent, (x, y, z + height), size + 0.8, size + 0.8, size * 0.55, tile)


def sailboat(parent, x, y, z, scale):
    outline = [(0, -6), (2.3, -3.2), (2.7, 3.5), (1.1, 5.5),
               (-1.1, 5.5), (-2.7, 3.5), (-2.3, -3.2)]
    count = len(outline)
    vertices = [(x + a * scale * beam, y + b * scale, z + lift * scale)
                for lift, beam in [(-0.75, 0.57), (0.65, 1)] for a, b in outline]
    faces = [(index, (index + 1) % count, (index + 1) % count + count, index + count)
             for index in range(count)]
    faces.append(tuple(count + index for index in range(count)))
    obj = mesh("Harbor timber hull", vertices, faces, [timber])
    obj.parent = parent
    box("Ferry mast", (x, y, z + 3.5 * scale), (0.3 * scale, 0.3 * scale, 8 * scale), timber, parent)
    roof(parent, (x, y + scale, z + 2 * scale), 6 * scale, 0.13 * scale, 5 * scale, linen)


for landmark in DATA["landmarks"]:
    ident, x, y = landmark["id"], landmark["x"], landmark["z"]
    height = min(distance_to_segment(x, y, edge) for edge in edges)[2]
    group = bpy.data.objects.new(f"Landmark_{ident}", None)
    scene.collection.objects.link(group)
    if ident == "gate":
        for sign in (-1, 1):
            tower(group, x + sign * 2.6, y - 0.6, height, 2.7, 5.4)
            box("Harbor curtain wall", (x + sign * 9.2, y - 0.6, 1.7), (10.8, 1.6, 3.4), stone, group)
        box("Raised gate passage architrave", (x, y - 0.6, 5.6), (3.2, 1.8, 0.55), stone, group)
        for dx, dy, size in [(-18, -11, 1.6), (16, -15, 1.1), (-25, -19, 1.3), (22, -25, 1.8)]:
            house(group, x + dx, y + dy, relief(x + dx, y + dy), size)
    elif ident == "mill":
        house(group, x - 8.8, y + 2.0, height, 1)
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=2.35, depth=0.46,
                                             location=(x - 5.55, y + 1.8, height + 2.2),
                                             rotation=(0, 1.570796, 0))
        wheel = bpy.context.object
        wheel.name = "Mill wheel"
        wheel.data.materials.append(timber)
        wheel.parent = group
        for offset in (-1, 1):
            box("Wheel rim blades", (x - 5.4, y + 1.8 + offset * 1.55, height + 2.2),
                (0.66, 0.17, 3.85), roof_tile, group)
    elif ident in ("ferry", "dock"):
        scale = 1 if ident == "ferry" else 3
        if ident == "ferry":
            house(group, x + 9, y + 4, height, roof_mat=patina)
        else:
            dock_x, dock_y = x + 27, y - 28
            house(group, dock_x, dock_y, relief(dock_x, dock_y), scale, patina)
        for offset in (-1, 1):
            box("Landing pontoon", (x + offset * 10 * scale, y - 3 * scale, height - 0.27),
                (8 * scale, 2.8 * scale, 0.53), timber, group)
            box("Mooring post", (x + offset * 12 * scale, y - 4.2 * scale, height + 0.7),
                (0.45 * scale, 0.45 * scale, 1.65 * scale), stone, group)
        if ident == "ferry":
            sailboat(group, 42, 61, -1.65, scale)
            box("Tidal boardwalk", (32, 67, -0.7), (17.8, 2.4, 0.5), timber, group)
    elif ident == "meadow":
        for dx, dy, size in [(-18, -18, 1.8), (38, -2, 1.8), (-17, 36, 1.45), (15, 28, 1.25)]:
            house(group, x + dx, y + dy, relief(x + dx, y + dy), size, roof_tile)
        tower(group, x + 38, y + 30, relief(x + 38, y + 30), 6.5, 14)
        grove(group, x, y, oak, 30, 10, 113)
    elif ident == "mine":
        for dx, dy, width, size in [(-48, 60, 16, 31), (-65, 91, 23, 45), (50, 30, 19, 34), (59, 61, 17, 42)]:
            spire(group, "Mine fault wall", x + dx, y + dy, relief(x + dx, y + dy) - 2, width, size, coal, 5, dx)
        portal_x, portal_y = x + 20, y + 12
        floor = relief(portal_x, portal_y) - 1
        for offset in (-1, 1):
            box("Portal columns", (portal_x + offset * 7.5, portal_y, floor + 7), (4, 7, 14), coal, group)
            spire(group, "Mine brazier fire", portal_x + offset * 10, portal_y - 6, floor + 2, 1, 3.2, amber)
            for index in range(3):
                spire(group, "Cyan echo quartz", portal_x + offset * (15 + index * 2),
                      portal_y + 4 + index, floor, 1.5, 4.5 + index, crystal, 5, index)
        box("Portal lintel", (portal_x, portal_y, floor + 14), (19, 7, 2.5), timber, group)
        box("Mine cut", (portal_x, portal_y + 3.4, floor + 7), (12, 0.4, 13.5), coal, group)
    elif ident in ("town", "summit"):
        spread = 25 if ident == "town" else 18
        for side in (-1, 1):
            if ident == "town":
                tower_x, tower_y = (x - spread, y + 14) if side < 0 else (x + 10, y + 38)
                tower(group, tower_x, tower_y, height if side < 0 else relief(tower_x, tower_y), 9, 21)
            else:
                tower_x = x + side * (spread + 7)
                floor = relief(tower_x, y + 25) - 1
                box("Sanctuary rune tower", (tower_x, y + 25, floor + 17), (10, 12, 34), obsidian, group)
                spire(group, "Violet roof pinnacle", tower_x, y + 25, floor + 34, 7.5, 12, obsidian, 5, 0.3)
                spire(group, "Awakened rune crystal", tower_x, y + 18.6, floor + 15, 1.7, 6.6, rune)
            wall_x, wall_y = (x + 25, y + 43) if ident == "town" and side > 0 else (x + side * (spread + 17), y + 14)
            box("Upper enclosure", (wall_x, wall_y, height + 3.25),
                (27, 4, 6.5), stone, group)
        if ident == "town":
            house(group, x - 20, y - 9, height, 1.8)
            house(group, x + 25, y - 32, relief(x + 25, y - 32), 1.8)
        else:
            box("Corruption altar", (x, y + 24, relief(x, y + 24) + 2), (18, 7, 4.5), obsidian, group)
            spire(group, "Runic seal", x, y + 23, relief(x, y + 24) + 4.4, 4.3, 11, rune)
    elif ident == "watch":
        tower(group, x - 24, y + 18, relief(x - 24, y + 18), 9, 27)
        for dx, dy, width, size in [(-95, 86, 32, 64), (85, 80, 45, 75), (138, -55, 31, 57), (-102, -54, 31, 54)]:
            z = relief(x + dx, y + dy) - 3
            spire(group, "Basalt peak foot", x + dx, y + dy, z, width, size, coal, 6, 0.5)
            spire(group, "Broken snow ridge", x + dx + width * 0.13, y + dy, z + size * 0.52,
                  width * 0.65, size * 0.51, snow, 6, 0.51)
    elif ident == "lumber":
        grove(group, x, y, pine, 38, 22, 108)
        grove(group, x - 25, y - 102, pine, 30, 19, 110)
        ruin_x, ruin_y = x + 24, y + 30
        z = relief(ruin_x, ruin_y) - 1
        box("Mossed watch ruin", (ruin_x, ruin_y, z + 15), (10, 10, 30), forest_stone, group)
        for lift in (7, 16, 24):
            box("Layered ruin moulding", (ruin_x, ruin_y, z + lift), (11.1, 11.1, 1.1), stone, group)
            box("Forest rune slit", (ruin_x, ruin_y - 5.57, z + lift + 2.7), (1.6, 0.3, 3.5), rune, group)
    elif ident == "fork":
        box("Signpost", (x + 12, y, height + 3.4), (0.75, 0.75, 6.8), timber, group)
        box("Waymark board", (x + 12, y, height + 5.6), (9.7, 0.66, 1.45), patina, group)

dress_discoveries(surface, discoveries, ROOT, mesh, box, roof, spire, material, shoulder_gap, timber, stone)
use_trails(surface, discoveries, edges, mesh, material)
footprints = vegetation(surface, DATA, discoveries, edges, shoulder_gap, mesh, material)
footprints.extend(regional_landscapes(surface, discoveries, shoulder_gap, mesh, material))
farm_rows(surface, discoveries, shoulder_gap, mesh, material)

# A separate native Blender mesh marks the walker's location in the distant map camera.
gold = material("Brass survey marker", (0.98, 0.58, 0.15))
mesh("Study_Walker_Marker", [(0, 0, 4), (-9, -9, 19), (9, -9, 19), (9, 9, 19), (-9, 9, 19)],
     [(0, 2, 1), (0, 3, 2), (0, 4, 3), (0, 1, 4), (1, 2, 3, 4)], [gold])

master = ROOT / DATA["source"]["blend"]
runtime = ROOT / "public" / DATA["source"]["glb"].lstrip("/")
assert bpy.ops.wm.save_as_mainfile(filepath=str(master), compress=True) == {"FINISHED"}
assert bpy.ops.export_scene.gltf(filepath=str(runtime), export_format="GLB", export_yup=True,
                                export_vertex_color="ACTIVE", export_cameras=False,
                                export_lights=False) == {"FINISHED"}
blockers = ROOT / "src/data/world/continent-decor-obstacles.json"
blockers.write_text("[\n" + ",\n".join(f"  {json.dumps(bound)}" for bound in footprints) + "\n]\n",
                    encoding="utf-8")
for name, sections in DATA["itineraries"].items():
    length = sum(hypot(b[0] - a[0], b[1] - a[1])
                 for key in sections for a, b in zip(DATA["sections"][key], DATA["sections"][key][1:]))
    print(f"{name}: {length:.2f} horizontal m, {length / 3.65:.2f} seconds")
