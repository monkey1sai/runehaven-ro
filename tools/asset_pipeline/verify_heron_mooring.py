"""Reimport the exported heron and mooring GLBs and measure both feet against the real cap."""

from hashlib import sha256
import json
from math import cos, sin
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
PILOT = ROOT / "assets_raw/world/harbor/pilot"
PROOF = ROOT / "src/scenes/harbor/model-stage-heron-perch.json"


def babylon_vertex(blender):
    # glTF Y up, then the Babylon loader's left-handed root transform.
    return Vector((-blender.x, blender.z, -blender.y))


def blender_vertex(babylon):
    return Vector((-babylon.x, -babylon.z, babylon.y))


def rotate_y(point, angle):
    x, y, z = point
    return Vector((cos(angle) * x + sin(angle) * z, y, -sin(angle) * x + cos(angle) * z))


def inspect():
    stage = json.loads(PROOF.read_text(encoding="utf-8"))
    mooring = PILOT / "shore-rescue" / (stage["asset"] + ".glb")
    heron = PILOT / "mooring-heron/creature.glb"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(heron))
    scene = bpy.context.scene
    rig = next(obj for obj in scene.objects if obj.type == "ARMATURE")
    body = next(obj for obj in scene.objects if obj.type == "MESH" and obj.vertex_groups)
    bpy.ops.import_scene.gltf(filepath=str(mooring))
    post = bpy.data.objects["Mooring_Posts"]
    action = bpy.data.actions["Action"]
    rig.animation_data.use_nla = False
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    cap = Vector(stage["cap"])
    anchor = Vector(stage["birdLocalContact"])
    angle = stage["relativeHeading"]
    cap_z = cap.y
    inverse_post = post.matrix_world.inverted()
    group_indices = {
        side: {group.index for group in body.vertex_groups if group.name.endswith("_" + side)
               and group.name.startswith(("toe_", "foot_"))}
        for side in ("L", "R")
    }
    foot_indices = {
        side: [vertex.index for vertex in body.data.vertices
               if any(group.group in groups and group.weight > 0.4 for group in vertex.groups)]
        for side, groups in group_indices.items()
    }

    def cap_height(point):
        ray = inverse_post @ Vector((point.x, point.y, cap_z + 0.03))
        hit, contact, _, _ = post.ray_cast(ray, inverse_post.to_3x3() @ Vector((0, 0, -1)), distance=0.045)
        if not hit:
            return None
        return (post.matrix_world @ contact).z

    authored_top = cap_height(blender_vertex(cap))
    assert authored_top is not None and abs(authored_top - cap_z) < 0.001, "Mooring anchor no longer meets the cut timber top"
    samples = {}
    for frame in range(1, stage["actionFrames"]["reset"] + 1):
        scene.frame_set(frame - 1)
        mesh = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        feet = {}
        for side, indices in foot_indices.items():
            distances = []
            for index in indices:
                point = body.matrix_world @ mesh.data.vertices[index].co
                local = cap + rotate_y(babylon_vertex(point) - anchor, angle)
                point_at_post = blender_vertex(local)
                surface = cap_height(point_at_post)
                if surface is not None and abs(surface - cap_z) < 0.001:
                    distances.append(point_at_post.z - surface)
            assert distances, f"Frame {frame}: {side} foot missed the cap"
            feet[side] = min(distances)
        samples[frame] = feet

    phases = {name: samples[frame] for name, frame in stage["actionFrames"].items()}
    for name in ("stand", "probe", "land", "reset"):
        assert max(abs(gap) for gap in phases[name].values()) <= 0.012, f"{name}: missing foot contact"
    assert min(phases["airborne"].values()) > 0.07, "The hop does not lift both feet above the cap"
    min_clearance, min_frame = min((min(feet.values()), frame) for frame, feet in samples.items())
    assert min_clearance >= -0.015, f"Frame {min_frame}: foot penetrated the cap by {-min_clearance:.3f} m"
    return {
        "meshSha256": {str(path.relative_to(ROOT).as_posix()): sha256(path.read_bytes()).hexdigest()
                       for path in (heron, mooring)},
        "capHeightM": round(cap_z, 3),
        "footGapMm": {phase: {side: round(gap * 1000, 2) for side, gap in feet.items()}
                      for phase, feet in phases.items()},
        "minimumGapAcrossActionMm": round(min_clearance * 1000, 2),
        "framesMeasured": len(samples),
    }


if __name__ == "__main__":
    print(json.dumps(inspect(), indent=2))
