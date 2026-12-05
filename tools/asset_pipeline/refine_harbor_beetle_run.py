"""Bake a planted, alternating tripod Run for the shore beetle."""

import argparse
from hashlib import file_digest
import json
from math import pi, sin, sqrt
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_creature import export


SOURCE_SHA = "c701e4cd1a3c15e2a244854f12cc8571147607ccef8ca0cc54a8b6823e51d5d5"
SPEED = 3.65
RUN_FRAMES = 24
RUN_TIME = .25
STANCE_S = RUN_TIME / 2
STANCE_TRAVEL = SPEED * STANCE_S
LIFT_HEIGHT = .073


def leg_segments(bones, suffix):
    return tuple(bones[name + suffix] for name in ("hip", "shin", "tarsus"))


def sole_vertices(mesh, segments):
    groups = {mesh.vertex_groups[segment.name].index for segment in segments}
    candidates = [vertex for vertex in mesh.data.vertices if vertex.co.z <= .06
                  and sum(group.weight for group in vertex.groups if group.group in groups) >= .5]
    floor = min(vertex.co.z for vertex in candidates)
    sole = [vertex.index for vertex in candidates if vertex.co.z <= floor + .012]
    return floor, sole


def target_offset(frame, staggered):
    phase = ((frame - 1) / RUN_FRAMES + .5 * staggered) % 1
    if phase <= .5:
        return STANCE_TRAVEL * (2 * phase - .5), 0
    swing = (phase - .5) * 2
    back_to_front = 1 + swing * (2 + swing * (8 * swing - 12))
    return STANCE_TRAVEL * .5 * back_to_front, LIFT_HEIGHT * sin(pi * swing)


def orient(segment, head, rest_direction, direction, rest_normal, normal):
    def frame(axis, pole):
        forward = axis.normalized()
        flank = pole.normalized()
        return Matrix((flank, forward.cross(flank), forward)).transposed()

    twist = frame(direction, normal) @ frame(rest_direction, rest_normal).transposed()
    matrix = (twist @ segment.bone.matrix_local.to_3x3()).to_4x4()
    matrix.translation = head
    segment.matrix = matrix


def place_leg(segments, contact):
    hip, shin, foot = segments
    first = shin.bone.head_local - hip.bone.head_local
    second = foot.bone.head_local - shin.bone.head_local
    hip_head = hip.head.copy()
    reach = contact - hip_head
    axis = reach.normalized()
    length = min(reach.length, first.length + second.length - .001)
    # Maintain the original outward knee bend as the tarsus travels fore and aft.
    lateral = Vector((1 if first.x > 0 else -1, 0, 0))
    outward = (lateral - axis * lateral.dot(axis)).normalized()
    along = (first.length_squared - second.length_squared + length**2) / (2 * length)
    knee = hip_head + along * axis + sqrt(max(0, first.length_squared - along**2)) * outward
    ankle = hip_head + length * axis
    rest_normal = first.cross(second)
    normal = outward.cross(axis)
    orient(hip, hip_head, first, knee - hip_head, rest_normal, normal)
    bpy.context.view_layer.update()
    orient(shin, knee, second, ankle - knee, rest_normal, normal)
    bpy.context.view_layer.update()
    foot_matrix = foot.bone.matrix_local.copy()
    foot_matrix.translation = ankle
    foot.matrix = foot_matrix
    bpy.context.view_layer.update()


def bake(rig, mesh):
    data = rig.animation_data
    strip = data.nla_tracks["Run"].strips[0]
    curves = strip.action.layers[0].strips[0].channelbag(strip.action_slot).fcurves
    if strip.action_frame_start != 1 or strip.action_frame_end != RUN_FRAMES + 1:
        raise ValueError("Unexpected beetle Run range")
    data.use_nla = False
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    body = rig.pose.bones["body"]
    bpy.context.view_layer.update()
    legs = []
    for sign, side in ((-1, "L"), (1, "R")):
        for index in range(1, 4):
            segments = leg_segments(rig.pose.bones, f"_{index}_{side}")
            floor, sole = sole_vertices(mesh, segments)
            hip, _, foot = segments
            center = foot.bone.head_local.copy()
            center.x -= sign * .064
            center.y = (center.y + hip.bone.head_local.y) / 2
            center.z += .005 - floor
            toes = {mesh.vertex_groups[bone.name].index for bone in segments[1:]}
            toe_weight = sum(group.weight for i in sole for group in mesh.data.vertices[i].groups
                             if group.group in toes) / len(sole)
            legs.append((segments, sole, center, toe_weight, (index + (side == "R")) % 2 == 0))

    tracks = {(body.name, "location"): []}
    tracks.update({(bone.name, "rotation_quaternion"): [] for segments, *_ in legs for bone in segments})
    tracks.update({(segments[1].name, "location"): [] for segments, *_ in legs})
    for frame in range(1, RUN_FRAMES + 1):
        body.location = body.bone.matrix_local.to_3x3().inverted() @ Vector((0, 0, -.117))
        bpy.context.view_layer.update()
        for segments, sole, center, toe_weight, staggered in legs:
            fore_aft, lift = target_offset(frame, staggered)
            ankle = center + Vector((0, fore_aft, lift))
            expected = Vector((0, fore_aft, .005 + lift))
            rest_center = sum((mesh.data.vertices[i].co for i in sole), Vector()) / len(sole)
            expected.x = rest_center.x + center.x - segments[-1].bone.head_local.x
            expected.y += rest_center.y + center.y - segments[-1].bone.head_local.y
            for attempt in range(6):
                place_leg(segments, ankle)
                skinned = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices
                actual = sum((skinned[i].co for i in sole), Vector()) / len(sole)
                actual.z = min(skinned[i].co.z for i in sole)
                delta = expected - actual
                if delta.length < .002 or attempt == 5:
                    break
                ankle += delta * .70
                ankle.z = min(ankle.z, segments[0].head.z - .085)
            # A small distal correction accounts for the rear toes' shared body weights.
            shin = segments[1]
            correction = delta / toe_weight
            vertical = correction.z
            correction.z = 0
            if correction.length > .055:
                correction = correction.normalized() * .055
            correction.z = min(.105, max(-.045, vertical))
            matrix = shin.matrix.copy()
            matrix.translation += correction
            shin.matrix = matrix
            bpy.context.view_layer.update()
            tracks[(shin.name, "location")].append(tuple(shin.location))
            for bone in segments:
                values = tracks[(bone.name, "rotation_quaternion")]
                rotation = bone.rotation_quaternion.copy()
                rotation.make_compatible(Quaternion(values[-1]) if values else Quaternion())
                values.append(tuple(rotation))
        tracks[(body.name, "location")].append(tuple(body.location))

    for (bone_name, attribute), values in tracks.items():
        if attribute == "rotation_quaternion" and Quaternion(values[-1]).dot(Quaternion(values[0])) < 0:
            raise ValueError(f"Quaternion sign discontinuity across the stride seam: {bone_name}")
        for component in range(len(values[0])):
            curve = curves.find(f'pose.bones["{bone_name}"].{attribute}', index=component)
            curve.keyframe_points.clear()
            curve.keyframe_points.add(RUN_FRAMES + 1)
            for frame, point in enumerate(curve.keyframe_points):
                point.co = (frame + 1, values[frame % RUN_FRAMES][component])
                point.interpolation = "LINEAR"
            curve.update()
    data.use_nla = True
    bpy.context.scene.frame_set(1)


def retime_run(path):
    """Keep the editable stride spacious and pack its 24 samples in the game stride time."""
    raw = path.read_bytes()
    json_size, = struct.unpack_from("<I", raw, 12)
    document = json.loads(raw[20:20 + json_size])
    binary = bytearray(raw[28 + json_size:])
    run, = (clip for clip in document["animations"] if clip["name"] == "Run")
    run_times = {sample["input"] for sample in run["samplers"]}
    other_times = {sample["input"] for clip in document["animations"] if clip != run for sample in clip["samplers"]}
    if run_times & other_times:
        raise ValueError("Run timestamps must have dedicated accessors")
    for index in run_times:
        accessor = document["accessors"][index]
        view = document["bufferViews"][accessor["bufferView"]]
        count = accessor["count"]
        assert accessor["type"] == "SCALAR" and accessor["componentType"] == 5126 and "byteStride" not in view
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        times = struct.unpack_from(f"<{count}f", binary, offset)
        duration = times[-1]
        assert times[0] == 0 and duration > RUN_TIME
        struct.pack_into(f"<{count}f", binary, offset, *(value * RUN_TIME / duration for value in times))
        accessor["max"] = [RUN_TIME]
    encoded = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    encoded += b" " * (-len(encoded) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, len(encoded) + len(binary) + 28, len(encoded), b"JSON")
    path.write_bytes(header + encoded + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    with args.source.open("rb") as source:
        if file_digest(source, "sha256").hexdigest() != SOURCE_SHA:
            raise ValueError("Supply the 4901dc05 candidate's editable Blender source")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    root = bpy.data.objects["MillstoneBeetle"]
    rig, = (obj for obj in root.children_recursive if obj.type == "ARMATURE")
    bake(rig, bpy.data.objects["Tripo_Surface"])
    export(root, output)
    retime_run(output / "creature.glb")


if __name__ == "__main__":
    main()
