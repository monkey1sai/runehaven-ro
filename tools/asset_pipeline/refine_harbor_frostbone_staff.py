"""Replace the necromancer's first staff crown on an existing rigged Blender master."""

from argparse import ArgumentParser
from math import cos, pi, sin
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify


BONE = ((.61, .41, .23), (.79, .63, .42), (.91, .76, .52), (.73, .54, .33))
ICE = ((.025, .20, .22), (.035, .36, .40), (.075, .65, .69), (.22, .81, .79))
LEATHER = ((.18, .083, .043), (.28, .143, .071), (.35, .195, .102), (.23, .11, .055))


def components(mesh):
    remaining = set(mesh.verts)
    while remaining:
        group = [remaining.pop()]
        for vert in group:
            for edge in vert.link_edges:
                neighbor = edge.other_vert(vert)
                if neighbor in remaining:
                    remaining.remove(neighbor)
                    group.append(neighbor)
        yield group


def sculpt_crown(staff):
    mesh = bmesh.new()
    mesh.from_mesh(staff.data)
    color = mesh.loops.layers.color["GearColor"]
    gear_from_mesh = staff.matrix_local.copy()
    mesh_from_gear = gear_from_mesh.inverted()
    segments = [(min((gear_from_mesh @ v.co).z for v in group), group) for group in components(mesh)]
    old_crown = [vert for low, group in segments if low >= .548 for vert in group]
    if len(old_crown) < 300:
        raise ValueError("Expected the original closed frostbone head, including its two ice insets")
    bmesh.ops.delete(mesh, geom=old_crown, context="VERTS")

    def tint(face, rgb):
        for loop in face.loops:
            loop[color] = (*rgb, 1)

    haft, = [group for low, group in segments if low < -.34]
    for face in set(face for vert in haft for face in vert.link_faces):
        center = gear_from_mesh @ face.calc_center_median()
        tint(face, BONE[int(abs(sin(center.x * 150 + center.y * 210)) * 3.99)])

    new_faces = []

    def band(sections, sides, palette, lit_top=False):
        rings = []
        for x, y, z, radius_x, radius_y in sections:
            rings.append([mesh.verts.new(mesh_from_gear @ Vector((
                x + radius_x*cos(2*pi*step/sides), y + radius_y*sin(2*pi*step/sides), z,
            ))) for step in range(sides)])
        for row, (low, high) in enumerate(zip(rings, rings[1:])):
            for index in range(sides):
                next_index = (index + 1) % sides
                face = mesh.faces.new((low[index], low[next_index], high[next_index], high[index]))
                shade = (index + (row % 3 == 1)) % len(palette)
                if lit_top:
                    shade = max(shade, (1 if row >= 2 else 0) if index not in (1, 5) else 0)
                tint(face, palette[shade])
                new_faces.append(face)
        for ring in (rings[0][::-1], rings[-1]):
            face = mesh.faces.new(ring)
            tint(face, palette[1])
            new_faces.append(face)

    # Fork tines arc around open air, leaving clear daylight between bone and crystal.
    for side in (-1, 1):
        band([
            (side*.012, 0, .549, .020, .026),
            (side*.038, side*.004, .581, .020, .025),
            (side*.079, side*.006, .627, .019, .027),
            (side*.101, side*.012, .672, .016, .024),
            (side*.092, side*.009, .719, .013, .020),
            (side*.065, side*.008, .759, .009, .013),
            (side*.045, side*.003, .799 + side*.005, .002, .003),
        ], 7, BONE)
    band([(0, 0, .565, .025, .022), (0, 0, .591, .017, .016), (0, 0, .614, .019, .018)], 8, LEATHER)
    band([
        (0, -.003, .601, .004, .004),
        (0, -.001, .623, .031, .025),
        (0, 0, .655, .043, .035),
        (.002, 0, .696, .037, .030),
        (0, -.004, .727, .012, .010),
        (.001, -.004, .731, .003, .003),
    ], 10, ICE, lit_top=True)
    bmesh.ops.recalc_face_normals(mesh, faces=new_faces)
    mesh.to_mesh(staff.data)
    mesh.free()
    staff.data.update()
    staff.data.color_attributes.active_color = staff.data.color_attributes["GearColor"]


def grip(staff):
    local = staff.matrix_parent_inverse @ staff.matrix_basis
    return sorted(tuple(vert.co) for vert in staff.data.vertices if abs((local @ vert.co).z) <= .095)


def floor_by_clip(staff, tracks):
    scene = bpy.context.scene
    floor = {}
    for track in tracks:
        track.mute = False
        strip, = track.strips
        low = float("inf")
        for frame in range(int(strip.frame_start), int(strip.frame_end) + 1):
            scene.frame_set(frame)
            matrix = staff.matrix_world
            low = min(low, min((matrix @ vertex.co).z for vertex in staff.data.vertices))
        floor[track.name] = low
        track.mute = True
    return floor


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output", type=Path, help="fresh candidate directory outside the asset tree")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    output = args.output.resolve()
    if {"assets_raw", "public"} & {part.lower() for part in output.parts}:
        parser.error("Use a fresh candidate directory outside the tracked asset trees")
    source = args.master.resolve(strict=True)
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    socket = bpy.data.objects["Gear_primary"]
    assert socket.parent_bone == "Grip_R"
    staff, = socket.children
    assert staff.name == "Gear_primary_Mesh"
    tracks = socket.parent.animation_data.nla_tracks
    for track in tracks:
        track.mute = True
    bpy.context.scene.frame_set(1)
    hand = grip(staff)
    before = floor_by_clip(staff, tracks)
    sculpt_crown(staff)
    after = floor_by_clip(staff, tracks)
    assert hand and grip(staff) == hand, "Grip geometry changed"
    assert all(after[name] >= lowest-.018 for name, lowest in before.items()), (before, after)
    print("Unchanged grip vertices:", len(hand), "lowest sampled staff Z by clip, metres:", after)
    tracks["Idle"].mute = False
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(output/"necromancer.blend"))
    for mesh in bpy.data.objects["Gear_alternate"].children:
        mesh.hide_set(False)
    for track in tracks:
        track.mute = False
    glb = output/"necromancer.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)


if __name__ == "__main__":
    main()
