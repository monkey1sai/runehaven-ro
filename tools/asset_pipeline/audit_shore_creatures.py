"""Verify the four shore creature GLBs and sample the motions used in art review."""

from hashlib import sha256
import json
from math import dist
from pathlib import Path
import struct

from validate_glb_asset import ELEMENTS, read_glb, require, validate


CLIPS = {"Idle", "Run", "Action", "Hit"}
PILOT = Path("assets_raw/world/harbor/pilot")
CREATURES = {
    "MillstoneBeetle": ("millstone-beetle/creature.glb", 26, {
        "Run": ("hip_1_L", "hip_2_L", "hip_3_L", "hip_1_R", "hip_2_R", "hip_3_R"),
        "Action": ("shell_L", "shell_R", "wing_L", "wing_R"),
    }),
    "MooringHeron": ("mooring-heron/creature.glb", 25, {
        "Action": ("neck_1", "wing_L", "wing_R", "toe_2_L", "toe_2_R"),
    }),
    "Briarback": ("tripo-briarback/briarback.glb", 17, {
        "Run": ("front_hip_L", "front_hip_R", "rear_hip_L", "rear_hip_R"),
        "Action": ("head", "shoulder"),
    }),
    "Skeleton_Minion": ("shore-quality/minion.glb", 16, {
        "Run": ("thigh_L", "thigh_R"),
        "Action": ("arm_R", "forearm_R"),
    }),
}


def audit(root, file, joint_count, expected_motion):
    path = PILOT / file
    report = validate(path, "creature", root)
    data = path.read_bytes()
    document, binary = read_glb(data)
    clips = {clip["name"]: clip for clip in document["animations"]}
    joints = {document["nodes"][i]["name"] for i in document["skins"][0]["joints"]}
    require(len(document["skins"]) == 1 and len(joints) == joint_count, f"{root}: skeleton differs")
    require(set(clips) == CLIPS, f"{root}: expected Idle/Run/Action/Hit")

    def accessor(index):
        spec = document["accessors"][index]
        view = document["bufferViews"][spec["bufferView"]]
        row = struct.Struct("<" + "f" * ELEMENTS[spec["type"]])
        start = view.get("byteOffset", 0) + spec.get("byteOffset", 0)
        stride = view.get("byteStride", row.size)
        require(spec["componentType"] == 5126, f"{root}: expected float animation data")
        return [row.unpack_from(binary, start + i * stride) for i in range(spec["count"])]

    def samples(clip_name, joint, attribute):
        clip = clips[clip_name]
        for channel in clip["channels"]:
            target = channel["target"]
            if document["nodes"][target["node"]]["name"] == joint and target["path"] == attribute:
                sampler = clip["samplers"][channel["sampler"]]
                require(sampler.get("interpolation", "LINEAR") == "LINEAR", f"{root}: expected sampled keys")
                return accessor(sampler["input"]), accessor(sampler["output"])
        raise ValueError(f"{root} {clip_name}: {joint}.{attribute} missing")

    def rotation_delta(reference, value):
        # q and -q encode the same rotation.
        return min(dist(reference, value), dist(reference, tuple(-v for v in value)))

    motion = {}
    for clip, names in expected_motion.items():
        motion[clip] = {}
        for joint in names:
            require(joint in joints, f"{root}: {joint} is not a skin joint")
            _, rotations = samples(clip, joint, "rotation")
            delta = max(rotation_delta(rotations[0], value) for value in rotations)
            require(delta > .03, f"{root} {clip}: {joint} is static")
            motion[clip][joint] = round(delta, 5)

    if root == "MillstoneBeetle":
        poses = {"closed": 0, "halfOpen": 9 / 36, "open": 13 / 36, "reset": 1}
        motion["shellPoses"] = {pose: {} for pose in poses}
        for side in "LR":
            times, rotations = samples("Action", f"shell_{side}", "rotation")
            scale_times, scales = samples("Action", f"wing_{side}", "scale")
            for pose, fraction in poses.items():
                time = times[-1][0] * fraction
                frame = min(range(len(times)), key=lambda i: abs(time - times[i][0]))
                scale_frame = min(range(len(scale_times)), key=lambda i: abs(time - scale_times[i][0]))
                motion["shellPoses"][pose][side] = {
                    "rotationDelta": round(rotation_delta(rotations[0], rotations[frame]), 5),
                    "wingScale": round(max(scales[scale_frame]), 5),
                }
            closed, half, opened, reset = (motion["shellPoses"][pose][side] for pose in poses)
            require(closed["wingScale"] < .2 and reset["wingScale"] < .2
                    and .45 < half["wingScale"] < .9 and opened["wingScale"] > .95,
                    f"{side} wing must fold, extend and refold")
            require(.06 < half["rotationDelta"] < opened["rotationDelta"]
                    and opened["rotationDelta"] > .15 and reset["rotationDelta"] < .01,
                    f"{side} shell must open progressively and return to neutral")
    return {"file": path.as_posix(), "sha256": sha256(data).hexdigest(),
            "joints": len(joints), "clips": sorted(clips), "motion": motion, **report}


if __name__ == "__main__":
    print(json.dumps({root: audit(root, *settings) for root, settings in CREATURES.items()}, indent=2))
