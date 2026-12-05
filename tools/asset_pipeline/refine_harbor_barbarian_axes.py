"""Rotate the two held axes toward a readable ready stance while preserving the authored chop."""

from argparse import ArgumentParser
import json
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify


# Pitch about the local blade-edge axis through the original center of the grip.
READY_PITCH_DEG = -32
WINDUP_FRAME = 9
FOLLOW_THROUGH_FRAME = 20


def animate_socket(socket, rig_tracks):
    original = socket.rotation_euler.to_quaternion()
    ready = original @ Quaternion((1, 0, 0), radians(READY_PITCH_DEG))
    socket.rotation_mode = "QUATERNION"
    data = socket.animation_data_create()

    for rig_track in rig_tracks:
        strip, = rig_track.strips
        start, end = strip.frame_start, strip.frame_end
        if rig_track.name == "Action":
            assert start < WINDUP_FRAME < 15 < FOLLOW_THROUGH_FRAME < end
            keys = [(start, ready), (WINDUP_FRAME, original),
                    (FOLLOW_THROUGH_FRAME, original), (end, ready)]
        else:
            keys = [(start, ready), (end, ready)]
        for frame, rotation in keys:
            socket.rotation_quaternion = rotation
            socket.keyframe_insert(data_path="rotation_quaternion", frame=frame, group="Held axe pitch")
        action, slot = data.action, data.action_slot
        action.name = f"{socket.name}_{rig_track.name}"
        data.action = None
        track = data.nla_tracks.new()
        track.name = rig_track.name
        strip = track.strips.new(rig_track.name, int(start), action)
        strip.action_slot = slot
        strip.extrapolation = "NOTHING"
        track.mute = track.name != "Idle"

    socket.rotation_quaternion = ready
    return data.nla_tracks


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path, help="fresh directory for comparison before adoption")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    output = args.output.resolve()
    if {"public", "assets_raw"} & {part.lower() for part in output.parts}:
        parser.error("Use a fresh candidate directory outside the tracked asset trees")
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve(strict=True)))
    bpy.context.preferences.filepaths.save_version = 0
    rig = bpy.data.objects["Harbor_Humanoid"]
    tracks = [rig.animation_data.nla_tracks]
    for name in ("Gear_primary", "Gear_alternate"):
        gear = bpy.data.objects[name]
        assert gear.parent == rig and gear.parent_bone == "Grip_R"
        tracks.append(animate_socket(gear, tracks[0]))

    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(output/"barbarian.blend"))
    for mesh in bpy.data.objects["Gear_alternate"].children:
        mesh.hide_set(False)
    for group in tracks:
        for track in group:
            track.mute = False
    glb = output/"barbarian.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_optimize_animation_keep_anim_object=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)
    with glb.open("rb") as stream:
        header = stream.read(20)
        asset = json.loads(stream.read(int.from_bytes(header[12:16], "little")))
    for clip in asset["animations"]:
        rotated = {asset["nodes"][target["node"]]["name"] for channel in clip["channels"]
                   if (target := channel["target"])["path"] == "rotation"}
        assert {"Gear_primary", "Gear_alternate"} <= rotated, clip["name"]


if __name__ == "__main__":
    main()
