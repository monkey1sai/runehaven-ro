"""Prepare an editable creature candidate from its Tripo GLB in Blender 5.2."""

import argparse
from hashlib import file_digest
import json
from math import radians
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Matrix
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_creatures import bind, color, key, skeleton


def select(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def vertices(mesh):
    positions = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get("co", positions.ravel())
    return positions


def import_surface(path, heading, height):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=True)
    objects = list(bpy.context.scene.objects)
    meshes = [obj for obj in objects if obj.type == "MESH"]
    if not meshes or any(obj.type == "ARMATURE" for obj in objects):
        raise ValueError("Supply the original unrigged Tripo GLB")
    rotate = Matrix.Rotation(radians(heading), 4, "Z")
    transforms = {obj: rotate @ obj.matrix_world for obj in meshes}
    for obj in meshes:
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        obj.data.transform(transforms[obj])
    for obj in objects:
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
    body = meshes[0]
    select(body)
    for mesh in meshes[1:]:
        mesh.select_set(True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    positions = vertices(body.data)
    low, high = positions.min(axis=0), positions.max(axis=0)
    if not np.isfinite(positions).all() or high[2] - low[2] <= 0:
        raise ValueError("Invalid Tripo vertex coordinates")
    center = (low + high) / 2
    center[2] = low[2]
    positions = (positions - center) * (height / (high[2] - low[2]))
    body.data.vertices.foreach_set("co", positions.ravel())
    body.data.update()
    body.name = "Tripo_Surface"
    return body


def prepare_game_mesh(body, target):
    select(body)
    body.data.calc_loop_triangles()
    source_tris = len(body.data.loop_triangles)
    if source_tris > target:
        decimate = body.modifiers.new("Game triangle budget", "DECIMATE")
        decimate.ratio = target / source_tris
        bpy.ops.object.modifier_apply(modifier=decimate.name)
    body.data.validate(verbose=True)
    body.data.update()
    materials = {body.data.materials[p.material_index] for p in body.data.polygons}
    if not materials or len(materials) > 2 or None in materials:
        raise ValueError("Consolidate Tripo's used materials to at most two PBR materials")
    if not body.data.uv_layers:
        raise ValueError("Tripo reference has no UV atlas")
    images = {
        node.image for mat in materials if mat.use_nodes
        for node in mat.node_tree.nodes if node.type == "TEX_IMAGE" and node.image
    }
    if not images:
        raise ValueError("Tripo reference has no embedded textures")
    input_dimensions = {image.name: list(image.size) for image in images}
    for image in images:
        width, height = image.size
        if not width or not height:
            raise ValueError("A Tripo image did not decode")
        scale = min(1, 1024 / max(width, height))
        if scale < 1:
            image.scale(round(width * scale), round(height * scale))
        image.file_format = "PNG"
        image.pack()
    body.data.calc_loop_triangles()
    return source_tris, len(body.data.loop_triangles), input_dimensions


def resize_orm(body, maximum):
    for material in body.data.materials:
        for node in material.node_tree.nodes:
            if node.type != "TEX_IMAGE" or not node.image or not node.image.name.startswith("ORM_"):
                continue
            image = node.image
            width, height = image.size
            if max(width, height) > maximum:
                scale = maximum / max(width, height)
                image.scale(round(width * scale), round(height * scale))
                image.pack()


def bind_surface(body, rig, joints, patches):
    points = vertices(body.data)
    select(body)
    body.parent = rig
    deform = body.modifiers.new("Creature skin", "ARMATURE")
    deform.object = rig
    groups = {name: body.vertex_groups.new(name=name) for name in joints}
    ordered_groups = list(groups.values())
    # Ellipsoidal masks constrain the influence of nearby limbs on the torso.
    normalized_distances = []
    for _, (center, radii) in joints.items():
        normalized_distances.append(np.linalg.norm((points - center) / radii, axis=1))
    distances = np.array(normalized_distances)
    for index, point in enumerate(points):
        for name, low, high in patches:
            if np.all(point >= low) and np.all(point <= high):
                groups[name].add([index], 1.0, "REPLACE")
                break
        else:
            nearby = distances[:, index].argsort()[:3]
            strongest = float(distances[nearby[0], index])
            weights = [max(0, 1 - (float(distances[n, index]) - strongest) / .55) ** 3 for n in nearby]
            total = sum(weights)
            for position, weight in zip(nearby, weights, strict=True):
                if weight > 0:
                    ordered_groups[position].add([index], weight / total, "REPLACE")
    for vertex in body.data.vertices:
        if not 1 <= len(vertex.groups) <= 3 or abs(sum(g.weight for g in vertex.groups) - 1) > .0001:
            raise ValueError(f"Invalid creature weights at vertex {vertex.index}")


def shell_parts(body, front_y, bottom_z):
    source_materials = list(body.data.materials)
    if len(source_materials) != 1:
        raise ValueError("The split stone armor needs one Tripo atlas and one material for its underside")
    surface = bmesh.new()
    surface.from_mesh(body.data)
    for point, normal in (
        ((0, 0, bottom_z), (0, .055, 1)),
        ((0, front_y, 0), (0, 1, 0)),
        ((0, 0, 0), (1, 0, 0)),
    ):
        bmesh.ops.bisect_plane(surface, geom=[*surface.verts, *surface.edges, *surface.faces],
                              dist=.00001, plane_co=point, plane_no=normal)

    underside = color("Dorsal armor | exposed underside", (1, 1, 1), roughness=0.92)
    nodes = underside.node_tree.nodes
    colors = nodes.new("ShaderNodeVertexColor")
    colors.layer_name = "DorsalTint"
    underside.node_tree.links.new(colors.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])

    def recess_under_rear_shell(x, y, z):
        rear = min(1, max(0, (y - .16) / .49))
        height = min(1, max(0, (z - .235) / .175))
        taper = rear * height
        return x * (1 - .17 * taper), y - .134 * taper, z - .093 * taper

    for region in ("body", "shell_L", "shell_R"):
        section = surface.copy()
        for face in list(section.faces):
            x, y, z = face.calc_center_median()
            part = "body"
            if y >= front_y and z + .055 * y >= bottom_z:
                part = "shell_L" if x < 0 else "shell_R"
            if part != region:
                section.faces.remove(face)
        for edge in list(section.edges):
            if not edge.link_faces:
                section.edges.remove(edge)
        for point in list(section.verts):
            if not point.link_edges:
                section.verts.remove(point)
        boundary = [edge for edge in section.edges if edge.is_boundary]
        if not boundary:
            raise ValueError(f"The stone shell did not split: {region}")
        if region == "body":
            # Shape the rump and its cut together to avoid an exposed shelf and a jagged rim.
            for point in section.verts:
                point.co = recess_under_rear_shell(*point.co)
        mesh = body.data if region == "body" else body.data.copy()
        section.faces.index_update()
        # Match the separated shell material to the shaded carapace on the cut faces.
        mesh.materials.clear()
        for material in source_materials:
            mesh.materials.append(material)
        mesh.materials.append(underside)
        face_index = len(mesh.materials) - 1
        faces = bmesh.ops.holes_fill(section, edges=boundary, sides=0)["faces"]
        for face in faces:
            face.material_index = face_index
            face.smooth = True
        tint = section.loops.layers.float_color.new("DorsalTint")
        for face in section.faces:
            for loop in face.loops:
                if face.material_index == face_index:
                    loop[tint] = (.047, .036, .022, 1) if region == "body" else (.076, .054, .032, 1)
                else:
                    loop[tint] = (1, 1, 1, 1)
        bmesh.ops.recalc_face_normals(section, faces=list(section.faces))
        section.to_mesh(mesh)
        section.free()
        mesh.update()
        if region != "body":
            part = bpy.data.objects.new(region, mesh)
            bpy.context.collection.objects.link(part)
            yield region, part
    surface.free()
    carapace = bpy.data.meshes.new("Interlocking dorsal plates")
    positions, quads, plate_colors = [], [], []
    for front, rear, width in ((-.39, -.13, .38), (-.15, .15, .44), (.12, .40, .41), (.36, .55, .23)):
        start = len(positions)
        for row, y in enumerate((front, (front + rear) / 2, rear)):
            for column in range(9):
                u = (column - 4) / 4
                arch = 1 - u ** 2
                positions.append(recess_under_rear_shell(
                    u * width * (.94 if row == 2 else 1), y + .075 * u ** 2,
                    bottom_z - .055 * y + arch * (.02 + .04 * (row == 1)),
                ))
                shade = (.70, 1.05, .86)[row] * (1 + .02 * (column % 3))
                plate_colors.append((.070 * shade, .051 * shade, .031 * shade, 1))
        for row in range(2):
            for column in range(8):
                vertex = start + row * 9 + column
                quads.append((vertex, vertex + 1, vertex + 10, vertex + 9))
    carapace.from_pydata(positions, [], quads)
    carapace.materials.append(underside)
    tint = carapace.color_attributes.new("DorsalTint", "FLOAT_COLOR", "POINT")
    for datum, value in zip(tint.data, plate_colors, strict=True):
        datum.color = value
    armor = bpy.data.objects.new("Interlocking dorsal plates", carapace)
    bpy.context.collection.objects.link(armor)
    yield "body", armor

    for sign, suffix in ((-1, "L"), (1, "R")):
        wing_name = f"wing_{suffix}"
        mesh = bpy.data.meshes.new(wing_name)
        # An upper leaf ends sooner so its lower neighbor stays visible from the flank.
        points, faces, colors = [], [], []
        bands = ((-1, -.012, .65), (-.03, .003, .86), (.02, .010, 1.95), (.08, .004, .94), (1, -.014, .72))
        for layer in (
            ((.14, -.39, .445, .019), (.30, -.18, .514, .14), (.40, .07, .531, .183),
             (.445, .30, .505, .157), (.47, .48, .455, .088), (.51, .60, .428, .001)),
            ((.14, -.36, .425, .014), (.29, -.11, .47, .13), (.42, .14, .469, .187),
             (.462, .39, .424, .192), (.49, .59, .385, .10), (.535, .71, .345, .001)),
        ):
            start = len(points)
            columns = len(bands)
            for row, (x, y, z, width) in enumerate(layer):
                membrane = (.66, .79, .96, .92, .82, .70)[row]
                for cross, bow, tint in bands:
                    points.append((sign * (x + width * cross), y - .29 * width * cross, z + bow - .14 * width * cross))
                    shade = membrane * tint
                    colors.append((.018 * shade, .091 * shade, .077 * shade, 1))
            for row in range(len(layer) - 1):
                for column in range(columns - 1):
                    index = start + row * columns + column
                    quad = (index, index + 1, index + columns + 1, index + columns)
                    faces.append(quad if sign > 0 else quad[::-1])
            for row, edge in ((1, columns - 1), (2, 0)):
                base = points[start + row * columns + 2]
                end = points[start + (row + 1) * columns + edge]
                ridge = len(points)
                for along, width in ((0, .004), (.49, .0035), (.94, .001)):
                    x, y, z = (a + (b - a) * along for a, b in zip(base, end, strict=True))
                    for side in (-1, 1):
                        points.append((x, y + side * width, z + .0025))
                        shade = 1 - along * .45
                        colors.append((.080 * shade, .215 * shade, .179 * shade, 1))
                for offset in (0, 2):
                    index = ridge + offset
                    quad = (index, index + 1, index + 3, index + 2)
                    faces.append(quad if sign > 0 else quad[::-1])
        mesh.from_pydata(points, [], faces)
        mesh.materials.append(underside)
        tint = mesh.color_attributes.new("DorsalTint", "FLOAT_COLOR", "POINT")
        for datum, shade in zip(tint.data, colors, strict=True):
            datum.color = shade
        wing = bpy.data.objects.new(wing_name, mesh)
        bpy.context.collection.objects.link(wing)
        yield wing_name, wing


def make_tracks(rig, poses, default_scales):
    data = rig.animation_data_create()
    start = 1
    scene = bpy.context.scene
    for name, frames in poses.items():
        action = bpy.data.actions.new(f"{rig.name[4:]} | {name}")
        data.action = action
        scale_joints = set(default_scales) | {joint for row in frames if len(row) == 4 for joint in row[3]}
        for frame, angles, shift, *overrides in frames:
            key(rig, frame, angles, shift)
            scales = overrides[0] if overrides else {}
            for name_to_scale in scale_joints:
                bone = rig.pose.bones[name_to_scale]
                bone.scale = scales.get(name_to_scale, default_scales.get(name_to_scale, (1, 1, 1)))
                bone.keyframe_insert("scale", frame=frame, group=bone.name)
        for name_to_scale in scale_joints:
            rig.pose.bones[name_to_scale].scale = (1, 1, 1)
        data.action = None
        track = data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, start, action)
        strip.extrapolation = "NOTHING"
        start = int(strip.frame_end) + 10
    scene.frame_end = start - 10
    scene.frame_set(1)


def export(root, folder):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (root, *root.children_recursive):
        obj.select_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "creature.blend"))
    target = folder / "creature.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", use_selection=True,
                              export_animations=True, export_animation_mode="NLA_TRACKS",
                              export_anim_slide_to_zero=True, export_yup=True)
    raw = target.read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    result = json.loads(raw[20:20 + length])
    clips = {clip["name"] for clip in result.get("animations", [])}
    if clips != {"Idle", "Run", "Action", "Hit"} or not result.get("skins"):
        raise ValueError(f"Missing export clips or skin: {clips}")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("layout", type=Path, help="JSON with heading, height, bone heads and weight masks")
    parser.add_argument("output", type=Path)
    parser.add_argument("--study", action="store_true", help="Save a floor-aligned mesh for joint fitting")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if not options.source.is_file():
        parser.error(f"Source file does not exist: {options.source}")
    layout = json.loads(options.layout.read_text(encoding="utf-8"))
    output = options.output.resolve()
    output.mkdir(parents=True)
    if options.source.suffix.lower() == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(options.source.resolve()))
        body = bpy.data.objects["Tripo_Surface"]
        surface = json.loads(body["Tripo preparation"])
        if surface["heading"] != layout["heading"] or surface["height"] != layout["height"]:
            raise ValueError("Use a study prepared with the same heading and height as the rig layout")
    else:
        body = import_surface(options.source.resolve(), layout["heading"], layout["height"])
        report = prepare_game_mesh(body, target=layout.get("triangles", 12000))
        xyz = vertices(body.data)
        with options.source.open("rb") as source:
            source_sha256 = file_digest(source, "sha256").hexdigest()
        surface = {"source_triangles": report[0], "game_triangles": report[1], "source_textures": report[2],
                   "min": xyz.min(axis=0).tolist(), "max": xyz.max(axis=0).tolist(),
                   "heading": layout["heading"], "height": layout["height"],
                   "source_file": options.source.name, "source_sha256": source_sha256}
        body["Tripo preparation"] = json.dumps(surface)
    print(json.dumps(surface))
    if options.study:
        bpy.ops.wm.save_as_mainfile(filepath=str(output / "study.blend"))
        return
    if "orm_texture_side" in layout:
        resize_orm(body, layout["orm_texture_side"])
    root, rig = skeleton(layout["root"], [(name, parent, head) for name, parent, head, _, _ in layout["bones"]])
    if "shell_cut" in layout:
        for name, part in shell_parts(body, *layout["shell_cut"]):
            bind(rig, name, [part])
    bind_surface(body, rig, {name: (center, radii) for name, _, _, center, radii in layout["bones"] if radii},
                 layout.get("patches", []))
    make_tracks(rig, layout["poses"], layout.get("default_scales", {}))
    data = export(root, output)
    (output / "rig-check.json").write_text(
        json.dumps({"surface": surface,
                    "bones": [bone.name for bone in rig.data.bones],
                    "tracks": [track["name"] for track in data["animations"]]}, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
