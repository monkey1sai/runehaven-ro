"""Build editable shoreline prop candidates from the harbor Blender library."""

from collections import defaultdict
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, batch, box, limb, material, mesh, projected_uv, stage_material

OUTPUT = SOURCE / "pilot" / "shore-rescue"
OUTPUT.mkdir(parents=True, exist_ok=True)
rng = Random(5201)


def empty(name, location=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.empty_display_size = 0.2
    return obj


def group(name, objects, parent, tile=(0.78, 0.78)):
    bpy.context.view_layer.update()
    batch(name, objects)
    obj = objects[0]
    projected_uv(obj, tile)
    obj.parent = parent
    return obj


def tube(name, points, radius, mat):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 1
    data.bevel_depth = radius
    data.bevel_resolution = 1
    data.use_fill_caps = True
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, coordinate in zip(spline.points, points):
        point.co = (*coordinate, 1)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return obj


def append_library():
    with bpy.data.libraries.load(str(SOURCE / "route-land.blend")) as (available, destination):
        assert "Shore_RiverStones" in available.objects
        destination.objects = ["Shore_RiverStones"]
        destination.materials = ["Weathered bridge rail", "Tarnished bridge hardware", "Coastal ash bark"]
    stone_source = destination.objects[0]
    rail, hardware, bark = destination.materials
    with bpy.data.libraries.load(str(SOURCE / "route-landmarks.blend")) as (available, destination):
        destination.materials = ["Honey cedar", "Harbor roan ashlar", "Gilded flax cord", "Ferry oxide paint"]
    return stone_source, (rail, hardware, bark, *destination.materials)


bpy.ops.wm.read_factory_settings(use_empty=True)
stone_source, (rail, iron, bark, cedar, stone, fibres, oxide) = append_library()
endgrain = material("Weathered driftwood end grain", (0.39, 0.25, 0.13), 0.87)
wet_wood = material("Waterlogged wood", (0.095, 0.070, 0.043), 0.91)
moss = material("River stone olive patina", (0.16, 0.22, 0.079), 0.96)
ochre = material("Millstone ochre rune inlay", (0.72, 0.39, 0.12), 0.82)
hemp_shadow = material("Golden flax strand", (0.57, 0.34, 0.124), 0.91)
driftwood = material("Salt-bleached timber", (0.54, 0.40, 0.24), 0.92)
bark_maps = [node.image for node in bark.node_tree.nodes if node.type == "TEX_IMAGE"]
assert len(bark_maps) == 2
stage_material(driftwood, (*bark_maps, 0.13))


def use_scene(name):
    scene = bpy.context.scene if bpy.context.scene.name == "Scene" else bpy.data.scenes.new(name)
    scene.name = name
    bpy.context.window.scene = scene
    scene.unit_settings.system = "METRIC"
    scene.render.fps = 30
    return scene


def bollard(x, height):
    parts = [
        limb("Tapered weathered mooring timber", cedar, (x, 0, 0), (x, 0, height), 0.146, 0.132, 12),
        limb("Mooring shank", rail, (x, 0, 0), (x, 0, 0.29), 0.178, 0.152, 8),
        limb("Cut timber top", endgrain, (x, 0, height - 0.011), (x, 0, height + 0.011), 0.135, 0.122, 12),
        limb("Wooden belaying tip", cedar, (x, 0, 0.96), (x + 0.36, 0, 0.98), 0.053, 0.039, 9),
    ]
    for step, center in enumerate((-1.95, 0.24, 2.27)):
        vertices = []
        for index, top in enumerate((0.019, 0.082, 0.148, 0.197, 0.125, 0.141, 0.039)):
            angle = center + 0.19 * (index - 3)
            bottom = 0.024 if index in (0, 6) else 0.009 + (index % 3) * 0.008
            for z in sorted((bottom, top * (1 - 0.18 * step))):
                # A shallow band wrapping the damp timber reads as lichen without adding a second silhouette.
                radius = 0.179 - 0.088 * z
                vertices.append((x + radius * cos(angle), radius * sin(angle), z))
        parts.append(mesh("Broken moss edge", vertices,
                          [(i, i + 2, i + 3, i + 1) for i in range(0, 12, 2)], [moss]))
    return parts


def build_mooring(taut):
    name = "shore-mooring-taut" if taut else "shore-mooring-slack"
    use_scene(name)
    root = empty("Shore_Mooring_Taut" if taut else "Shore_Mooring")
    group("Mooring_Posts", bollard(-0.94, 1.32) + bollard(0.94, 1.26), root, (1.35, 1.02))
    root["RopePose"] = "Taut" if taut else "Slack"
    anchor_z = 1.03
    for side in (-1, 1):
        endpoint_x = side * 0.94
        anchor_name = "Rope_Anchor_Left" if side < 0 else "Rope_Anchor_Right"
        socket = empty(anchor_name + "_Taut" if taut else anchor_name)
        socket.parent = root
        socket.location = (endpoint_x, -0.145, anchor_z)
        turns = [(endpoint_x + 0.155 * cos(t * tau / 15), 0.155 * sin(t * tau / 15),
                  anchor_z + 0.005 * t - 0.11) for t in range(28)]
        tube(f"Coiled flax {side}", turns, 0.024, fibres).parent = root
    sag = 0.075 if taut else 0.48
    main = [(-0.94 + 1.88 * t / 28, -0.153 - 0.05 * sin(pi * t / 28),
             anchor_z - sag * (4 * t / 28 * (1 - t / 28))) for t in range(29)]
    tube("Span_Flax_Rope", main, 0.029, fibres).parent = root
    for side in (-1, 1):
        knot_x = side * 0.94
        end = [(knot_x + side * (0.098 + 0.055 * sin(pi * t / 7)), -0.18 - 0.029 * t / 7,
                anchor_z - 0.019 - 0.32 * t / 7) for t in range(8)]
        tube(f"Knotted tag end {side}", end, 0.019, fibres).parent = root
    return name


def build_ladder():
    name = "shore-bank-ladder"
    scene = use_scene(name)
    root = empty("Shore_BankLadder")
    group("Bank_Hinge_Anchors", [
        box("Scuffed limestone set block", stone, (x, -0.12, 0.095), (0.42, 0.46, 0.19), 0.03)
        for x in (-0.47, 0.47)
    ] + [limb("Solid wrought hinge pin", iron, (-0.64, 0, 0.18), (0.64, 0, 0.18), 0.061, 0.061, 12)], root)
    hinge = empty("Ladder_Hinge", (0, 0, 0.18))
    hinge.parent = root
    hinge["Motion"] = "Local X, 67 degrees stowed to 0 degrees lowered"
    parts = [
        box("Bevelled oak ladder stringer", rail, (x, 1.02, 0.015), (0.112, 2.13, 0.152), 0.018)
        for x in (-0.43, 0.43)
    ]
    for step, y in enumerate((0.32, 0.80, 1.28, 1.76)):
        board = box("Weathered ladder tread", cedar, (0, y, 0.061), (0.80, 0.211, 0.074), 0.015)
        parts.append(board)
        parts.append(box("Dark worn nosing", rail, (0, y + 0.09, 0.095), (0.74, 0.025, 0.006), 0.002))
        contact = empty(f"Tread_{step + 1:02d}", (0, y, 0.098))
        contact.parent = hinge
        for side in ("L", "R"):
            grip_x = -0.25 if side == "L" else 0.25
            empty(f"Ladder_Grip_{side}_{step + 1:02d}", (grip_x, y, 0.098)).parent = hinge
        for x in (-0.355, 0.355):
            parts.append(limb("Step tack", iron, (x, y, 0.09), (x, y, 0.104), 0.018, 0.016, 7))
    for x in (-0.435, 0.435):
        parts.append(box("Iron head strap", iron, (x, 0.034, 0.052), (0.14, 0.24, 0.1), 0.013))
        parts.append(box("Weathered red end mark", oxide, (x, 1.96, 0.051), (0.113, 0.066, 0.076), 0.008))
    group("Bank_Ladder_Leaf", parts, hinge)
    for frame, degrees in ((1, 67), (26, 0)):
        hinge.rotation_euler.x = degrees * pi / 180
        hinge.keyframe_insert("rotation_euler", index=0, frame=frame)
    hinge.animation_data.action.name = "Lower_Bank_Ladder"
    scene.frame_start, scene.frame_end = 1, 26
    upper_step = bpy.data.objects["Tread_04"]
    scene.frame_set(1)
    assert upper_step.matrix_world.translation.z > 1.8
    scene.frame_set(26)
    assert abs(upper_step.matrix_world.translation.z - 0.278) < 1e-5
    assert len([child for child in hinge.children if child.name.startswith(("Tread_", "Ladder_Grip_"))]) == 12
    return name


def boulder_from_harbor(root, position, scale):
    data = stone_source.data
    adjacent = defaultdict(list)
    for edge in data.edges:
        a, b = edge.vertices
        adjacent[a].append(b)
        adjacent[b].append(a)
    available = set(range(len(data.vertices)))
    islands = []
    while available:
        start = min(available)
        island, todo = [], [start]
        available.remove(start)
        while todo:
            vertex = todo.pop()
            island.append(vertex)
            for neighbour in adjacent[vertex]:
                if neighbour in available:
                    todo.append(neighbour)
                    available.remove(neighbour)
        islands.append(island)
    island = max(islands, key=lambda ids: (len(ids), -min(ids)))
    vertices = [data.vertices[i].co.copy() for i in island]
    lo = Vector(tuple(min(v[k] for v in vertices) for k in range(3)))
    hi = Vector(tuple(max(v[k] for v in vertices) for k in range(3)))
    center = (lo + hi) / 2
    center.z = lo.z
    vertex_lookup = {old: new for new, old in enumerate(island)}
    faces = [[vertex_lookup[i] for i in face.vertices] for face in data.polygons
             if all(i in vertex_lookup for i in face.vertices)]
    points = [tuple(position[k] + (v[k] - center[k]) * scale[k] / (hi[k] - lo[k]) for k in range(3))
              for v in vertices]
    assert faces and len(islands) > 1
    boulder = mesh("River_boulder_from_harbor", points, faces, [data.materials[0]])
    projected_uv(boulder, (0.7, 0.78))
    boulder.parent = root


def build_millstone():
    name = "shore-millstone-bank"
    use_scene(name)
    root = empty("Shore_MillstoneBank")
    rims = ((0.69, 0.13), (0.73, 0.19), (0.716, 0.39), (0.66, 0.46), (0.17, 0.465),
            (0.14, 0.37), (0.14, 0.18), (0.17, 0.13))
    sectors = 22
    center_x = -0.66
    scales = [rng.uniform(0.94, 1.047) for _ in range(sectors)]
    verts = [(center_x + radius * scales[i] * cos(i * tau / sectors), radius * scales[i] * sin(i * tau / sectors),
              z + (0.009 * sin(i * 2.2) if ring not in (0, 7) else 0))
             for ring, (radius, z) in enumerate(rims) for i in range(sectors)]
    faces = [(a * sectors + i, a * sectors + (i + 1) % sectors, b * sectors + (i + 1) % sectors, b * sectors + i)
             for a in range(len(rims)) for b in ((a + 1) % len(rims),) for i in range(sectors)]
    disk = mesh("Hand_hewn_perforated_millstone", verts, faces, [stone, moss])
    for index in (18, 19, 20, 42, 43, 44, 64, 65, 66, 67):
        disk.data.polygons[index].material_index = 1
    disk.parent = root
    projected_uv(disk, (0.72, 0.72))
    foot = limb("Drystone support plinth", stone, (center_x, 0, 0), (center_x, 0, 0.156), 0.78, 0.719, 17)
    projected_uv(foot, (0.76, 0.76))
    foot.parent = root
    gold_verts, gold_faces = [], []
    for start, end in ((0, 2.35), (2.57, 4.22), (4.42, tau)):
        for step in range(18):
            a, b = [start + (end - start) * t / 18 for t in (step, step + 1)]
            gold_faces.append(tuple(range(len(gold_verts), len(gold_verts) + 4)))
            gold_verts.extend((center_x + r * cos(theta), r * sin(theta), 0.475)
                              for r, theta in ((.393, a), (.431, a), (.431, b), (.393, b)))
    for theta in (0, pi / 2, pi, 3 * pi / 2):
        for r1, r2 in ((.413, .515),):
            gold_faces.append(tuple(range(len(gold_verts), len(gold_verts) + 4)))
            gold_verts.extend((center_x + r * cos(a), r * sin(a), 0.476)
                              for r, a in ((r1, theta-0.046), (r2, theta-0.046), (r2, theta+0.046), (r1, theta+0.046)))
    mesh("Set_Ochre_Marker", gold_verts, gold_faces, [ochre]).parent = root
    boulder_from_harbor(root, (0.65, 0.26, 0), (1.36, 1.31, 1.08))
    return name


def build_log():
    name = "shore-driftwood"
    use_scene(name)
    root = empty("Shore_Driftwood")
    segments = 13
    rings = ((-1.06, 0, 0.228, .19), (-0.99, 0.027, 0.233, .233), (-0.52, -0.028, 0.214, .22),
             (0.16, 0.017, 0.223, .21), (0.68, 0.07, 0.198, .19), (1.04, 0.095, 0.192, .16))
    radial = [rng.uniform(.88, 1.13) for _ in range(segments)]
    verts = [(x + (0.155 if ring in (0, 5) else 0.035) * sin(i * 2.7),
              y + radius * radial[i] * cos(i * tau / segments),
              z + radius * radial[i] * sin(i * tau / segments))
             for ring, (x, y, z, radius) in enumerate(rings) for i in range(segments)]
    lowest = min(point[2] for point in verts)
    verts = [(x, y, z - lowest) for x, y, z in verts]
    faces = [(a * segments + i, a * segments + (i + 1) % segments,
              (a + 1) * segments + (i + 1) % segments, (a + 1) * segments + i)
             for a in range(len(rings) - 1) for i in range(segments)]
    faces += [tuple(reversed(range(segments))), tuple(range((len(rings) - 1) * segments, len(rings) * segments))]
    drift = mesh("Driftwood_Trunk_and_Waterline", verts, faces, [driftwood, wet_wood, endgrain])
    drift.data.polygons[-1].use_smooth = False
    drift.data.polygons[-2].use_smooth = False
    for face in drift.data.polygons:
        if len(face.vertices) > 4:
            face.material_index = 2
        elif face.center.z < 0.13:
            face.material_index = 1
    drift.parent = root
    projected_uv(drift, (1.4, 1.4))
    uv = drift.data.uv_layers.active
    for face in drift.data.polygons:
        if len(face.vertices) != 4:
            continue
        face.use_smooth = True
        columns = [drift.data.loops[loop].vertex_index % segments for loop in face.loop_indices]
        crosses_seam = 0 in columns and segments - 1 in columns
        for loop, column in zip(face.loop_indices, columns):
            vertex_id = drift.data.loops[loop].vertex_index
            across = segments if crosses_seam and column == 0 else column
            uv.data[loop].uv = (across / segments, verts[vertex_id][0] / 1.65)
    branches = [
        limb("Weather-broken root fork", driftwood, (0.68, 0.12, 0.2), (1.36, 0.39, 0.13), .12, .042),
        limb("Sapling branch stub", driftwood, (-0.39, -0.024, .35), (-0.61, -0.22, .47), .087, .039),
    ]
    group("Driftwood_Root_and_Branch", branches, root, (1.4, 1.4))
    return name


def build_rope():
    name = "shore-rescue-rope"
    use_scene(name)
    root = empty("Shore_RescueRope")
    samples = 92
    for strand, strand_material in enumerate((fibres, hemp_shadow, fibres)):
        points = []
        for sample in range(samples):
            t = sample / (samples - 1)
            angle = t * tau * 3.1
            radius = 0.16 + 0.27 * t + 0.9 * max(0, t - 0.84) ** 1.25
            twist = tau * (15 * t + strand / 3)
            fiber_radius = radius + 0.021 * cos(twist)
            height = 0.044 + 0.021 * sin(twist) + 0.034 * sin(pi * t)
            points.append((fiber_radius * cos(angle), fiber_radius * sin(angle), height))
        strand_mesh = tube(f"Twisted flax strand {strand + 1}", points, 0.024, strand_material)
        strand_mesh.parent = root
        projected_uv(strand_mesh, (0.19, 0.19))
    return name


def build_cleat():
    name = "shore-wood-cleat"
    use_scene(name)
    root = empty("Shore_WoodCleat")
    group("Hand_Dressed_Cleat", [
        box("Hand-dressed cedar base", cedar, (0, 0, 0.073), (0.90, 0.31, 0.146), 0.037),
        box("Left cleat mortise riser", cedar, (-0.228, 0, 0.205), (0.155, 0.129, 0.171), 0.024),
        box("Right cleat mortise riser", cedar, (0.228, 0, 0.205), (0.155, 0.129, 0.171), 0.024),
        box("Chamfered cleat horn", cedar, (0, 0, 0.327), (0.99, 0.165, 0.139), 0.049),
        box("Set iron shoe left", iron, (-0.34, -0.078, 0.144), (0.086, 0.081, 0.024), 0.014),
        box("Set iron shoe right", iron, (0.34, -0.078, 0.144), (0.086, 0.081, 0.024), 0.014),
    ], root)
    return name


names = [build_mooring(False), build_mooring(True), build_ladder(), build_millstone(),
         build_log(), build_rope(), build_cleat()]
for name in names:
    bpy.context.window.scene = bpy.data.scenes[name]
    assert len(bpy.context.scene.collection.all_objects) >= 2
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (name + ".glb")), export_format="GLB",
                              use_selection=True, use_active_scene=True, export_yup=True,
                              export_animations=name == "shore-bank-ladder")
bpy.context.window.scene = bpy.data.scenes[names[0]]
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
assert bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "shore-rescue-modules.blend"), compress=True) == {"FINISHED"}
