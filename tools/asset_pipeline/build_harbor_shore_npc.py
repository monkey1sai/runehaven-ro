"""Bind unrigged Tripo shore NPCs to the shared Harbor skeleton."""

from argparse import ArgumentParser
import json
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_barbarian import animate, joint_layout, make_rig
from build_harbor_tripo_hero import bind, fit_floor, import_body, inspect_deformation, prepare_surface


AKUI_CLIPS = {
    "WaitForRescue": [
        (1, {}),
        (11, {"armR": (-26, 0, 0), "foreR": (-34, 0, 0), "body": (3, 0, 0)}),
        (23, {"armR": (-55, 0, -4), "foreR": (-37, 7, 0), "head": (-8, 0, 6)}),
        (35, {"armR": (-55, 0, 6), "foreR": (-32, -5, 0), "head": (-6, 0, -2)}),
        (45, {"armR": (-30, 0, 0), "foreR": (-25, 0, 0)}),
        (57, {}),
    ],
    "Walk": [
        (1, {"thighL": (-22, 0, 0), "thighR": (17, 0, 0), "shinL": (5, 0, 0), "shinR": (15, 0, 0),
             "armR": (-12, 0, 0), "armL": (12, 0, 0), "body": (0, 0, -5)}),
        (9, {"thighL": (3, 0, 0), "thighR": (-5, 0, 0), "shinR": (36, 0, 0), "body": (2, 0, 0)}),
        (17, {"thighR": (-22, 0, 0), "thighL": (17, 0, 0), "shinR": (5, 0, 0), "shinL": (15, 0, 0),
              "armL": (-12, 0, 0), "armR": (12, 0, 0), "body": (0, 0, 5)}),
        (25, {"thighR": (3, 0, 0), "thighL": (-5, 0, 0), "shinL": (36, 0, 0), "body": (2, 0, 0)}),
        (33, {"thighL": (-22, 0, 0), "thighR": (17, 0, 0), "shinL": (5, 0, 0), "shinR": (15, 0, 0),
              "armR": (-12, 0, 0), "armL": (12, 0, 0), "body": (0, 0, -5)}),
    ],
    "HoldLadder": [
        (1, {}),
        (12, {"body": (8, 0, 0), "armR": (-41, 0, -6), "foreR": (-27, 0, 0), "armL": (-36, 0, 8)}),
        (24, {"body": (13, 0, 0), "head": (-10, 0, 0), "armR": (-68, 0, -3), "foreR": (-28, 0, 0),
              "armL": (-55, 0, 4), "foreL": (-47, 0, 0), "thighL": (-27, 0, 0), "shinL": (32, 0, 0)}),
        (38, {"body": (13, 0, 0), "head": (-10, 0, 0), "armR": (-68, 0, -3), "foreR": (-28, 0, 0),
              "armL": (-55, 0, 4), "foreL": (-47, 0, 0), "thighL": (-27, 0, 0), "shinL": (32, 0, 0)}),
        (52, {}),
    ],
}

ARMORER_CLIPS = {
    "Inspect": [
        (1, {}),
        (11, {"head": (6, 0, -4), "armL": (-8, 0, 8), "foreL": (-15, 0, 0)}),
        (25, {"body": (5, 0, 3), "head": (12, 0, 5), "armL": (-18, 0, 15), "foreL": (-51, 0, 0),
              "armR": (-20, 0, -12), "foreR": (-60, 0, 0)}),
        (37, {"body": (6, 0, -3), "head": (10, 0, 2), "armL": (-23, 0, 13), "foreL": (-54, 0, 0),
              "armR": (-28, 0, -9), "foreR": (-59, 0, 0)}),
        (55, {}),
    ],
}
NPCS = {"akui": (1.67, AKUI_CLIPS), "gate-armorer": (1.78, ARMORER_CLIPS)}


def relax_shoulders(clips):
    """Bring the reference A-pose toward a working stance in each animation."""
    poses = {}
    for clip, keys in clips.items():
        poses[clip] = []
        for frame, authored in keys:
            pose = dict(authored)
            for side, angle in (("L", 23), ("R", -23)):
                joint = "arm" + side
                bend, spread, twist = pose.get(joint, (0, 0, 0))
                pose[joint] = (bend, spread + angle, twist)
            poses[clip].append((frame, pose))
    return poses


def build(args):
    height, clips = NPCS[args.npc]
    body = import_body(args.source.resolve(strict=True), height, args.heading)
    body.name = f"{args.npc.title()}_Tripo_Body"
    scale = height / 1.95
    overrides = json.loads(args.joints.read_text(encoding="utf-8"))
    layout = {
        name: (*overrides.get(name, [[coord * scale for coord in point] for point in (head, tail)]), parent)
        for name, (head, tail, parent) in joint_layout().items()
    }
    rig = make_rig(body, layout)
    body.modifiers.remove(body.modifiers[0])
    prepare_surface(body, 0)
    bind(body, rig)
    scene = bpy.context.scene
    scene.render.fps = 30
    tracks = animate(rig, body, args.npc, relax_shoulders(clips), fit_floor, tuple(clips))
    scene.frame_set(1)
    tracks[0].mute = False
    args.output.mkdir(parents=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(args.output / f"{args.npc}.blend"))
    for track in tracks:
        track.mute = False
    bpy.ops.export_scene.gltf(filepath=str(args.output / f"{args.npc}.glb"), export_format="GLB",
                              export_animation_mode="NLA_TRACKS", export_frame_range=False)
    for track in tracks:
        track.mute = True
    floors = inspect_deformation(body, tracks)
    (args.output / "rig-check.json").write_text(json.dumps({"bones": len(rig.data.bones),
        "weighted_vertices": len(body.data.vertices), "clip_floor_extents_m": floors}, indent=2) + "\n",
        encoding="utf-8")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--npc", choices=NPCS, required=True)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--heading", type=float, required=True)
    parser.add_argument("--joints", type=Path, required=True)
    build(parser.parse_args(sys.argv[sys.argv.index("--") + 1:]))
