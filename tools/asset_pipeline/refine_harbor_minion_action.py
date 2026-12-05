"""Refine the skinned harbor skeleton's in-place sword stroke in Blender."""

from argparse import ArgumentParser
from hashlib import sha256
from math import sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_creatures import key


SOURCE_SHA = "2aa2ec8091c49369e36f25714c0447fa506491b943c3b53e2e902041d83315ae"
# Frame, pelvis offset, chest angles, sword hand target, blade direction,
# and lead ankle offset. The right ankle remains planted. Forward is -Y.
BEATS = [
    (1, (0, 0, 0), (0, 0, 0), (.353, -.07, .754), (.079, -.044, .432), (0, 0, 0)),
    (5, (.03, .014, -.033), (-5, 1, -11), (.47, .084, .99), (.13, .30, .30), (-.035, -.09, .065)),
    (9, (.058, .037, -.060), (-10, 5, -25), (.49, .18, 1.20), (.15, .42, .28), (-.065, -.213, 0)),
    (12, (.031, -.038, -.062), (1, 0, -18), (.48, -.055, 1.24), (.20, -.12, .25), (-.065, -.213, 0)),
    (14, (-.038, -.142, -.052), (13, -8, -26), (.34, -.433, .987), (.13, -.43, -.24), (-.065, -.213, 0)),
    (17, (-.059, -.164, -.075), (15, -7, -32), (.26, -.43, .831), (.16, -.30, -.34), (-.065, -.213, 0)),
    (21, (-.056, -.118, -.062), (8, -5, -17), (.44, -.29, .795), (.28, -.15, -.03), (-.065, -.213, 0)),
    (25, (-.018, -.048, -.027), (4, -2, -7), (.44, -.139, .775), (.19, -.05, .27), (-.03, -.095, .05)),
    (30, (0, 0, 0), (0, 0, 0), (.353, -.07, .754), (.079, -.044, .432), (0, 0, 0)),
]


def aim(bone, rest_direction, direction):
    """Rotate the bone toward an armature-space direction without moving its joint."""
    basis = bone.bone.matrix_local.to_3x3().inverted()
    current = bone.matrix.to_3x3() @ basis @ rest_direction
    change = current.rotation_difference(direction).to_matrix().to_4x4()
    pose = change @ bone.matrix
    pose.translation = bone.head
    bone.matrix = pose
    bpy.context.view_layer.update()


def reach(bones, first, second, end, target, pole):
    upper, lower, joint = (bones[name] for name in (first, second, end))
    proximal = lower.bone.head_local - upper.bone.head_local
    distal = joint.bone.head_local - lower.bone.head_local
    origin = upper.head.copy()
    axis = (target - origin).normalized()
    distance = min((target - origin).length, proximal.length + distal.length - .002)
    along = (proximal.length_squared + distance**2 - distal.length_squared) / (2 * distance)
    side = (pole - axis * pole.dot(axis)).normalized()
    elbow = origin + axis * along + side * sqrt(max(0, proximal.length_squared - along**2))
    aim(upper, proximal, elbow - origin)
    aim(lower, distal, origin + axis * distance - elbow)


def author_action(scene, rig, action, slot):
    data = rig.animation_data
    bones = rig.pose.bones
    data.use_nla = False
    data.action = action
    data.action_slot = slot
    scene.frame_set(1)
    first = {bone.name: bone.matrix_basis.copy() for bone in bones}
    floor = bones['body'].matrix.translation.z - bones['body'].bone.head_local.z
    blade = Vector((.079, -.044, .432))
    foot_floor = {side: bones['foot_' + side].head.copy() for side in 'LR'}
    rest_elbow = (bones['forearm_R'].head - bones['arm_R'].head).normalized()

    for left, right in zip(BEATS, BEATS[1:]):
        for frame in range(max(2, left[0]), right[0]):
            scene.frame_set(frame)
            t = (frame - left[0]) / (right[0] - left[0])
            t = t * t * (3 - 2 * t)
            pelvis, ribs, hand, edge, lead_foot = [Vector(a).lerp(Vector(b), t)
                                                  for a, b in zip(left[1:], right[1:], strict=True)]
            for bone in bones:
                bone.matrix_basis = first[bone.name]
            # Keep the gaze on the target, and let the free arm counterbalance the swing.
            counter = abs(pelvis.y) / .164
            blend = min((frame - 1) / 6, (30 - frame) / 7, 1)
            key(rig, frame, {'ribs': ribs, 'skull': (-ribs.x * .58, blend, -ribs.z * .62),
                             'arm_L': (16 * counter, -22 * blend, 13 * blend),
                             'forearm_L': (-22 * blend - 15 * counter, 0, -10 * blend),
                             'jaw': (counter * 11, 0, 0)}, (pelvis.x, pelvis.y, pelvis.z + floor))
            bpy.context.view_layer.update()
            for side, offset in zip('LR', (lead_foot, Vector((0, 0, 0))), strict=True):
                ankle = foot_floor[side] + offset
                reach(bones, 'thigh_' + side, 'shin_' + side, 'foot_' + side, ankle, Vector((0, -1, 0)))
                foot = bones['foot_' + side]
                foot_pose = foot.bone.matrix_local.copy()
                foot_pose.translation = foot.head
                foot.matrix = foot_pose
                bpy.context.view_layer.update()
            elbow_pole = rest_elbow.lerp(Vector((.85, .25, -.5)), blend)
            reach(bones, 'arm_R', 'forearm_R', 'hand_R', hand, elbow_pole)
            aim(bones['hand_R'], blade, edge)
            for bone in bones:
                bone.keyframe_insert('rotation_quaternion', frame=frame, group=bone.name)
                bone.keyframe_insert('location', frame=frame, group=bone.name)
    # Keep exactly the original opening and closing poses and frame range.
    assert tuple(action.frame_range) == (1, 30), action.frame_range
    data.action = None
    data.use_nla = True
    scene.frame_set(1)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    source = args.source.resolve(strict=True)
    if sha256(source.read_bytes()).hexdigest() != SOURCE_SHA:
        raise ValueError('Use the original skinned shore-quality skeleton-minion.blend')
    output = args.output.resolve()
    if {'assets_raw', 'public'}.intersection(output.parts):
        raise ValueError('Use a candidate output outside the source and runtime assets')
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    root = bpy.data.objects['Skeleton_Minion']
    rig = next(obj for obj in root.children if obj.type == 'ARMATURE')
    strip, = rig.animation_data.nla_tracks['Action'].strips
    author_action(bpy.context.scene, rig, strip.action, strip.action_slot)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / 'skeleton-minion.blend'), compress=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (root, *root.children_recursive):
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(filepath=str(output / 'minion.glb'), use_selection=True,
                              export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_animations=True, export_animation_mode='NLA_TRACKS',
                              export_anim_slide_to_zero=True, export_frame_range=False,
                              export_cameras=False, export_lights=False)


if __name__ == '__main__':
    main()
