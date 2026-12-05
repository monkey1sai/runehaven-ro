"""Refine the approved rig's coat and atlas without rebinding or changing equipment."""

from argparse import ArgumentParser
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, verify


APPROVED_TURNAROUND = Path(__file__).resolve().parents[2]/"docs/art_bible/hero-necromancer-turnaround.png"


def bump(distance):
    amount = max(0, 1-distance)
    return amount*amount*(3-2*amount)


def fit_outline(body):
    for vertex in body.data.vertices:
        x, y, z = vertex.co
        side = 1 if x >= 0 else -1
        distance = abs(x)
        shoulder = bump(((distance-.191)/.081)**2 + ((y-.024)/.148)**2 + ((z-1.537)/.071)**2)
        collar = bump(((distance-.092)/.046)**2 + ((y-.036)/.087)**2 + ((z-1.633)/.038)**2)
        vertex.co.x += side*(.024*shoulder+.014*collar)
        vertex.co.z += .013*shoulder+.008*collar

        cheek = bump(((distance-.049)/.053)**2 + ((y+.040)/.095)**2 + ((z-1.747)/.085)**2)
        nose = bump((x/.027)**2 + ((y+.080)/.06)**2 + ((z-1.748)/.043)**2)
        chin = bump((x/.047)**2 + ((y+.065)/.072)**2 + ((z-1.685)/.039)**2)
        bun = bump((x/.075)**2 + ((y-.106)/.068)**2 + ((z-1.773)/.075)**2)
        vertex.co.x += side*.009*cheek
        vertex.co.y += .012*bun-.012*nose-.010*chin

        # Taper the rear lining into two points above the ankles, clear of the boot and gait.
        if .33 < z < .64 and .055 < distance < .31 and y > .075:
            tip = bump(((distance-.115)/.125)**2)*bump(((z-.405)/.16)**2)
            rear = min(1, (y-.075)/.063)
            vertex.co.z -= .049*tip*rear
            vertex.co.x -= side*.019*tip*rear


def atlas_positions(body, size):
    """Interpolate rest-space positions for occupied pixels of the existing UV atlas."""
    width, height = size
    points = np.full((height, width, 3), np.nan, np.float32)
    uvs = body.data.uv_layers.active.data
    body.data.calc_loop_triangles()
    texture_size = np.array(size)
    for triangle in body.data.loop_triangles:
        a, b, c = coords = np.array([tuple(uvs[i].uv) for i in triangle.loops])*texture_size
        lo = np.maximum(0, np.floor(coords.min(axis=0)).astype(int))
        hi = np.minimum(texture_size, np.ceil(coords.max(axis=0)).astype(int))
        if np.any(lo >= hi):
            continue
        edge = np.array([b-a, c-a]).T
        if abs(np.linalg.det(edge)) < .001:
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0])+.5, np.arange(lo[1], hi[1])+.5)
        u, v = np.linalg.inv(edge) @ np.array([x.ravel()-a[0], y.ravel()-a[1]])
        w = 1-u-v
        inside = ((u >= 0) & (v >= 0) & (w >= 0)).reshape(x.shape)
        locations = np.array([tuple(body.data.vertices[i].co) for i in triangle.vertices])
        position = (np.array([w, u, v]).T @ locations).reshape((*x.shape, 3))
        points[lo[1]:hi[1], lo[0]:hi[0]][inside] = position[inside]
    return points


def paint_costume(body):
    material, = body.data.materials
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    image = shader.inputs["Base Color"].links[0].from_node.image
    width, height = image.size
    pixels = np.empty(width*height*4, np.float32)
    image.pixels.foreach_get(pixels)
    rgb = pixels.reshape(height, width, 4)[:, :, :3]
    x, y, z = np.moveaxis(atlas_positions(body, (width, height)), -1, 0)
    present = np.isfinite(x)

    def tint(mask, color):
        alpha = np.nan_to_num(mask, nan=0)[..., None]
        rgb[:] = rgb*(1-alpha)+np.array(color)*alpha

    def line(delta, width):
        return np.clip((width-np.abs(delta))/max(.003, width*.35), 0, 1)

    front = present & (y < -.036)
    back = present & (y > .077)
    for slope, level in ((-.46, 1.25), (.30, 1.105)):
        front_belt = front & (abs(x) < .197)
        back_belt = back & (abs(x) < .181)
        for belt, pitch, lift, visible_buckle in ((front_belt, slope, 0, True),
                                                   (back_belt, -slope*.74, .018, False)):
            signed = z-level-pitch*x-lift
            tint(.75*belt*line(signed, .020), (.19, .093, .047))
            tint(.64*belt*line(abs(signed)-.014, .0045), (.39, .224, .098))
            if visible_buckle:
                buckle = belt & (abs(x-.022) < .019) & (abs(signed) < .023)
                rim = line(abs(x-.022)-.016, .005) + line(abs(signed)-.020, .004)
                tint(.84*buckle*np.minimum(1, rim), (.56, .34, .105))

    # Recover the gold on the existing hem ornament, then reline the tapered opening.
    warm_gold = np.clip((rgb[..., 0]-rgb[..., 2]-.028)*4, 0, 1)
    trim = (z > .34) & (z < .66) & (abs(x) < .31) & back
    tint(.57*trim*warm_gold, (.46, .266, .096))
    end = trim & (z < .56)
    tint(.65*end*line(abs(x)-(.064+.29*(.56-z)), .0048), (.42, .234, .079))
    apply_reference_detail(rgb, x, y, z)

    image.pixels.foreach_set(pixels)
    image.update()
    image.pack()


def apply_reference_detail(rgb, x, y, z):
    """Rest-space atlas projection for face, lapels, and embroidery from the approved art."""
    reference = bpy.data.images.load(str(APPROVED_TURNAROUND), check_existing=False)
    try:
        width, height = reference.size
        if (width, height) != (1672, 941):
            raise ValueError("Face projection requires the approved uncropped turnaround")
        colors = np.empty(width*height*4, np.float32)
        reference.pixels.foreach_get(colors)
        atlas = colors.reshape(height, width, 4)

        def overlay(alpha, center, direction, costume=False):
            region = alpha > 0
            # Pixel center of the character and the measured 1.88 m vertical span.
            col = np.rint(center+direction*487*x[region]).astype(int)
            row = np.rint(height-1-(924-487*z[region])).astype(int)
            painted = atlas[row, col, :3]
            mix = alpha[region, None]
            if costume:
                # Restrict transfer to the dark costume and keep white backdrop out of the atlas.
                mix *= np.clip((.76-painted.max(axis=1, keepdims=True))*7, 0, 1)
            rgb[region] = rgb[region]*(1-mix)+painted*mix

        front = np.clip((-.036-y)*27, 0, 1)
        radius = (x/.079)**2+((z-1.742)/.091)**2
        overlay(np.clip((1-radius)*3, 0, 1)*front*.87, 344, 1)
        lapels = np.clip((.195-abs(x))*32, 0, 1)*np.clip((z-1.014)*18, 0, 1)
        lapels *= np.clip((1.622-z)*25, 0, 1)
        overlay(lapels*front*.72, 344, 1, costume=True)
        back = np.clip((y-.081)*25, 0, 1)
        embroidery = np.clip((z-.320)*38, 0, 1)*np.clip((.77-z)*15, 0, 1)
        embroidery *= np.clip((.32-abs(x))*22, 0, 1)
        overlay(embroidery*back*.75, 1331, -1, costume=True)
    finally:
        bpy.data.images.remove(reference)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path, help="new directory for evaluation of the candidate")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    output = args.output.resolve()
    if {"public", "assets_raw"} & {part.lower() for part in output.parts}:
        parser.error("Use a fresh candidate directory outside the tracked asset trees")
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve(strict=True)))
    bpy.context.preferences.filepaths.save_version = 0
    rig, = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    body = bpy.data.objects["Tripo_Body"]
    fit_outline(body)
    paint_costume(body)
    tracks = rig.animation_data.nla_tracks
    for track in tracks:
        track.mute = True
    inspect_deformation(body, tracks)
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
