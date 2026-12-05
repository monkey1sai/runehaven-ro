"""Prepare a candidate Tripo hero in Blender without writing published assets."""

import argparse
import json
from math import cos, isfinite, radians, sin, tau
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import batch
from build_harbor_barbarian import activate, animate, joint_layout, make_rig
from build_harbor_heroes import animation_clips, joint, materials, offhand, run_pose, weapon


HEIGHT = {"paladin": 1.82, "assassin": 1.73, "necromancer": 1.88, "druid": 1.78}
ASSASSIN_FLOOR_CUT_M = .015
DRUID_WRIST = Vector((-.486, .014, 1.025))
DRUID_PALM = Vector((-.40, 0, -.9165)).normalized()
DRUID_INWARD = Vector((-DRUID_PALM.z, 0, DRUID_PALM.x))
DRUID_DEPTH = Vector((0, -1, 0))
DRUID_WRIST_END = .071
DRUID_WRIST_ANGLE = radians(63)
DRUID_FINGER_START = .124
DRUID_FINGER_RADIUS = .050
DRUID_PAINT_MASK = "Druid_Grip_Mask"


def import_body(path, height, heading):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=True)
    objects = list(bpy.context.scene.objects)
    meshes = [obj for obj in objects if obj.type == "MESH"]
    if not meshes or any(obj.type == "ARMATURE" for obj in objects):
        raise ValueError("Expected an unrigged Tripo mesh")
    for obj in meshes:
        transform = Matrix.Rotation(radians(heading), 4, "Z") @ obj.matrix_world
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data = obj.data.copy()
        obj.data.transform(transform)
    for obj in objects:
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
    body = meshes[0]
    if len(meshes) > 1:
        batch("Tripo_Body", meshes)
    body.name = "Tripo_Body"
    low = min(v.co.z for v in body.data.vertices)
    high = max(v.co.z for v in body.data.vertices)
    if high <= low:
        raise ValueError("Tripo mesh has no vertical extent")
    x_midpoint = (min(v.co.x for v in body.data.vertices) + max(v.co.x for v in body.data.vertices)) / 2
    hips = [v.co.y for v in body.data.vertices if low + .44 * (high - low) < v.co.z < low + .52 * (high - low)
            and abs(v.co.x - x_midpoint) < (high - low) * .10]
    floor = Vector((x_midpoint, (min(hips) + max(hips)) / 2 if hips else 0, low))
    for v in body.data.vertices:
        v.co = (v.co - floor) * (height / (high - low))
    return body


def trim_assassin_scan_floor(body):
    mesh = bmesh.new()
    try:
        mesh.from_mesh(body.data)
        # The reconstructed floor intersects the original soles. Replace its lowest 15 mm.
        cut = ASSASSIN_FLOOR_CUT_M
        geometry = list(mesh.verts) + list(mesh.edges) + list(mesh.faces)
        bmesh.ops.bisect_plane(mesh, geom=geometry, dist=.00001, plane_co=(0, 0, cut),
                              plane_no=(0, 0, 1), clear_inner=True)
        sole = [edge for edge in mesh.edges if edge.is_boundary and
                all(abs(v.co.z - cut) < .0001 for v in edge.verts)]
        filled = bmesh.ops.holes_fill(mesh, edges=sole)["faces"]
        bmesh.ops.recalc_face_normals(mesh, faces=filled)
        for vertex in mesh.verts:
            vertex.co.z -= cut
        mesh.to_mesh(body.data)
    finally:
        mesh.free()


def curl_weapon_hands(body, kind, layout):
    for side in ("RL" if kind in ("assassin", "paladin") else "R"):
        wrist, tip = (Vector(point) for point in layout[f"Grip_{side}"][:2])
        direction = (tip - wrist).normalized()
        inward = Vector((1 if side == "R" else -1, 0, 0))
        axis = direction.cross(inward).normalized()
        length = (tip - wrist).length
        pivot = wrist + direction * (length * .46)
        for vertex in body.data.vertices:
            offset = vertex.co - wrist
            along = offset.dot(direction)
            radial = (offset - direction * along).length
            if along > length * .46 and radial < .064 and offset.length < .24:
                amount = min(1, (along / length - .46) / .46) * min(1, (.064 - radial) / .025)
                vertex.co = pivot + Matrix.Rotation(radians(42 * amount), 3, axis) @ (vertex.co - pivot)


def druid_wrist_frame(along):
    """Returns a smooth centreline and local frame from forearm to palm."""
    span = DRUID_WRIST_END
    radius = span / DRUID_WRIST_ANGLE
    theta = DRUID_WRIST_ANGLE * min(1, max(0, along / span))
    turn = Matrix.Rotation(theta, 3, DRUID_PALM.cross(DRUID_DEPTH))
    center = (DRUID_PALM * (radius * sin(theta)) + DRUID_DEPTH * (radius * (1 - cos(theta)))
              + turn @ DRUID_PALM * (min(0, along) + max(0, along - span)))
    return DRUID_WRIST + center, turn


def druid_grip_calibration(body):
    # Flood from the Tripo fingers. The inside of the sleeve, belt and coat are excluded.
    region = {v.index for v in body.data.vertices if v.co.x < -.433 and v.co.z < 1.055}
    neighbor = {index: [] for index in region}
    for a, b in (edge.vertices for edge in body.data.edges):
        if a in region and b in region:
            neighbor[a].append(b)
            neighbor[b].append(a)
    seed = min(region, key=lambda i: body.data.vertices[i].co.x)
    pending = [seed]
    hand = {seed}
    for index in pending:
        for adjacent in neighbor[index]:
            if adjacent not in hand:
                hand.add(adjacent)
                pending.append(adjacent)
    if len(hand) < 150:
        raise ValueError("Right hand not found on the calibrated Tripo druid")
    grip_mask = body.vertex_groups.new(name=DRUID_PAINT_MASK)
    for index in hand:
        vertex = body.data.vertices[index]
        offset = vertex.co - DRUID_WRIST
        along = offset.dot(DRUID_PALM)
        depth = offset.dot(DRUID_DEPTH)
        thickness = offset.dot(DRUID_INWARD)
        if along <= 0:
            continue
        # Arc-length-preserving bend, with a frame shared by all four fingers.
        # The original palm and thumb texture, polygon order and finger gaps survive.
        finger = max(0, along - DRUID_FINGER_START)
        curl = finger / DRUID_FINGER_RADIUS
        radial = DRUID_FINGER_RADIUS - thickness
        bend = (radial * sin(curl) - finger) * DRUID_PALM
        bend += radial * (1 - cos(curl)) * DRUID_INWARD
        center, turn = druid_wrist_frame(along)
        vertex.co = center + turn @ (DRUID_DEPTH * depth + DRUID_INWARD * thickness + bend)
        blend = min(1, along / DRUID_WRIST_END)
        grip_mask.add([index], blend * blend * (3 - 2 * blend), "REPLACE")


def druid_staff_matrix():
    palm, turn = druid_wrist_frame(DRUID_FINGER_START)
    shaft = turn @ DRUID_DEPTH
    # The staff socket sits on the centre of the wrapped handle, with the crown up.
    position = palm + turn @ (DRUID_INWARD * DRUID_FINGER_RADIUS + DRUID_DEPTH * .009)
    rotation = Vector((0, 0, 1)).rotation_difference(shaft).to_matrix().to_4x4()
    return Matrix.Translation(position) @ rotation


def fit_shoulders(body, kind, layout):
    attribute = body.data.attributes.new("ShoulderPaintMask", "FLOAT", "POINT") if kind == "paladin" else None
    for side in ("RL" if kind == "paladin" else "L"):
        shoulder = Vector(layout[f"Shoulder_{side}"][0])
        sign = -1 if side == "R" else 1
        for vertex in body.data.vertices:
            dx, dy, dz = vertex.co - shoulder
            # Keep the neck, arm hinge and leather undershirt outside the adjustment.
            distance = ((dx * sign - .055) / .113) ** 2 + (dy / .139) ** 2 + ((dz + .034) / .133) ** 2
            amount = max(0, 1 - distance)
            amount = amount * amount * (3 - 2 * amount)
            if amount:
                vertex.co.x += sign * (.026 if kind == "paladin" else .038) * amount
                vertex.co.z += (.014 if kind == "paladin" else .019) * amount
                if attribute:
                    attribute.data[vertex.index].value = max(attribute.data[vertex.index].value, amount)


def fit_necromancer_coat(body):
    adjusted = 0
    for vertex in body.data.vertices:
        x, y, z = vertex.co
        if not .37 < z < 1.10 or abs(x) > .355:
            continue
        # The rear panels and outside edge sit beyond the legs of the grounded mesh.
        rear = max(0, min(1, (y - .071) / .085))
        edge = max(0, min(1, (abs(x) - .206) / .087))
        weight = max(rear, edge * .9) * min(1, (1.10 - z) / .48)
        if weight:
            taper = 1 - max(0, min(1, (y - .103) / .069))
            vertex.co.x *= 1 + .12 * weight
            vertex.co.y += .011 * rear * weight
            vertex.co.z -= .051 * taper * weight
            adjusted += 1
    if adjusted == 0:
        raise ValueError("The calibrated necromancer coat panel is absent")


def lighten_paladin_steel(body, material):
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    image = shader.inputs["Base Color"].links[0].from_node.image
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    mask = np.zeros((height, width), dtype=np.float32)
    influence = body.data.attributes["ShoulderPaintMask"].data
    uv = body.data.uv_layers.active.data
    body.data.calc_loop_triangles()
    for tri in body.data.loop_triangles:
        weights = np.array([influence[i].value for i in tri.vertices])
        if max(weights) < .008:
            continue
        coords = np.array([tuple(uv[i].uv) for i in tri.loops]) * (width, height)
        lo = np.maximum(0, np.floor(coords.min(axis=0)).astype(int))
        hi = np.minimum((width, height), np.ceil(coords.max(axis=0)).astype(int))
        a, b, c = coords
        edge = np.array([b - a, c - a]).T
        if abs(np.linalg.det(edge)) < .001:
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5)
        u, v = np.linalg.inv(edge) @ np.array([x.ravel() - a[0], y.ravel() - a[1]])
        w = 1 - u - v
        value = np.where((w >= 0) & (u >= 0) & (v >= 0), weights @ [w, u, v], 0).reshape(x.shape)
        target = mask[lo[1]:hi[1], lo[0]:hi[0]]
        np.maximum(target, value, out=target)
    # Gray steel receives most of the lift; retain the painted gold edging.
    rgb = pixels[:, :, :3]
    luminance = rgb @ (.2126, .7152, .0722)
    warm = np.clip((rgb[:, :, 0] - rgb[:, :, 2]) / .25, 0, 1)
    steel = np.clip(luminance * 1.12 + .08, 0, 1)[:, :, None] * (.97, 1, 1.03)
    mix = (mask * .84 * (1 - .74 * warm))[:, :, None]
    rgb[:] = np.clip(rgb * (1 - mix) + steel * mix, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    body.data.attributes.remove(body.data.attributes["ShoulderPaintMask"])


def gear_for_hero(kind, rig, calibrated_druid=False):
    gear_material = bpy.data.materials.new("Painted weapons and fittings")
    gear_material.use_nodes = True
    shader = next(n for n in gear_material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = .57
    color_node = gear_material.node_tree.nodes.new("ShaderNodeVertexColor")
    color_node.layer_name = "GearColor"
    gear_material.node_tree.links.new(color_node.outputs["Color"], shader.inputs["Base Color"])
    source_materials = materials(kind)
    for side in "RL":
        temporary = joint("Gear_build", (0, 0, 0))
        if side == "R":
            weapon(kind, source_materials, temporary, False)
            weapon(kind, source_materials, temporary, True)
            sockets = list(temporary.children)
        elif kind in ("paladin", "assassin"):
            temporary.name = "Gear_offhand"
            offhand(kind, source_materials, temporary)
            sockets = [temporary]
        else:
            sockets = []
        hand = rig.data.bones[f"Grip_{side}"]
        rest = hand.matrix_local @ Matrix.Translation((0, hand.length, 0))
        for socket in sockets:
            batch(socket.name + "_Mesh", list(socket.children))
            mesh = bpy.context.object.data
            colors = mesh.color_attributes.new(name="GearColor", type="BYTE_COLOR", domain="CORNER")
            mesh.color_attributes.active_color = colors
            for polygon in mesh.polygons:
                material = mesh.materials[polygon.material_index]
                pbr = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
                color = pbr.inputs["Base Color"].default_value
                for loop in polygon.loop_indices:
                    colors.data[loop].color = color
                polygon.material_index = 0
            mesh.materials.clear()
            mesh.materials.append(gear_material)
            inward = .014 if side == "R" else -.014
            palm = .56 if kind == "paladin" and side == "L" else .74
            position = hand.head_local.lerp(hand.tail_local, palm) + Vector((inward, 0, 0))
            tilt = 26 if kind == "assassin" else 17 if kind == "paladin" else 7
            rotation = Matrix.Rotation(radians(tilt if side == "R" else -tilt), 4, "X")
            socket.parent = rig
            socket.parent_type = "BONE"
            socket.parent_bone = hand.name
            mount = druid_staff_matrix() if calibrated_druid else Matrix.Translation(position) @ rotation
            socket.matrix_basis = rest.inverted() @ mount
        if temporary not in sockets:
            bpy.data.objects.remove(temporary, do_unlink=True)


def prepare_surface(body, gear_triangles):
    body.data.calc_loop_triangles()
    target = min(11000, 14750 - gear_triangles)
    if target < 7000:
        raise ValueError("Gear leaves insufficient triangle budget for the body")
    if len(body.data.loop_triangles) > target:
        activate(body)
        decimate = body.modifiers.new("Preserve Tripo UVs", "DECIMATE")
        decimate.ratio = target / len(body.data.loop_triangles)
        bpy.ops.object.modifier_apply(modifier=decimate.name)
    used_slots = {polygon.material_index for polygon in body.data.polygons}
    if len(used_slots) != 1:
        raise ValueError("Bake the Tripo body to one PBR material first")
    material = body.data.materials[used_slots.pop()]
    if material is None or not material.use_nodes:
        raise ValueError("Tripo body has no PBR material")
    body.data.materials.clear()
    body.data.materials.append(material)
    for polygon in body.data.polygons:
        polygon.material_index = 0
    images = {node.image for node in material.node_tree.nodes if node.type == "TEX_IMAGE" and node.image}
    if not images:
        raise ValueError("Tripo body has no texture images")
    for image in images:
        width, height = image.size
        scale = 1024 / max(width, height)
        if scale < 1:
            image.scale(max(1, int(width * scale)), max(1, int(height * scale)))
        image.pack()
    if "ShoulderPaintMask" in body.data.attributes:
        lighten_paladin_steel(body, material)


def bind(body, rig):
    activate(body)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    mask = body.vertex_groups.get(DRUID_PAINT_MASK)
    if mask:
        # Keep the entire grip rigid relative to both staffs. Feather the transfer
        # around the wrist so tightening the skin weights does not crease the cuff.
        right = body.vertex_groups["Grip_R"]
        elbow = body.vertex_groups["Elbow_R"]
        for vertex in body.data.vertices:
            blend = next((entry.weight for entry in vertex.groups if entry.group == mask.index), 0)
            if blend <= 0:
                continue
            for entry in list(vertex.groups):
                if entry.group != mask.index:
                    body.vertex_groups[entry.group].remove([vertex.index])
            right.add([vertex.index], blend, "REPLACE")
            if blend < .9999:
                elbow.add([vertex.index], 1 - blend, "REPLACE")
        body.vertex_groups.remove(mask)
    for vertex in body.data.vertices:
        weights = sorted(((link.group, link.weight) for link in vertex.groups),
                         key=lambda link: link[1], reverse=True)
        strongest = [link for link in weights[:4] if link[1] > .0001]
        if not strongest:
            # Detached plates and buckles inherit the closest deform joint.
            closest = min(rig.data.bones, key=lambda bone:
                          (bone.head_local.lerp(bone.tail_local, .5) - vertex.co).length_squared)
            strongest = [(body.vertex_groups[closest.name].index, 1.0)]
        for group, _ in weights:
            body.vertex_groups[group].remove([vertex.index])
        total = sum(weight for _, weight in strongest)
        for group, weight in strongest:
            body.vertex_groups[group].add([vertex.index], weight / total, "REPLACE")


def fit_floor(rig, body, frames):
    scene = bpy.context.scene
    pelvis = rig.pose.bones["Pelvis"]
    up = pelvis.bone.matrix_local.to_quaternion().inverted() @ Vector((0, 0, 1))
    for frame in frames:
        scene.frame_set(frame)
        evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        floor = min(vertex.co.z for vertex in evaluated.data.vertices)
        floor_error = min(floor, 0) + max(floor - .02, 0)
        pelvis.location -= floor_error * up
        pelvis.keyframe_insert(data_path="location", frame=frame, group="Pelvis")
    pelvis.location = (0, 0, 0)


def hero_clips(kind, layout, calibrated_druid=False):
    clips = animation_clips(kind)
    clips["Run"] = hero_run(kind)
    if kind == "assassin":
        clips["Action"] = [
            (1, {}), (8, {"body": (6, 0, -16), "armR": (22, -5, -5), "foreR": (-44, 0, 0)}),
            (15, {"body": (21, 0, 13), "armR": (-78, 0, 10), "foreR": (-7, 0, 0),
                  "armL": (27, 0, 0), "thighL": (-12, 0, 0)}),
            (19, {"body": (12, 0, 3), "armR": (-35, 0, 0), "foreR": (-35, 0, 0)}), (28, {}),
        ]
    if kind == "paladin":
        for _, pose in clips["Run"] + clips["Action"]:
            pose.update(armL=(-24, 0, -8), foreL=(-28, 0, 0))
    if kind == "druid":
        for frame, pose in clips["Action"]:
            if frame in (9, 15, 20):
                pose["armL"] = (-30 if frame == 9 else -58, -16, -19)
                pose["body"] = (6, 0, -16 if frame == 9 else 14)
                if calibrated_druid:
                    # Keep the staff crown outside the face at contact with the new grip.
                    pose["gripR"] = {9: (54, 1, -11), 15: (80, 9, -15), 20: (33, 2, -6)}[frame]
    for keys in clips.values():
        for _, pose in keys:
            for side in "RL":
                head, tail, _ = layout[f"Shoulder_{side}"]
                outward = abs(tail[0] - head[0])
                tilt = Vector((outward, 0, head[2] - tail[2])).angle(Vector((0, 0, 1)))
                x, y, z = pose.get("arm" + side, (0, 0, 0))
                pose["arm" + side] = (x, y + (1 if side == "L" else -1) * min(24, tilt * 38), z)
    return clips


def hero_run(kind):
    spacing, stride_scale, lean, hips = {
        "paladin": (3, .83, 7, -4),
        "assassin": (2, .86, 21, 0),
        "necromancer": (3, .67, 3, 3),
        "druid": (4, .95, 13, 0),
    }[kind]
    result = []
    for index in range(9):
        phase = index / 8 if index < 8 else 0
        if kind == "paladin":
            phase = (phase + .17) % 1
        if kind == "necromancer":
            phase = (phase + .10) % 1
        swing = sin(phase * tau)
        pose = run_pose(phase)
        pose["body"] = (lean + 2 * abs(swing), pose["body"][1] + hips, pose["body"][2])
        if kind == "assassin":
            pose["head"] = (-12, 0, -2 * swing)
            pose["armR"] = (27 * swing - 8, -7, -7)
            pose["armL"] = (-36 * swing - 6, 7, 6)
            pose["foreR"], pose["foreL"] = (-40, 0, 0), (-37, 0, 0)
        elif kind == "necromancer":
            pose["armR"] = (-22 + 6 * swing, 8, 1)
            pose["foreR"] = (-48, 0, -5)
            pose["armL"] = (-14 * swing + 1, -6, 0)
        elif kind == "druid":
            pose["armR"] = (-28 + 7 * swing, 10, -5)
            pose["foreR"] = (-33 - 8 * abs(swing), 0, 0)
            pose["armL"] = (-38 * swing - 4, -4, 5)
        for side in "RL":
            for joint in ("thigh", "shin", "foot"):
                key = joint + side
                pose[key] = tuple(axis * stride_scale for axis in pose[key])
        result.append((1 + index * spacing, pose))
    return result


def verify(path, expected_offhand):
    with path.open("rb") as stream:
        header = stream.read(20)
        assert header[:4] == b"glTF" and header[16:20] == b"JSON", path
        gltf = json.loads(stream.read(int.from_bytes(header[12:16], "little")))
    nodes = gltf["nodes"]
    names = {node["name"]: index for index, node in enumerate(nodes)}
    assert len(gltf["skins"]) == 1 and len(gltf["skins"][0]["joints"]) == 15
    assert all(names[hand] in gltf["skins"][0]["joints"] for hand in ("Grip_R", "Grip_L"))
    assert {names[gear] for gear in ("Gear_primary", "Gear_alternate")} <= set(nodes[names["Grip_R"]]["children"])
    if expected_offhand:
        assert names["Gear_offhand"] in nodes[names["Grip_L"]]["children"]
    clips = {clip["name"]: clip for clip in gltf["animations"]}
    assert set(clips) == {"Idle", "Run", "Action", "Hit"}
    for name, clip in clips.items():
        targets = {channel["target"]["node"] for channel in clip["channels"]}
        assert len(targets & set(gltf["skins"][0]["joints"])) >= 10, name


def inspect_deformation(body, tracks):
    for vertex in body.data.vertices:
        weights = [link.weight for link in vertex.groups]
        assert 1 <= len(weights) <= 4 and abs(sum(weights) - 1) < .00001, vertex.index
    scene = bpy.context.scene
    floors = {}
    for track in tracks:
        track.mute = False
        strip, = track.strips
        heights = []
        for frame in range(int(strip.frame_start), int(strip.frame_end) + 1):
            scene.frame_set(frame)
            evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
            floor = min(vertex.co.z for vertex in evaluated.data.vertices)
            assert isfinite(floor), (track.name, frame)
            heights.append(floor)
        floors[track.name] = [round(min(heights), 4), round(max(heights), 4)]
        track.mute = True
    # Check every integer sample that the GLB exporter will bake.
    for name, extents in floors.items():
        assert -.005 <= extents[0] and extents[1] <= .025, (name, extents)
    return floors


def inspect_druid_grip(body, tracks):
    scene = bpy.context.scene
    scene.frame_set(1)
    graph = bpy.context.evaluated_depsgraph_get()
    vertices = body.evaluated_get(graph).data.vertices
    grip = body.vertex_groups["Grip_R"].index
    right_hand = [v.index for v in body.data.vertices
                  if any(link.group == grip and link.weight > .9999 for link in v.groups)]
    contacts = {}
    for name in ("Gear_primary", "Gear_alternate"):
        socket = bpy.data.objects[name]
        to_staff = socket.matrix_world.inverted() @ body.matrix_world
        points = {index: to_staff @ vertices[index].co for index in right_hand}
        # The wrapped handle occupies a 27 mm radius and spans ±72 mm along the shaft.
        contact = {index: point for index, point in points.items()
                   if abs(point.z) < .071 and .019 < Vector((point.x, point.y)).length < .037}
        assert len(contact) >= 10 and len({(p.x > 0, p.y > 0) for p in contact.values()}) == 4, name
        contacts[socket] = contact
    report = {}
    for track in tracks:
        strip = track.strips[0]
        frames = range(round(strip.frame_start), round(strip.frame_end) + 1)
        track.mute = False
        drift = 0
        for frame in frames:
            scene.frame_set(frame)
            posed = body.evaluated_get(graph).data.vertices
            for socket, contact in contacts.items():
                to_staff = socket.matrix_world.inverted() @ body.matrix_world
                drift = max(drift, max((to_staff @ posed[index].co - point).length
                                       for index, point in contact.items()))
        track.mute = True
        assert drift < .0001, (track.name, drift)
        report[track.name] = {"frames": len(frames), "max_relative_grip_drift_m": drift}
    return {"handle_contact_vertices": {socket.name: len(points) for socket, points in contacts.items()},
            "clips": report}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=HEIGHT)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path, help="new candidate directory")
    parser.add_argument("--heading", type=float, required=True,
                        help="rotation in degrees verified against the front view, to face Blender -Y")
    parser.add_argument("--joints", type=Path, help="JSON joint overrides in metres after grounding")
    parser.add_argument("--trim-assassin-scan-floor", action="store_true",
                        help="remove the thin floor reconstructed in the approved Tripo assassin")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if args.trim_assassin_scan_floor and args.kind != "assassin":
        parser.error("--trim-assassin-scan-floor requires the assassin preset")
    calibrated_druid = args.kind == "druid" and bool(args.joints)
    source = args.input.resolve(strict=True)
    output = args.output.resolve()
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Use a fresh candidate directory outside the tracked asset trees")
    output.mkdir(parents=True)
    body = import_body(source, HEIGHT[args.kind], args.heading)
    # Pilot proportions are only a starting point. Fit the versioned calibration to the Tripo mesh.
    scale = HEIGHT[args.kind] / 1.95
    layout = {name: ([n * scale for n in head], [n * scale for n in tail], parent)
              for name, (head, tail, parent) in joint_layout().items()}
    if args.joints:
        overrides = json.loads(args.joints.read_text(encoding="utf-8"))
        for name, (head, tail) in overrides.items():
            layout[name] = (head, tail, layout[name][2])
    if args.trim_assassin_scan_floor:
        trim_assassin_scan_floor(body)
        layout = {name: ([head[0], head[1], head[2] - ASSASSIN_FLOOR_CUT_M],
                         [tail[0], tail[1], tail[2] - ASSASSIN_FLOOR_CUT_M], parent)
                  for name, (head, tail, parent) in layout.items()}
    if args.joints:
        if calibrated_druid:
            druid_grip_calibration(body)
        else:
            curl_weapon_hands(body, args.kind, layout)
        if args.kind in ("paladin", "druid"):
            fit_shoulders(body, args.kind, layout)
        if args.kind == "necromancer":
            fit_necromancer_coat(body)
    rig = make_rig(body, layout)
    body.modifiers.remove(body.modifiers[0])
    gear_for_hero(args.kind, rig, calibrated_druid)
    gear_triangles = 0
    for obj in rig.children_recursive:
        if obj.type == "MESH" and obj != body:
            obj.data.calc_loop_triangles()
            gear_triangles += len(obj.data.loop_triangles)
    prepare_surface(body, gear_triangles)
    bind(body, rig)
    bpy.context.scene.render.fps = 30
    clips = hero_clips(args.kind, layout, calibrated_druid)
    tracks = animate(rig, body, args.kind, clips, fit_floor, clips)
    bpy.context.scene.frame_set(1)
    tracks["Idle"].mute = False
    alternate = bpy.data.objects["Gear_alternate"]
    for mesh in alternate.children:
        mesh.hide_set(True)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / (args.kind + ".blend")))
    for mesh in alternate.children:
        mesh.hide_set(False)
    for track in tracks:
        track.mute = False
    glb = output / (args.kind + ".glb")
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, args.kind in ("paladin", "assassin"))
    for track in tracks:
        track.mute = True
    floors = inspect_deformation(body, tracks)
    report = {"bones": len(rig.data.bones), "weighted_vertices": len(body.data.vertices),
              "clip_floor_extents_m": floors}
    if calibrated_druid:
        report["druid_grip"] = inspect_druid_grip(body, tracks)
    (output / "rig-check.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
