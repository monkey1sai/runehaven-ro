"""Bake shore NPC actions from the skinned Blender candidates."""

from argparse import ArgumentParser
from collections import defaultdict
import json
from math import radians, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Euler, Matrix, Vector


# The lowered ladder treads in build_harbor_shore_rescue.py stand 0.278 m high.
TREAD_TOP = 0.278
TREAD_SPACING = 0.48
HAND_LOCK = range(20, 32)
LEFT_BOOT_LOCK = range(23, 61)
RIGHT_BOOT_LOCK = range(27, 61)
SHARPEN_ROLL = 32
SHARPEN_EDGE = Vector((.37, -.043, -.004))
# The cutting edge stays on the stone while the spine lifts towards the armorer.
SHARPEN_STONE_CONTACT = Vector((.10, -.397, 1.003))


def update():
    bpy.context.view_layer.update()


def rotation(x=0, y=0, z=0):
    return Euler(tuple(map(radians, (x, y, z)))).to_quaternion()


def blend_keys(keys, frame):
    for (start, a), (end, b) in zip(keys, keys[1:]):
        if start <= frame <= end:
            t = (frame - start) / (end - start)
            return a.lerp(b, t * t * (3 - 2 * t))
    raise ValueError(f"Frame {frame} is outside the authored range")


def contact_vertex(body, bone, point):
    group = body.vertex_groups[bone.name].index
    weighted = [
        v for v in body.data.vertices if any(g.group == group and g.weight >= .97 for g in v.groups)
    ]
    vertex = min(weighted, key=lambda v: (v.co - point).length_squared)
    return vertex.index, bone.matrix_local.inverted() @ vertex.co


def limb(bones, names, contact, point, orientation, pole):
    upper, lower, end = (bones[name] for name in names)
    origin = upper.head.copy()
    first, second = upper.bone.length, lower.bone.length
    wrist = point - orientation @ contact
    direction = wrist - origin
    distance = min(first + second - .0001, max(abs(first - second) + .0001, direction.length))
    direction.normalize()
    plane = pole - direction * direction.dot(pole)
    along = (first**2 - second**2 + distance**2) / (2 * distance)
    elbow = origin + direction * along + plane.normalized() * sqrt(max(0, first**2 - along**2))
    for bone, target in ((upper, elbow), (lower, wrist)):
        head = bone.head.copy()
        current = bone.matrix.to_quaternion()
        aim = (bone.tail - head).rotation_difference(target - head) @ current
        bone.matrix = Matrix.LocRotScale(head, aim, None)
        update()
    end.matrix = Matrix.LocRotScale(end.head.copy(), orientation, None)
    update()


def contacts(body, bones):
    result = {}
    for side, sign in (("R", -1), ("L", 1)):
        for kind, hint in (
            ("Grip", (sign * .44, .04, .79)),
            ("Boot", (sign * .17, -.047, 0)),
        ):
            name = f"{kind}_{side}"
            result[name] = contact_vertex(body, bones[name].bone, Vector(hint))
    return result


def evaluate_contacts(body, contact_map):
    evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return {
        name: body.matrix_world @ evaluated.data.vertices[index].co
        for name, (index, _) in contact_map.items()
    }


def reach_arm(bones, side, point, palm, direction):
    sign = -1 if side == "R" else 1
    grip = bones[f"Grip_{side}"]
    limb(bones, [f"{name}_{side}" for name in ("Shoulder", "Elbow", "Grip")],
         palm, point, direction @ grip.bone.matrix_local.to_quaternion(), Vector((sign, .35, -.4)))


def hold_ladder(body, bones, frame, contact_map):
    pelvis = blend_keys([(k, Vector(v)) for k, v in (
        (1, (0, .17, -.03)), (9, (0, .14, -.08)), (20, (0, .073, -.205)),
        (31, (0, .055, -.205)), (36, (0, .055, -.09)), (45, (0, .05, .14)),
        (60, (0, .045, .25)),
    )], frame)
    torso = blend_keys([(k, Vector((v, 0, 0))) for k, v in (
        (1, 1), (9, 20), (20, 72), (28, 70), (36, 76), (48, 24), (60, 0),
    )], frame)
    hip_pitch = blend_keys([(k, Vector((x, 0, 0))) for k, x in (
        (1, 0), (9, 9), (20, 30), (28, 32), (36, 34), (47, 6), (60, 0),
    )], frame)
    bone = bones["Pelvis"]
    rest = bone.bone.matrix_local.to_quaternion()
    bone.location = rest.inverted() @ pelvis
    bone.rotation_quaternion = rest.inverted() @ rotation(*hip_pitch) @ rest
    bone = bones["Torso"]
    rest = bone.bone.matrix_local.to_quaternion()
    bone.rotation_quaternion = rest.inverted() @ rotation(*torso) @ rest
    bone = bones["Head"]
    rest = bone.bone.matrix_local.to_quaternion()
    bone.rotation_quaternion = rest.inverted() @ rotation(-torso.x * .34) @ rest
    update()
    expected = {}
    for side, sign in (("R", -1), ("L", 1)):
        grip = f"Grip_{side}"
        hand_lock = Vector((sign * .25, -TREAD_SPACING + .030, TREAD_TOP))
        palm = blend_keys([
            (1, Vector((sign * .29, .12, .74))),
            (10, Vector((sign * .29, -.14, .51))),
            (20, hand_lock), (31, hand_lock),
            (48, Vector((sign * .28, -.25, .82))),
            (60, Vector((sign * .29, -.02, .98))),
        ], frame)
        angle = blend_keys([(k, Vector((x, 0, 0))) for k, x in (
            (1, -12), (14, -60), (20, -77), (36, -77), (50, -28), (60, -8),
        )], frame)
        reach_arm(bones, side, palm, contact_map[grip][1], rotation(*angle))
        if frame in HAND_LOCK:
            expected[grip] = hand_lock
        boot = f"Boot_{side}"
        sole_lock = Vector((sign * .17, 0, TREAD_TOP))
        step = ((1, .28, 0), (9, .28, 0), (17, .14, .38), (23, 0, TREAD_TOP), (60, 0, TREAD_TOP))
        if side == "R":
            step = ((1, .34, 0), (17, .34, 0), (23, .18, .38), (27, 0, TREAD_TOP), (60, 0, TREAD_TOP))
        sole = blend_keys([(k, Vector((sign * .17, y, z))) for k, y, z in step], frame)
        foot = bones[boot]
        limb(bones, [f"{name}_{side}" for name in ("Hip", "Knee", "Boot")],
             contact_map[boot][1], sole, foot.bone.matrix_local.to_quaternion(), Vector((0, -1, 0)))
        if frame in (RIGHT_BOOT_LOCK if side == "R" else LEFT_BOOT_LOCK):
            expected[boot] = sole_lock
    return expected


def sharpen(bones, frame, contact_map):
    slide = blend_keys([(k, Vector((x, 0, 0))) for k, x in (
        (1, -.11), (10, .11), (16, .11), (25, -.11), (31, -.11),
    )], frame)
    roll = rotation(SHARPEN_ROLL)
    edge = SHARPEN_STONE_CONTACT + slide
    left = edge + roll @ (Vector((.44, .016, .014)) - SHARPEN_EDGE)
    right = edge + roll @ (Vector((.11, .002, .024)) - SHARPEN_EDGE)
    reach_arm(bones, "R", right, contact_map["Grip_R"][1], roll @ rotation(-42, 15, 0))
    reach_arm(bones, "L", left, contact_map["Grip_L"][1], rotation(-33, -12, 0))
    return {"Grip_R": right, "Grip_L": left}


def attach_sharpening_blade(rig):
    """Place the handle under the right palm and the edge past the left palm."""
    verts, faces, hues = [], [], []
    for stations, color in (
        (((-.082, .016, .017), (.064, .016, .017)), (.18, .081, .037, 1)),
        (((.051, .025, .024), (.077, .025, .024)), (.32, .20, .10, 1)),
    ):
        start = len(verts)
        for x, half_depth, half_height in stations:
            verts.extend((x, y, z) for y, z in ((-half_depth, -half_height), (half_depth, -half_height),
                                                (half_depth, half_height), (-half_depth, half_height)))
        faces.append(tuple(start + i for i in reversed(range(4))))
        for ring in range(len(stations) - 1):
            a = start + 4 * ring
            faces.extend((a+i, a+(i+1)%4, a+(i+1)%4+4, a+i+4) for i in range(4))
        faces.append(tuple(len(verts) - 4 + i for i in range(4)))
        hues.extend([color] * (len(verts) - start))
    # A distinct cutting bevel and dark spine stay readable against the pale whetstone.
    start = len(verts)
    cross_section = ((-1, -.004), (.79, -.002), (1, .002), (.91, .010), (.2, .012), (-.62, .006))
    steel = ((.81, .89, .96, 1), (.33, .42, .53, 1), (.15, .22, .30, 1),
             (.11, .19, .24, 1), (.23, .37, .48, 1), (.76, .86, .95, 1))
    stations = ((.069, .045, 1), (.37, .043, 1), (.51, .002, .55))
    sides = len(cross_section)
    for x, width, taper in stations:
        verts.extend((x, side * width, z * taper) for side, z in cross_section)
        hues.extend(steel)
    faces.append(tuple(start + i for i in reversed(range(sides))))
    for ring in range(len(stations) - 1):
        a = start + sides * ring
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((a + i, a + j, a + j + sides, a + i + sides))
    faces.append(tuple(len(verts) - sides + i for i in range(sides)))
    mesh = bpy.data.meshes.new("Sharpening blade")
    mesh.from_pydata(verts, [], faces)
    colors = mesh.color_attributes.new(name="BladeColors", type="FLOAT_COLOR", domain="POINT")
    for i, hue in enumerate(hues):
        colors.data[i].color = hue
    mesh.color_attributes.active_color = colors
    material = bpy.data.materials.new("Sharpening blade finish")
    material.use_nodes = True
    base = material.node_tree.nodes["Principled BSDF"]
    base.inputs["Roughness"].default_value = .44
    base.inputs["Metallic"].default_value = .13
    color = material.node_tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = colors.name
    material.node_tree.links.new(color.outputs["Color"], base.inputs["Base Color"])
    mesh.materials.append(material)
    blade = bpy.data.objects.new("Sharpening_Blade", mesh)
    bpy.context.collection.objects.link(blade)

    data = rig.animation_data
    data.nla_tracks["Sharpen"].mute = False
    bpy.context.scene.frame_set(1)
    blade.parent, blade.parent_type, blade.parent_bone = rig, "BONE", "Grip_R"
    update()
    roll = rotation(SHARPEN_ROLL)
    edge = SHARPEN_STONE_CONTACT - Vector((.11, 0, 0))
    blade.matrix_world = Matrix.LocRotScale(edge - roll @ SHARPEN_EDGE, roll, None)
    data.nla_tracks["Sharpen"].mute = True


def bake(body, rig, name, last, pose):
    scene, data = bpy.context.scene, rig.animation_data
    for track in tuple(data.nla_tracks):
        if track.name == name:
            data.nla_tracks.remove(track)
        else:
            track.mute = True
    bones = rig.pose.bones
    landmarks = contacts(body, bones)
    errors = defaultdict(list)
    for frame in range(1, last + 1):
        scene.frame_set(frame)
        for bone in bones:
            bone.matrix_basis = Matrix.Identity(4)
        update()
        expected = pose(body, bones, frame, landmarks)
        measured = evaluate_contacts(body, landmarks)
        for joint, target in expected.items():
            errors[joint].append(((measured[joint] - target).length, frame))
        for bone in bones:
            bone.keyframe_insert("rotation_quaternion", frame=frame, group=bone.name)
        bones["Pelvis"].keyframe_insert("location", frame=frame, group="Pelvis")
    action, slot = data.action, data.action_slot
    action.name = name
    data.action = None
    track = data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    track.mute = True
    return {joint: {"frames": len(samples), "worst_mm": round(max(samples)[0] * 1000, 2),
                    "worst_frame": max(samples)[1]}
            for joint, samples in sorted(errors.items())}


def build(args):
    if args.source.resolve() == (args.output / args.source.name).resolve():
        raise ValueError("Use a different output folder for the refined candidate")
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve(strict=True)))
    body = next(obj for obj in bpy.context.scene.objects if obj.type == "MESH")
    rig = body.parent
    if rig.type != "ARMATURE" or len(rig.data.bones) != 15:
        raise ValueError("The candidate must already use the Harbor skin")
    is_akui = args.source.stem == "akui"
    clip, last = ("HoldLadder", 60) if is_akui else ("Sharpen", 31)
    report = bake(body, rig, clip, last, hold_ladder if is_akui else
                  lambda _body, bones, frame, landmarks: sharpen(bones, frame, landmarks))
    print(clip, report)
    if not report or max(result["worst_mm"] for result in report.values()) > 12:
        raise ValueError("A skinned contact landmark missed its target by more than 12 mm")
    if not is_akui:
        attach_sharpening_blade(rig)
    args.output.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    rig.animation_data.nla_tracks[0].mute = False
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str((args.output / args.source.name).resolve()))
    for track in rig.animation_data.nla_tracks:
        track.mute = False
    bpy.ops.export_scene.gltf(filepath=str((args.output / args.source.with_suffix(".glb").name).resolve()),
                              export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE")
    (args.output / "contact-check.json").write_text(
        json.dumps({"clip": clip, "contact_errors": report}, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    build(parser.parse_args(sys.argv[sys.argv.index("--") + 1:]))
