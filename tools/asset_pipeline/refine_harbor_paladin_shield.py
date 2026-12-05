"""Replace the fitted Paladin's crest shield while keeping its hand attachment."""
from argparse import ArgumentParser
from hashlib import sha256
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy


SOURCE_SHA256 = "01fd2393b9be57624219a6f74550b6cdb9597671bbfb1d91fdc0a981b2c8b3b5"
# Held proportions follow the Paladin in docs/art_bible/five-hero-lineup.png.
OUTLINE = ((0, .370), (-.175, .259), (-.200, .218), (-.198, .078),
           (-.168, -.080), (-.113, -.213), (-.047, -.326), (0, -.392),
           (.047, -.326), (.113, -.213), (.168, -.080), (.198, .078),
           (.200, .218), (.175, .259))
BRASS = (.49, .29, .102)
BRASS_LIGHT = (.67, .44, .185)
BRASS_DARK = (.27, .133, .047)
GILT = (.92, .68, .32)


def plate_depth(x):
    return -.168 + .035 * (x / .2)**2


def shield_mesh(shield):
    original = shield.data
    verts, faces, colors = [], [], []

    def point(x, y, z):
        verts.append((x, y, z))
        return len(verts) - 1

    def face(indices, palette):
        faces.append(tuple(indices))
        colors.append(palette)

    def paint(stencil, palette, lift=.006):
        perimeter = [point(x, plate_depth(x) + .004 - lift, z) for x, z in stencil]
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(stencil, stencil[1:] + stencil[:1]))
        face(perimeter if area > 0 else reversed(perimeter), palette)

    def bridge(first, last, palette):
        for i, v in enumerate(first):
            j = (i + 1) % len(first)
            face((v, first[j], last[j], last[i]), palette)

    def profile(scale, offset):
        return [point(x * scale, plate_depth(x * scale) + offset, z * scale) for x, z in OUTLINE]

    back = profile(.99, .033)
    edge = profile(1, .010)
    bevel = profile(.973, -.007)
    rim = profile(.844, -.007)
    enamel = profile(.82, .004)
    face(reversed(back), (.08, .072, .065))
    bridge(back, edge, BRASS_DARK)
    bridge(edge, bevel, BRASS_LIGHT)
    bridge(bevel, rim, BRASS)
    bridge(rim, enamel, BRASS_DARK)

    # A radial panel preserves both the curve and a subtle painted value change.
    central = point(0, plate_depth(0) + .004, .012)
    for i, v in enumerate(enamel):
        light = (.036, .085, .152) if i in (6, 7, 8, 9) else (.046, .114, .202)
        face((central, v, enamel[(i + 1) % len(enamel)]), light)

    # Inlaid lighthouse: roof and beacon, three lit columns, base, rays and twin tides.
    paint([(-.066, .145), (-.046, .174), (-.013, .205), (.011, .205),
           (.046, .174), (.065, .145)], GILT, .012)
    paint([(-.018, .206), (0, .239), (.018, .206)], GILT, .012)
    for x in (-.037, 0, .037):
        paint([(x - .011, .008), (x + .011, .008), (x + .015, .128), (x - .015, .128)], GILT, .012)
    paint([(-.051, -.014), (.051, -.014), (.059, -.042), (-.059, -.042)], GILT, .012)
    for start, end in (((-.102, .157), (-.139, .192)), ((.102, .157), (.139, .192)),
                       ((-.09, .101), (-.147, .105)), ((.09, .101), (.147, .105)),
                       ((0, .252), (0, .295))):
        dx, dz = end[0] - start[0], end[1] - start[1]
        length = (dx * dx + dz * dz)**.5
        sx, sz = -dz * .008 / length, dx * .008 / length
        paint([(start[0] + sx, start[1] + sz), (start[0] - sx, start[1] - sz),
               (end[0] - sx, end[1] - sz), (end[0] + sx, end[1] + sz)], GILT, .009)
    for half, height in ((.116, -.099), (.099, -.149)):
        line = [(half * i / 8, height + .013 * cos(i * pi / 4)) for i in range(-8, 9)]
        paint([(x, z + .010) for x, z in line] + [(x, z - .010) for x, z in reversed(line)], GILT, .012)

    for x, z in ((0, .332), (-.161, .232), (.161, .232), (-.181, .067), (.181, .067),
                 (-.132, -.144), (.132, -.144), (0, -.350)):
        rimmed = [point(x + .009 * cos(i*pi/4), plate_depth(x) - .009, z + .009 * sin(i*pi/4))
                  for i in range(8)]
        dome = point(x, plate_depth(x) - .013, z)
        for i, v in enumerate(rimmed):
            face((dome, v, rimmed[(i + 1) % 8]), BRASS_LIGHT if i < 4 else BRASS_DARK)

    # The original leather hand roll stays in place. Two short forged lugs join it to the plate.
    for z in (-.050, .050):
        arms = [point(x, y, z + dz) for y in (-.138, .000)
                for x, dz in ((-.020, -.014), (.020, -.014), (.020, .014), (-.020, .014))]
        bridge(arms[:4], arms[4:], BRASS_DARK)
        face(arms[:4], BRASS_DARK)
        face(reversed(arms[4:]), BRASS_DARK)
    strap = {v.index: point(*v.co) for v in original.vertices if v.co.y > -.01}
    take_color = original.color_attributes["GearColor"]
    for polygon in original.polygons:
        if all(vertex in strap for vertex in polygon.vertices):
            face((strap[vertex] for vertex in polygon.vertices),
                 tuple(take_color.data[polygon.loop_start].color[:3]))
    assert len(strap) == 20

    mesh = bpy.data.meshes.new("Harbor lighthouse kite shield")
    mesh.from_pydata(verts, [], faces)
    layer = mesh.color_attributes.new(name="GearColor", type="BYTE_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = layer
    for polygon, palette in zip(mesh.polygons, colors, strict=True):
        for index in polygon.loop_indices:
            layer.data[index].color = (*palette, 1)
    mesh.materials.append(original.materials[0])
    shield.data = mesh
    mesh.calc_loop_triangles()
    assert len(mesh.loop_triangles) < 500
    print("Shield triangles:", len(mesh.loop_triangles))


def build(source, output):
    source = source.resolve(strict=True)
    output = output.resolve()
    if sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Use the fitted Paladin armor master containing the accepted sword and mace")
    if source.parent == output:
        raise ValueError("Choose a separate output directory")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    shield = bpy.data.objects["Gear_offhand_Mesh"]
    socket = shield.parent
    assert socket.name == "Gear_offhand" and socket.parent_bone == "Grip_L"
    shield_mesh(shield)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "paladin.blend"), compress=True)
    for obj in bpy.data.objects["Gear_alternate"].children:
        obj.hide_set(False)
    for track in socket.parent.animation_data.nla_tracks:
        track.mute = False
    bpy.ops.export_scene.gltf(filepath=str(output / "paladin.glb"), export_format="GLB",
                              export_animation_mode="NLA_TRACKS", export_anim_slide_to_zero=True,
                              export_frame_range=False, export_vertex_color="ACTIVE",
                              export_all_vertex_colors=False, export_cameras=False, export_lights=False)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    build(args.source, args.output)
