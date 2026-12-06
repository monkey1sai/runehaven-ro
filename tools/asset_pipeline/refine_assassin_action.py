"""Open the existing assassin's visual strike without changing combat timing."""

import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
from math import radians, sqrt
from mathutils import Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, verify


SOURCE_SHA256 = "d315b0c60e25b91354d3d862951b85dd780bd6ea93c49e7ff92e78a5221331d6"

# Directions are in model space (front = -Y), from shoulder to elbow, elbow
# to palm, and hilt to blade tip. The slash follows the body twist while the
# opposite elbow stays bent.
ARM_POSES = {
    8: {
        "R": ((-.34, .71, -.61), (-.10, -.30, .95), (-.28, -.80, .53)),
        "L": ((.15, -.04, -.98), (-.35, -.89, .30), (.35, -.38, -.86)),
    },
    15: {
        "R": ((-.11, -.96, -.25), (.17, -.985, -.02), (.10, -.99, .10)),
        "L": ((.10, .38, -.92), (-.12, -.70, .70), (.31, -.14, -.94)),
    },
    19: {
        "R": ((-.15, -.22, -.96), (.28, -.88, .40), (.20, -.64, -.74)),
        "L": ((.18, -.91, -.38), (.11, -.985, -.13), (.47, -.80, -.37)),
    },
    22: {
        "R": ((-.23, -.12, -.96), (.03, -.80, .60), (-.28, -.60, .75)),
        "L": ((.33, -.32, -.88), (.30, -.83, -.46), (.53, -.45, -.72)),
    },
}

# Lateral weight shift (m), lowered centre of mass (m) and additional torso twist (degrees).
WEIGHT_SHIFT = {8: (-.027, .068, -24), 15: (.033, .085, 34),
                19: (-.032, .058, -25), 22: (-.018, .033, -14)}


def rotate_world(bone, turn):
    orientation = bone.matrix.to_quaternion()
    bone.rotation_quaternion = bone.rotation_quaternion @ orientation.inverted() @ turn @ orientation
    bpy.context.view_layer.update()
    return bone.rotation_quaternion.copy()


def aim(bone, old_direction, new_direction):
    turn = old_direction.normalized().rotation_difference(Vector(new_direction).normalized())
    return rotate_world(bone, turn)


def weight_pose(rig, frame, shift, changed):
    bones = rig.pose.bones
    pelvis, torso = bones["Pelvis"], bones["Torso"]
    stance = {}
    for side in "RL":
        hip, knee, boot = (bones[f"{part}_{side}"] for part in ("Hip", "Knee", "Boot"))
        stance[side] = (boot.head.copy(), boot.matrix.to_quaternion(), knee.head.copy())
    sideways, depth, twist = shift
    pelvis.location += pelvis.bone.matrix_local.to_quaternion().inverted() @ Vector((sideways, 0, -depth))
    bpy.context.view_layer.update()
    changed[pelvis.name, "location", frame] = pelvis.location.copy()
    changed[torso.name, "rotation_quaternion", frame] = rotate_world(torso, Quaternion((0, 0, 1), radians(twist)))

    for side, (ankle, boot_orientation, old_knee) in stance.items():
        hip, knee, boot = (bones[f"{part}_{side}"] for part in ("Hip", "Knee", "Boot"))
        reach = ankle - hip.head
        direction = reach.normalized()
        thigh, shin = hip.length, knee.length
        projection = (thigh**2 - shin**2 + reach.length_squared) / (2 * reach.length)
        bend = old_knee - hip.head
        bend -= direction * bend.dot(direction)
        if bend.length < .02 or bend.y > -.02:
            bend = Vector((-.08 if side == "R" else .08, -1, 0))
            bend -= direction * bend.dot(direction)
        knee_target = hip.head + projection * direction + sqrt(max(0, thigh**2 - projection**2)) * bend.normalized()
        changed[hip.name, "rotation_quaternion", frame] = aim(hip, hip.tail - hip.head, knee_target - hip.head)
        changed[knee.name, "rotation_quaternion", frame] = aim(knee, knee.tail - knee.head, ankle - knee.head)
        correction = boot_orientation @ boot.matrix.to_quaternion().inverted()
        changed[boot.name, "rotation_quaternion", frame] = rotate_world(boot, correction)
        assert (boot.head - ankle).length < .002, (frame, side, boot.head, ankle)


def shifts():
    anchors = [(1, (0, 0, 0)), *WEIGHT_SHIFT.items(), (28, (0, 0, 0))]
    for (first, start), (last, end) in zip(anchors, anchors[1:]):
        for frame in range(max(2, first), last):
            t = (frame - first) / (last - first)
            blend = t * t * (3 - 2 * t)
            yield frame, tuple(a + (b - a) * blend for a, b in zip(start, end))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source = args.source.resolve(strict=True)
    output = args.output.resolve()
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the editable assassin rig from 8598f90")
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Generate and verify in an isolated candidate directory")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects["Tripo_Body"]
    rig = body.parent
    tracks = rig.animation_data.nla_tracks
    previous_mutes = {track.name: track.mute for track in tracks}
    action = tracks["Action"].strips[0]
    bag = action.action.layers[0].strips[0].channelbag(action.action_slot)
    scene = bpy.context.scene
    for track in tracks:
        track.mute = track.name != "Action"

    changed = {}
    for frame, shift in shifts():
        scene.frame_set(frame)
        weight_pose(rig, frame, shift, changed)
        arms = ARM_POSES.get(frame, {})
        for side, (upper, lower, blade) in arms.items():
            shoulder, elbow, grip = (rig.pose.bones[f"{joint}_{side}"] for joint in ("Shoulder", "Elbow", "Grip"))
            gear = bpy.data.objects["Gear_primary" if side == "R" else "Gear_offhand"]
            changed[shoulder.name, "rotation_quaternion", frame] = aim(shoulder, shoulder.tail - shoulder.head, upper)
            changed[elbow.name, "rotation_quaternion", frame] = aim(elbow, elbow.tail - elbow.head, lower)
            # The offhand is modeled blade-down in its grip's local Z axis.
            blade_axis = Vector((0, 0, 1 if side == "R" else -1))
            changed[grip.name, "rotation_quaternion", frame] = aim(grip, gear.matrix_world.to_3x3() @ blade_axis, blade)

    for (bone, transform, frame), values in changed.items():
        for index, value in enumerate(values):
            curve = bag.fcurves.find(f'pose.bones["{bone}"].{transform}', index=index)
            curve.keyframe_points.insert(frame, value)
            curve.update()

    for track in tracks:
        track.mute = previous_mutes[track.name]
    scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "assassin.blend"))

    for obj in bpy.data.objects["Gear_alternate"].children:
        obj.hide_set(False)
    for track in tracks:
        track.mute = False
    target = output / "assassin.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(target, expected_offhand=True)
    for track in tracks:
        track.mute = True
    floor = inspect_deformation(body, tracks)
    (output / "rig-check.json").write_text(json.dumps({"bones": len(rig.data.bones),
        "weighted_vertices": len(body.data.vertices), "clip_floor_extents_m": floor}, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
