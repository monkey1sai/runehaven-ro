"""Replace only the two Druid staff crowns in the approved editable model."""

import argparse
import hashlib
import json
from math import cos, sin, tau
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, inspect_druid_grip, verify


SOURCE_SHA = "8653ead5774a66b84a1ae69e169a42ce212f511c6b42ab028edfb34d5da6a2d5"
ACROSS = Vector((.80, .60, 0))
DEPTH = Vector((-.60, .80, 0))
BARK = ((.33, .19, .084), (.42, .25, .116), (.53, .34, .174), (.36, .21, .097),
        (.26, .14, .066), (.38, .23, .101), (.48, .28, .134))
SAPWOOD = (.66, .48, .235)


def replace_crown(staff, alternate):
    mesh = staff.data
    socket_from_mesh = staff.matrix_local.copy()
    mesh_from_socket = socket_from_mesh.inverted()
    edit = bmesh.new()
    edit.from_mesh(mesh)
    colors = edit.loops.layers.color["GearColor"]

    # The original continuous haft ends at 0.49 m. The old crown pieces are
    # separate connected components even though all parts share one mesh.
    removed = {vert for vert in edit.verts if (socket_from_mesh @ vert.co).z > .505}
    frontier = list(removed)
    while frontier:
        vert = frontier.pop()
        for edge in vert.link_edges:
            neighbor = edge.other_vert(vert)
            if neighbor not in removed:
                removed.add(neighbor)
                frontier.append(neighbor)
    if not removed or any((socket_from_mesh @ vert.co).z < .35 for vert in removed):
        raise ValueError("Staff crown merged into the protected haft or missing")
    bmesh.ops.delete(edit, geom=list(removed), context="VERTS")

    def crown_coordinate(across, height, depth):
        # Point the sprout away from the Druid's head at the normal camera angle.
        lateral = -across if alternate else across
        return lateral * ACROSS + depth * DEPTH + Vector((0, 0, height))

    def face(vertices, rgb, smooth=False):
        polygon = edit.faces.new(vertices)
        polygon.smooth = smooth
        for loop in polygon.loops:
            loop[colors] = (*rgb, 1)

    def branch(sections):
        points = [crown_coordinate(across, height, depth) for across, height, depth, _ in sections]
        rings = []
        for index, point in enumerate(points):
            tangent = (points[min(index + 1, len(points) - 1)] - points[max(0, index - 1)]).normalized()
            radial = DEPTH.cross(tangent).normalized()
            side = tangent.cross(radial)
            radius = sections[index][3]
            rings.append([
                edit.verts.new(mesh_from_socket @ (point + radius * (cos(tau*j/7)*radial + sin(tau*j/7)*side)))
                for j in range(7)
            ])
        face(rings[0][::-1], BARK[0])
        for index, (lower, higher) in enumerate(zip(rings, rings[1:])):
            for j, color in enumerate(BARK):
                corner = (j + 1) % 7
                shade = 1 - .065 * ((index + j) % 3)
                face((lower[j], lower[corner], higher[corner], higher[j]), tuple(shade*c for c in color), True)
        face(rings[-1], SAPWOOD)

    branch(((0, .450, 0, .024), (-.012, .495, .004, .033), (-.006, .548, .013, .043)))
    branch(((-.012, .522, .011, .041), (-.070, .592, .006, .033), (-.121, .652, -.010, .027),
            (-.157, .723, -.018, .024), (-.160, .794, -.008, .019), (-.143, .829, .003, .014)))
    if not alternate:
        branch(((0, .532, .009, .034), (.063, .571, -.009, .028),
                (.110, .627, -.016, .022), (.141, .683, -.008, .019), (.182, .724, .017, .012)))
    else:
        branch(((0, .533, .009, .034), (.054, .572, -.013, .028),
                (.093, .617, -.021, .021), (.140, .647, -.013, .015)))

        # Serrated leaf edges and a raised midrib keep the leaf legible at the
        # oblique game angle and give it thickness when the wrist rolls.
        crown = [
            ((.110, .626, -.018), 0),
            ((.139, .679, -.017), .043),
            ((.169, .716, -.012), .059),
            ((.180, .729, -.007), .050),
            ((.201, .762, .004), .055),
            ((.220, .775, .010), .037),
            ((.256, .814, .027), 0),
        ]
        axis = crown_coordinate(*crown[-1][0]) - crown_coordinate(*crown[0][0])
        span = DEPTH.cross(axis).normalized()
        rib = []
        edges = []
        for index, (coord, width) in enumerate(crown):
            center = crown_coordinate(*coord)
            ridge = width * (.49 if index < 4 else .32)
            rib.append(edit.verts.new(mesh_from_socket @ (center - ridge * DEPTH)))
            edges.append(tuple(
                edit.verts.new(mesh_from_socket @ (center + direction * width * span)) if width else rib[-1]
                for direction in (-1, 1)
            ))
        underside = [row if index in (0, len(rib) - 1) else
                     edit.verts.new(mesh_from_socket @ (crown_coordinate(*crown[index][0]) + .011 * DEPTH))
                     for index, row in enumerate(rib)]
        for i in range(len(rib) - 1):
            for side in (0, 1):
                left, right = edges[i][side], edges[i + 1][side]
                top = (rib[i], left, right, rib[i + 1])
                bottom = (underside[i + 1], right, left, underside[i])
                # Use each endpoint only once in the triangles at the tip and stem.
                face(tuple(dict.fromkeys(top)), (.67, .76, .140) if side == 0 else (.45, .64, .082))
                face(tuple(dict.fromkeys(bottom)), (.34, .52, .084) if side == 0 else (.41, .57, .089))

    bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
    edit.to_mesh(mesh)
    edit.free()
    mesh.color_attributes.active_color = mesh.color_attributes["GearColor"]
    mesh.update()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline_blend", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--expected-source-sha", default=SOURCE_SHA)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source = args.baseline_blend.resolve(strict=True)
    if hashlib.sha256(source.read_bytes()).hexdigest() != args.expected_source_sha.lower():
        raise ValueError("The source blend does not match the approved revision")
    output = args.output.resolve()
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Use a separate candidate directory")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects["Tripo_Body"]
    primary, alternate = (bpy.data.objects[f"Gear_{slot}"].children[0] for slot in ("primary", "alternate"))
    replace_crown(primary, False)
    replace_crown(alternate, True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "druid.blend"))

    tracks = body.parent.animation_data.nla_tracks
    alternate.hide_set(False)
    for track in tracks:
        track.mute = False
    glb = output / "druid.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)
    for track in tracks:
        track.mute = True
    report = {"bones": len(body.parent.data.bones), "weighted_vertices": len(body.data.vertices),
              "clip_floor_extents_m": inspect_deformation(body, tracks), "druid_grip": inspect_druid_grip(body, tracks)}
    (output / "rig-check.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
