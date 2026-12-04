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

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
bpy.context.preferences.filepaths.save_version = 0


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
    mesh(f"Road_{name}", vertices, faces, [road])

for index, (point, roads) in enumerate(endpoints.items()):
    x, y, half_width, height = point
    # Round join pads cover the angle between two differently oriented strip endpoints.
    rim = [(x + half_width * cos(step * tau / 24),
            y + half_width * sin(step * tau / 24), height + 0.018) for step in range(24)]
    mesh(f"Road_Junction_{index}", rim, [tuple(range(len(rim)))], [road_materials[roads[0]]])

# Road elevations come from the corridor sections. Hills fade into the verge near each road.
def relief(x, y):
    distance, width, height = min(distance_to_segment(x, y, edge) for edge in edges)
    base = min(1, max(0, (y - 38 + 28 * sin(x / 78)) / 110)) * 13 - 9
    base += max(0, (y - 310) / 1200) * (63 + 39 * sin(x / 100 + y / 128))
    base += 15 * sin(x / 145 + y / 91) * sin(y / 210) + 5 * cos(x / 41 - y / 44)
    if y > 55:
        river_center = -360 + 54 * sin(y / 130)
        river_fade = max(0, 1 - abs(x - river_center) / 55)
        base = base * (1 - river_fade) - 11 * river_fade
    # The terrain samples are 12 m apart, so keep coarse faces below nearby road strips.
    blend = max(0, min(1, (distance ** 0.5 - width - 14) / 42))
    return (height - 0.23) * (1 - blend) + base * blend


bounds = DATA["bounds"]
xs = list(range(bounds["minX"], bounds["maxX"] + 1, 12))
ys = sorted(set(range(bounds["minZ"], bounds["maxZ"] + 1, 12)) | set(range(-24, 109, 2)))
vertices = [(x, y, relief(x, y)) for y in ys for x in xs]
faces = []
for row in range(len(ys) - 1):
    for col in range(len(xs) - 1):
        here = row * len(xs) + col
        faces.append((here, here + 1, here + len(xs) + 1, here + len(xs)))
earth = [
    material("River silt", (0.18, 0.25, 0.19)),
    material("Coastal grass", (0.29, 0.37, 0.20)),
    material("Meadow", (0.24, 0.35, 0.20)),
    material("Wooded hillside", (0.16, 0.27, 0.17)),
    material("Exposed ridge", (0.34, 0.34, 0.30)),
]
terrain = mesh("Study_Terrain", vertices, faces, earth)
for polygon in terrain.data.polygons:
    x, y, z = polygon.center
    climate = sin(x / 92) * cos(y / 128)
    polygon.use_smooth = True
    polygon.material_index = 4 if z > 83 else 0 if z < 2 else 1 if y < 255 or climate > 0.4 else 2 if climate > -0.28 else 3

water = material("Tidal river", (0.11, 0.30, 0.35))
mesh("Study_Water", [(-770, -250, -2), (850, -250, -2), (850, 1850, -2), (-770, 1850, -2)],
     [(0, 1, 2, 3)], [water])

stone = material("Weathered sandstone", (0.62, 0.58, 0.46))
timber = material("Cedar", (0.32, 0.20, 0.13))
roof_tile = material("Burnt clay roof", (0.45, 0.22, 0.15))
patina = material("Oxidized copper", (0.19, 0.38, 0.36))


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


def tower(parent, x, y, z, size, height, tile=patina):
    box("Stone tower", (x, y, z + height / 2), (size, size, height), stone, parent)
    box("Capping band", (x, y, z + height - 0.32), (size + 0.55, size + 0.55, 0.64), timber, parent)
    roof(parent, (x, y, z + height), size + 0.8, size + 0.8, size * 0.55, tile)


for landmark in DATA["landmarks"]:
    ident, x, y = landmark["id"], landmark["x"], landmark["z"]
    height = min(distance_to_segment(x, y, edge) for edge in edges)[2]
    group = bpy.data.objects.new(f"Landmark_{ident}", None)
    scene.collection.objects.link(group)
    if ident == "gate":
        for sign in (-1, 1):
            tower(group, x + sign * 2.6, y - 0.6, height, 2.7, 5.4)
            box("Harbor curtain wall", (x + sign * 9.2, y - 0.6, 1.7), (10.8, 1.6, 3.4), stone, group)
        box("Gate passage architrave", (x, y - 0.6, 3.8), (3.2, 1.8, 0.8), stone, group)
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
        house(group, x + 9 * scale, y + 4 * scale, height, scale, patina)
        for offset in (-1, 1):
            box("Landing pontoon", (x + offset * 10 * scale, y - 3 * scale, height - 0.27),
                (8 * scale, 2.8 * scale, 0.53), timber, group)
            box("Mooring post", (x + offset * 12 * scale, y - 4.2 * scale, height + 0.7),
                (0.45 * scale, 0.45 * scale, 1.65 * scale), stone, group)
    elif ident == "mine":
        for offset in (-1, 1):
            box("Portal columns", (x + offset * 5.5, y + 13, height + 5), (3.2, 5.5, 10), stone, group)
        box("Portal lintel", (x, y + 13, height + 10.1), (14.5, 5.5, 2.2), timber, group)
        box("Mine cut", (x, y + 15.2, height + 4.8), (8.0, 0.3, 9.8), timber, group)
    elif ident in ("town", "summit"):
        spread = 25 if ident == "town" else 18
        for side in (-1, 1):
            tower(group, x + side * spread, y + 14, height, 9, 21 if ident == "town" else 32)
            box("Upper enclosure", (x + side * (spread + 17), y + 14, height + 3.25),
                (27, 4, 6.5), stone, group)
        if ident == "town":
            for dx in (-20, 20):
                house(group, x + dx, y - 9, height, 1.8)
        else:
            house(group, x, y + 28, height, 2.1, patina)
    elif ident == "watch":
        tower(group, x - 17, y + 4, height, 8, 25)
    elif ident == "lumber":
        for dx in (-18, 18):
            house(group, x + dx, y + 7, height, 1.25)
    elif ident == "fork":
        box("Signpost", (x, y, height + 3.4), (0.75, 0.75, 6.8), timber, group)
        box("Waymark board", (x, y, height + 5.6), (9.7, 0.66, 1.45), patina, group)

# A separate native Blender mesh marks the walker's location in the distant map camera.
gold = material("Brass survey marker", (0.98, 0.58, 0.15))
mesh("Study_Walker_Marker", [(0, 0, 4), (-9, -9, 19), (9, -9, 19), (9, 9, 19), (-9, 9, 19)],
     [(0, 2, 1), (0, 3, 2), (0, 4, 3), (0, 1, 4), (1, 2, 3, 4)], [gold])

master = ROOT / DATA["source"]["blend"]
runtime = ROOT / "public" / DATA["source"]["glb"].lstrip("/")
bpy.ops.wm.save_as_mainfile(filepath=str(master), compress=True)
bpy.ops.export_scene.gltf(filepath=str(runtime), export_format="GLB", export_yup=True,
                          export_cameras=False, export_lights=False)
for name, sections in DATA["itineraries"].items():
    length = sum(hypot(b[0] - a[0], b[1] - a[1])
                 for key in sections for a, b in zip(DATA["sections"][key], DATA["sections"][key][1:]))
    print(f"{name}: {length:.2f} horizontal m, {length / 3.65:.2f} seconds")
