"""Fit the reduced Tripo Briarback mesh to the harbor's creature animation contract."""
from argparse import ArgumentParser
from math import pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_creatures import briarback_poses, key, skeleton


def smooth(value, low, high):
    t = min(1, max(0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def fit_mesh(mesh):
    # The Tripo base faces +X. The game's editable model faces Blender -Y.
    mesh.data.transform(Matrix.Rotation(-pi / 2, 4, "Z") @ mesh.matrix_world)
    mesh.parent = None
    mesh.matrix_world = Matrix.Identity(4)
    vertices = mesh.data.vertices
    zmin = min(v.co.z for v in vertices)
    zmax = max(v.co.z for v in vertices)
    xmid = (min(v.co.x for v in vertices) + max(v.co.x for v in vertices)) / 2
    scale = 1.29 / (zmax - zmin)
    for v in vertices:
        x, y, z = (v.co - Vector((xmid, 0, zmin))) * scale
        side = -1 if x < 0 else 1
        forward = y < 0
        limb_center = (-.25 if side < 0 else -.19) if forward else (.43 if side < 0 else .61)
        in_leg = (1 - smooth(z, .24, .50)) * smooth(abs(x), .025, .09)
        in_leg *= 1 - smooth(abs(y - limb_center), .115, .23)
        if in_leg:
            # The two pairs of hooves end at the same fore/aft stance landmarks.
            stride_correction = -.032 * side if forward else -.095 * side
            y += in_leg * (stride_correction + .06 * (y - limb_center))
            x += in_leg * .10 * (x - side * .146)
        shoulder = smooth(z, .55, .8) * (1 - smooth(z, .91, 1.11))
        shoulder *= (1 - smooth(abs(y + .26), .11, .33)) * smooth(abs(x), .06, .22)
        x *= 1 + .054 * shoulder
        v.co = (x, y, z)
    mesh.data.update()


def matte_hide(mesh):
    mat, = mesh.data.materials
    mat.name = "Painted fur, moss bark and amber"
    nodes = mat.node_tree.nodes
    orm = next(node.image for node in nodes if node.type == "TEX_IMAGE" and node.image.name.startswith("ORM_"))
    pixels = np.empty(orm.size[0] * orm.size[1] * 4, np.float32)
    orm.pixels.foreach_get(pixels)
    rgba = pixels.reshape(-1, 4)
    rgba[:, 1] = np.maximum(rgba[:, 1], .7)
    rgba[:, 2] *= .16
    orm.pixels.foreach_set(pixels)
    orm.update()
    orm.pack()
    next(node for node in nodes if node.type == "NORMAL_MAP").inputs["Strength"].default_value = .76


def joints():
    landmarks = [
        ("body", None, (0, .16, .67)),
        ("shoulder", "body", (0, -.23, .70)),
        ("head", "shoulder", (0, -.46, .61)),
        ("jaw", "head", (0, -.61, .44)),
        ("tail", "body", (0, .67, .61)),
    ]
    for side, sign in (("L", -1), ("R", 1)):
        for pair, parent, hip, knee, hoof in (
            ("front", "shoulder", (sign*.164, -.255, .56), (sign*.15, -.218, .24), (sign*.147, -.249, .10)),
            ("rear", "body", (sign*.18, .488, .56), (sign*.15, .528, .25), (sign*.147, .511, .10)),
        ):
            upper, shin = f"{pair}_hip_{side}", f"{pair}_shin_{side}"
            landmarks.extend(((upper, parent, hip), (shin, upper, knee), (f"{pair}_hoof_{side}", shin, hoof)))
    return landmarks


def skin_mesh(mesh, root, rig):
    mesh.name = "SM_Briarback_Skinned"
    mesh.parent = rig
    groups = {bone.name: mesh.vertex_groups.new(name=bone.name) for bone in rig.data.bones}
    contacts = {f"{pair}_{side}": [] for pair in ("front", "rear") for side in ("L", "R")}
    for vertex in mesh.data.vertices:
        x, y, z = vertex.co
        side = "L" if x < 0 else "R"
        pair, center = ("front", -.25) if y < .10 else ("rear", .51)
        if z <= .025:
            contacts[f"{pair}_{side}"].append(vertex.index)
        leg = (1 - smooth(z, .31, .58)) * (1 - smooth(abs(y - center), .14, .30))
        leg *= smooth(abs(x), .025, .11)
        hoof = 1 - smooth(z, .095, .18)
        shin = 1 - smooth(z, .235, .39)
        head = (1 - smooth(y, -.52, -.34)) * (1 - smooth(z, .71, .87))
        jaw = (1 - smooth(z, .38, .49)) * (1 - smooth(y, -.57, -.46)) * .27
        shoulder = (1 - smooth(y, -.17, .19)) * (1 - head)
        tail = smooth(y, .65, .82) * smooth(z, .34, .53) * (1 - smooth(z, .67, .79))
        weights = {
            f"{pair}_hoof_{side}": leg * hoof,
            f"{pair}_shin_{side}": leg * (1 - hoof) * shin,
            f"{pair}_hip_{side}": leg * (1 - shin),
            "jaw": (1 - leg) * head * jaw,
            "head": (1 - leg) * head * (1 - jaw),
            "shoulder": (1 - leg) * shoulder,
            "tail": (1 - leg) * tail,
            "body": (1 - leg) * (1 - head - shoulder) * (1 - tail),
        }
        largest = sorted(((name, w) for name, w in weights.items() if w > .002),
                         key=lambda pair: pair[1], reverse=True)[:4]
        total = sum(weight for _, weight in largest)
        for name, weight in largest:
            groups[name].add([vertex.index], weight / total, "REPLACE")

    assert all(len(indices) >= 4 for indices in contacts.values()), contacts
    skin = mesh.modifiers.new("Four-foot weight skin", "ARMATURE")
    skin.object = rig
    armature_weights = [tuple(g.weight for g in v.groups) for v in mesh.data.vertices]
    assert all(1 <= len(w) <= 4 and abs(sum(w) - 1) < .0001 for w in armature_weights)
    assert rig.parent == root
    return contacts


def animate(mesh, rig, contacts):
    scene = bpy.context.scene
    scene.render.fps = 30
    body = rig.pose.bones["body"]
    up = body.bone.matrix_local.to_3x3().inverted() @ Vector((0, 0, 1))
    contact_ids = [i for indices in contacts.values() for i in indices]
    data = rig.animation_data_create()
    first_in_nla = 1
    for clip, poses in briarback_poses().items():
        action = bpy.data.actions.new(f"Briarback | {clip}")
        data.use_nla = False
        data.action = action
        for frame, rotations, shift in poses:
            # The skinned flanks need a smaller stride than the legacy rigid pieces.
            if clip == "Run":
                rotations = {bone: tuple(a * (.82 if "hip" in bone or "shin" in bone else 1) for a in angles)
                             for bone, angles in rotations.items()}
            key(rig, frame, rotations, shift)
        contact_samples = []
        for frame in range(1, poses[-1][0] + 1):
            scene.frame_set(frame)
            evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
            low = min((evaluated.matrix_world @ evaluated.data.vertices[i].co).z for i in contact_ids)
            lift = .027 * sin(pi * (frame - 1) / 6) ** 2 if clip == "Run" else 0
            contact_samples.append((frame, body.location.copy() + up * (lift - low)))
        for frame, location in contact_samples:
            body.location = location
            body.keyframe_insert("location", frame=frame, group=body.name)
        data.action = None
        data.use_nla = True
        track = data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, first_in_nla, action).extrapolation = "NOTHING"
        first_in_nla += poses[-1][0] + 10
    scene.frame_end = first_in_nla - 10
    scene.frame_set(1)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("reduced_glb", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.ops.import_scene.gltf(filepath=str(args.reduced_glb.resolve()))
    mesh, = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    mesh.data.calc_loop_triangles()
    assert len(mesh.data.loop_triangles) <= 15_000
    fit_mesh(mesh)
    matte_hide(mesh)
    bpy.ops.object.select_all(action="DESELECT")
    root, rig = skeleton("Briarback", joints())
    contacts = skin_mesh(mesh, root, rig)
    animate(mesh, rig, contacts)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "briarback.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(out / "briarback.glb"), export_format="GLB",
                             export_animation_mode="NLA_TRACKS", export_animations=True,
                             export_frame_range=False, export_anim_slide_to_zero=True, export_yup=True)


if __name__ == "__main__":
    main()
