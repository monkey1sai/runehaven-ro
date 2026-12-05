"""Build the pilot's skinned barbarian from its editable Blender base. Run with Blender."""
from math import radians
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, RUNTIME
from build_harbor_heroes import animation_clips


PILOT = SOURCE / "pilot" / "barbarian"
CLIP_ROLES = {"Torso": "body", "Head": "head"}
for side in ("R", "L"):
    for joint, role in (("Shoulder", "arm"), ("Elbow", "fore"), ("Grip", "grip"),
                        ("Hip", "thigh"), ("Knee", "shin"), ("Boot", "foot")):
        CLIP_ROLES[f"{joint}_{side}"] = role + side


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def prepare_body(body):
    activate(body)
    # Curl only the right fingertips around the existing shaft, retaining the painted UVs.
    for vertex in body.data.vertices:
        x, y, z = vertex.co
        if x >= -.54 or z >= .87:
            continue
        knuckle = .818 - .31 * (y + .072)
        curl = (1 - ramp(z, knuckle - .106, knuckle)) * ramp(-x, .59, .65)
        pivot = Vector((-.654, y, knuckle))
        vertex.co = pivot + Matrix.Rotation(radians(-87 * curl), 3, "Y") @ (vertex.co - pivot)
    decimate = body.modifiers.new("Preserve painted silhouette", "DECIMATE")
    decimate.ratio = 0.49
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    body.name = "Barbarian_Body"
    mat = body.data.materials[0]
    mat.name = "Painted hide and skin"
    for node in mat.node_tree.nodes:
        if node.type != "TEX_IMAGE":
            continue
        image = node.image
        image.scale(1024, 1024)
        # Emphasize painted edges on the face, pauldrons and patched hides after resizing.
        if image.name.startswith("Color_") or image.name.startswith("ORM_"):
            rgba = np.empty(1024 * 1024 * 4, np.float32)
            image.pixels.foreach_get(rgba)
            pixels = rgba.reshape(1024, 1024, 4)
            if image.name.startswith("Color_"):
                rgb = pixels[:, :, :3]
                padded = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode="edge")
                neighbors = (padded[:-2, 1:-1] + padded[2:, 1:-1] +
                             padded[1:-1, :-2] + padded[1:-1, 2:]) * 0.25
                rgb[:] = np.clip(rgb + 0.28 * (rgb - neighbors), 0, 1)
            else:
                pixels[:, :, 1] = np.maximum(pixels[:, :, 1], 0.54)
            image.pixels.foreach_set(rgba)
            image.update()
        image.pack()


def joint_layout():
    # Fitted in metres against the approved, grounded 1.95 m A-pose.
    bones = {"Pelvis": ((0, .025, .84), (0, .025, 1.0), None),
             "Torso": ((0, .025, 1.0), (0, .05, 1.61), "Pelvis"),
             "Head": ((0, .05, 1.61), (0, .08, 1.94), "Torso")}
    for side, sign in (("R", -1), ("L", 1)):
        for names, points, parent in (
            (("Shoulder", "Elbow", "Grip"), ((.30, .03, 1.52), (.49, .015, 1.18),
                                             (.637, -.077, .83), (.66, -.085, .72)), "Torso"),
            (("Hip", "Knee", "Boot"), ((.16, .025, .91), (.205, .015, .50),
                                       (.245, .025, .16), (.265, -.14, .055)), "Pelvis")):
            for i, name in enumerate(names):
                label = f"{name}_{side}"
                head, tail = [(x * sign, y, z) for x, y, z in points[i:i + 2]]
                bones[label] = (head, tail, parent)
                parent = label
    return bones


def make_rig(body, layout=None):
    root = bpy.data.objects.new("Root_Hero", None)
    bpy.context.collection.objects.link(root)
    rig = bpy.data.objects.new("Harbor_Humanoid", bpy.data.armatures.new("Harbor_Humanoid"))
    bpy.context.collection.objects.link(rig)
    rig.parent = root
    activate(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail, parent) in (joint_layout() if layout is None else layout).items():
        bone = rig.data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = rig
    modifier = body.modifiers.new("Harbor humanoid skin", "ARMATURE")
    modifier.object = rig
    return rig


def ramp(value, low, high):
    t = max(0, min(1, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def skin_body(body, rig):
    groups = {bone.name: body.vertex_groups.new(name=bone.name) for bone in rig.data.bones}
    for vertex in body.data.vertices:
        x, _, z = vertex.co
        side = "R" if x < 0 else "L"
        width = abs(x)
        # Distinguish arms from skirt and chest before blending neighboring limb joints.
        outer_chest = .44 - .22 * ramp(z, 1.0, 1.55) + .07 * ramp(z, 1.55, 1.73)
        arm = ramp(width, outer_chest - .026, outer_chest + .063) * ramp(z, .6, .7)
        hand = 1 - ramp(z, .84, .94)
        upper_arm = ramp(z, 1.12, 1.26)
        weights = {f"Grip_{side}": arm * hand,
                   f"Elbow_{side}": arm * (1 - hand - upper_arm),
                   f"Shoulder_{side}": arm * upper_arm}
        trunk = 1 - arm
        head = ramp(z, 1.59, 1.73) * (1 - ramp(width, .13, .225))
        leg = 1 - ramp(z, .76, 1.0)
        shin = 1 - ramp(z, .43, .575)
        foot = 1 - ramp(z, .125, .215)
        # Both thighs influence the central skirt hem without coupling the boots.
        left = ramp(x, -.065, .065) if z > .49 else float(x > 0)
        for part, split in (("L", left), ("R", 1 - left)):
            mass = trunk * leg * split
            weights[f"Hip_{part}"] = mass * (1 - shin)
            weights[f"Knee_{part}"] = mass * (shin - foot)
            weights[f"Boot_{part}"] = mass * foot
        spine = ramp(z, .88, 1.14)
        weights["Pelvis"] = trunk * (1 - leg) * (1 - spine)
        weights["Torso"] = trunk * (1 - leg) * spine * (1 - head)
        weights["Head"] = trunk * head
        strongest = sorted(((w, n) for n, w in weights.items() if w > .0001),
                           reverse=True)[:4]
        total = sum(w for w, _ in strongest)
        for weight, name in strongest:
            groups[name].add([vertex.index], weight / total, "REPLACE")


def copy_axes(rig):
    # Import the original published axes, retaining the original blade, straps and rivets.
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(RUNTIME / "heroes" / "barbarian.glb"))
    imported = set(bpy.data.objects) - before
    scene = bpy.context.scene
    scene.frame_set(1)
    gear_material = bpy.data.materials.new("Forged iron and leather")
    gear_material.use_nodes = True
    shader = next(n for n in gear_material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Metallic"].default_value = .45
    shader.inputs["Roughness"].default_value = .58
    for gear_name in ("Gear_primary", "Gear_alternate"):
        donor = next(o for o in imported if o.name == gear_name)
        mesh_obj, = [child for child in donor.children if child.type == "MESH"]
        mesh = mesh_obj.data.copy()
        mesh.transform(donor.matrix_world.inverted() @ mesh_obj.matrix_world)
        colors = mesh.color_attributes.new(name="ForgeColor", type="BYTE_COLOR", domain="CORNER")
        mesh.color_attributes.active_color = colors
        for polygon in mesh.polygons:
            mat = mesh.materials[polygon.material_index]
            bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            color = bsdf.inputs["Base Color"].default_value
            for loop in polygon.loop_indices:
                colors.data[loop].color = color
            polygon.material_index = 0
        mesh.materials.clear()
        mesh.materials.append(gear_material)
        donor.name = "Source_" + gear_name
        gear = bpy.data.objects.new(gear_name, None)
        bpy.context.collection.objects.link(gear)
        gear.parent = rig
        gear.parent_type = "BONE"
        gear.parent_bone = "Grip_R"
        # The socket is inside the curled palm. Tilt the head forward, clear of the forearm.
        grip = rig.data.bones["Grip_R"]
        rest_parent = grip.matrix_local @ Matrix.Translation((0, grip.length, 0))
        socket = Matrix.Translation((-.627, -.079, .779)) @ Matrix.Rotation(radians(72), 4, "X")
        gear.matrix_basis = rest_parent.inverted() @ socket
        axe = bpy.data.objects.new("Ember axe" if gear_name.endswith("alternate") else "Iron axe", mesh)
        bpy.context.collection.objects.link(axe)
        axe.parent = gear
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    # Reclaim imported actor materials and animation data before saving the editable master.
    bpy.data.orphans_purge(do_recursive=True)


def fit_run_height(rig, body, frames):
    """Keep the new boots close to the road, allowing up to 2 cm of flight."""
    scene = bpy.context.scene
    deps = bpy.context.evaluated_depsgraph_get()
    pelvis = rig.pose.bones["Pelvis"]
    local_up = pelvis.bone.matrix_local.to_quaternion().inverted() @ Vector((0, 0, 1))
    offsets = []
    for frame in frames:
        scene.frame_set(frame)
        posed = body.evaluated_get(deps)
        floor = min(v.co.z for v in posed.data.vertices)
        offsets.append(min(0.0, 0.02 - floor))
    for frame, offset in zip(frames, offsets):
        pelvis.location = local_up * offset
        pelvis.keyframe_insert(data_path="location", frame=frame, group="Pelvis")
    pelvis.location = (0, 0, 0)


def animate(rig, body, kind="barbarian", clips=None, fit_floor=fit_run_height, floor_clips=("Run",)):
    data = rig.animation_data_create()
    for clip, keys in (animation_clips(kind) if clips is None else clips).items():
        for frame, pose in keys:
            for bone_name, role in CLIP_ROLES.items():
                bone = rig.pose.bones[bone_name]
                # The original animated empties had rest axes aligned to Blender world.
                rest = bone.bone.matrix_local.to_quaternion()
                rotation = Euler(tuple(radians(v) for v in pose.get(role, (0, 0, 0)))).to_quaternion()
                local = rest.inverted() @ rotation @ rest
                local.make_compatible(bone.rotation_quaternion)
                bone.rotation_quaternion = local
                bone.keyframe_insert(data_path="rotation_quaternion", frame=frame, group=bone_name)
        if clip in floor_clips:
            fit_floor(rig, body, range(keys[0][0], keys[-1][0] + 1))
        action, slot = data.action, data.action_slot
        action.name = kind.title() + "_" + clip
        data.action = None
        track = data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 1, action)
        strip.action_slot = slot
        strip.extrapolation = "NOTHING"
        track.mute = True
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    return data.nla_tracks


def build():
    bpy.ops.wm.open_mainfile(filepath=str(PILOT / "barbarian-base.blend"))
    scene = bpy.context.scene
    # The existing Harbor attack reaches its contact pose at frame 15 and resolves at 480 ms.
    scene.render.fps = 30
    bpy.context.preferences.filepaths.save_version = 0
    body = bpy.data.objects["Barbarian_Tripo_Base"]
    prepare_body(body)
    rig = make_rig(body)
    skin_body(body, rig)
    copy_axes(rig)
    tracks = animate(rig, body)
    scene.frame_set(1)
    activate(body)
    # Save a clean idle pose in the master. Both loadouts must be present in the GLB.
    tracks["Idle"].mute = False
    alternate = bpy.data.objects["Gear_alternate"]
    for obj in alternate.children:
        obj.hide_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(PILOT / "barbarian-game.blend"))
    for obj in alternate.children:
        obj.hide_set(False)
    for track in tracks:
        track.mute = False
    bpy.ops.export_scene.gltf(filepath=str(RUNTIME / "heroes" / "barbarian-tripo.glb"),
                              export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)


if __name__ == "__main__":
    build()
