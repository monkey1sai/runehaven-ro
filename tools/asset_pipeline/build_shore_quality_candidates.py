"""Build isolated Blender candidates from the harbor's editable art files."""

from pathlib import Path
from argparse import ArgumentParser
import sys

import bpy
from mathutils import Vector

options = {"export_format": "GLB", "export_vertex_color": "ACTIVE", "export_all_vertex_colors": False}


def open_master(path):
    bpy.ops.wm.open_mainfile(filepath=str(path))
    bpy.context.preferences.filepaths.save_version = 0


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def save(name):
    bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{name}.blend"), compress=True)


def export(name, objects=None, animated=False):
    if objects:
        select(objects)
    bpy.ops.export_scene.gltf(
        filepath=str(out / f"{name}.glb"), use_selection=bool(objects),
        export_animations=animated, export_animation_mode="NLA_TRACKS",
        export_anim_slide_to_zero=True, export_frame_range=False,
        export_cameras=False, export_lights=False, **options,
    )


def principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def new_pbr(name, rgb, roughness, emission=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb, 1)
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
    bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def stage_minion(source):
    open_master(source / "creatures.blend")
    root = bpy.data.objects["Skeleton_Minion"]
    rig = next(o for o in root.children if o.type == "ARMATURE")
    parts = [obj for obj in root.children_recursive if obj.type == "MESH"]
    retain = {root, rig, *parts}
    for obj in list(bpy.context.scene.objects):
        if obj not in retain:
            bpy.data.objects.remove(obj, do_unlink=True)
    palette = new_pbr("Minion | painted bone, steel and livery", (1, 1, 1), .72)
    tint = palette.node_tree.nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "Paint"
    palette.node_tree.links.new(tint.outputs["Color"], principled(palette).inputs["Base Color"])
    eyes = new_pbr("Minion | violet soul glow", (.32, .045, .72), .34, .7)

    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    for part in parts:
        bone = part.parent_bone
        assert part.parent == rig and bone in rig.data.bones
        world = part.matrix_world.copy()
        part.parent_type = "OBJECT"
        part.matrix_parent_inverse.identity()
        part.matrix_world = world
        select([part])
        for modifier in list(part.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        paint = part.data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for face in part.data.polygons:
            original = part.data.materials[face.material_index]
            rgb = tuple(principled(original).inputs["Base Color"].default_value)
            soul = original.name.startswith("Violet soul sparks")
            face.material_index = 1 if soul else 0
            for loop in face.loop_indices:
                paint.data[loop].color = (1, 1, 1, 1) if soul else rgb
        palette_indices = [face.material_index for face in part.data.polygons]
        part.data.materials.clear()
        part.data.materials.append(palette)
        part.data.materials.append(eyes)
        for face, index in zip(part.data.polygons, palette_indices, strict=True):
            face.material_index = index
        group = part.vertex_groups.new(name=bone)
        group.add(list(range(len(part.data.vertices))), 1, "REPLACE")

    select(parts)
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = "SM_Skeleton_Minion_Skinned"
    body.data.color_attributes.active_color_name = "Paint"
    skin = body.modifiers.new("Skeleton joint weights", "ARMATURE")
    skin.object = rig
    rig.data.pose_position = "POSE"
    bpy.context.scene.frame_set(1)
    assert all(len(v.groups) == 1 for v in body.data.vertices)
    save("skeleton-minion")
    export("minion", [root, rig, body], animated=True)


def stage_mace(holy):
    open_master(holy)
    alternate = bpy.data.objects["Gear_alternate"]
    mesh, = [obj for obj in alternate.children if obj.type == "MESH"]
    select([mesh])
    # The assembled weapon is authored along its highest-span axis from the hand.
    verts = [v.co for v in mesh.data.vertices]
    extents = [max(v[i] for v in verts) - min(v[i] for v in verts) for i in range(3)]
    axis = max(range(3), key=extents.__getitem__)
    lo = min(v[axis] for v in verts)
    hi = max(v[axis] for v in verts)
    # The original generated crown occupies the tall end, away from the grip.
    group = mesh.vertex_groups.new(name="Crown silhouette reduction")
    group.add([v.index for v in mesh.data.vertices if v.co[axis] > lo + (hi - lo) * .59], 1, "REPLACE")
    decimate = mesh.modifiers.new("Mace crown | retain its grip and haft", "DECIMATE")
    decimate.ratio = .66
    decimate.vertex_group = group.name
    decimate.vertex_group_factor = 2
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    for item in list(mesh.vertex_groups):
        if item.name == "Crown silhouette reduction":
            mesh.vertex_groups.remove(item)
    mesh.data.calc_loop_triangles()
    assert len(mesh.data.loop_triangles) <= 2500, len(mesh.data.loop_triangles)

    save("paladin")
    for obj in alternate.children:
        obj.hide_set(False)
    rig = next(obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE")
    for track in rig.animation_data.nla_tracks:
        track.mute = False
    export("paladin", animated=True)

    # An isolated copy has its attachment at the weapon origin for its own budget check.
    for obj in list(bpy.context.scene.objects):
        if obj not in (alternate, mesh):
            bpy.data.objects.remove(obj, do_unlink=True)
    alternate.parent = None
    alternate.matrix_world.identity()
    alternate.name = "Grip_R"
    save("morninglight-mace")
    export("morninglight-mace", [alternate, mesh])


def stage_fx(source):
    open_master(source / "mill-effects.blend")
    names = {
        "axe-sweep": "FX_Axe_Sweep", "bone-spear": "FX_Bone_Spear",
        "holy-strike": "FX_Holy_Strike", "wrath": "FX_Wrath",
    }
    roots = {name: bpy.data.objects[node] for name, node in names.items()}
    retain = {obj for root in roots.values() for obj in (root, *root.children_recursive)}
    for obj in list(bpy.context.scene.objects):
        if obj not in retain:
            bpy.data.objects.remove(obj, do_unlink=True)
    for mat in {mat for obj in retain if obj.type == "MESH" for mat in obj.data.materials}:
        inputs = principled(mat).inputs
        level = inputs["Emission Strength"]
        color = inputs["Emission Color"].default_value
        if max(color[:3]) * level.default_value > 1:
            level.default_value = .998 / max(color[:3])
    save("skill-materials")
    for name, root in roots.items():
        root.location = Vector((0, 0, 0))
        export(name, [root, *root.children_recursive])


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="harbor folder containing the hydrated original masters")
    parser.add_argument("--paladin", type=Path, required=True, help="hydrated Tripo paladin .blend candidate")
    parser.add_argument("--out", type=Path, required=True, help="new output folder")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = args.out.resolve()
    out.mkdir(parents=True)
    stage_minion(args.source.resolve())
    stage_mace(args.paladin.resolve())
    stage_fx(args.source.resolve())
