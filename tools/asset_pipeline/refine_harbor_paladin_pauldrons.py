"""Give the adopted Paladin broader, restrained silver pauldrons."""

from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from refine_harbor_paladin_armor import pack_layer, pixels, smooth

SOURCE_SHA256 = 'f695cd8d6adfe69cac5dd4a6fbb1944a4612728cd5e3a48b956d251d88ff10e9'


def fit_pauldrons(body, output):
    mesh = body.data
    coords = np.array([v.co[:] for v in mesh.vertices])
    x, y, z = coords.T
    span = abs(x)
    pad = smooth(.103, .185, span) * (1 - smooth(.267, .302, span))
    pad *= smooth(1.265, 1.385, z) * (1 - smooth(1.545, 1.576, z))
    # Keep the lower shield-side band clear during the original inward block.
    volume = pad * (1 - smooth(.155, .203, x) * (1 - smooth(1.40, 1.457, z)))
    crest = volume * smooth(1.375, 1.50, z)
    fit = coords + np.column_stack((np.sign(x) * (.049 * volume), y * .09 * volume, .034 * crest))
    mesh.vertices.foreach_set("co", fit.astype(np.float32).ravel())
    mesh.update()
    assert pad.max() > .9

    surface = mesh.materials[0].node_tree
    shader = next(node for node in surface.nodes if node.type == 'BSDF_PRINCIPLED')
    color_in = shader.inputs['Base Color'].links[0].from_node
    metallic_in = shader.inputs['Metallic'].links[0].from_node
    orm_in = metallic_in.inputs['Color'].links[0].from_node
    albedo, orm = pixels(color_in.image), pixels(orm_in.image)
    h, w = albedo.shape[:2]
    uv = mesh.uv_layers.active.data
    mask = np.zeros((h, w), dtype=np.float32)
    mesh.calc_loop_triangles()
    for triangle in mesh.loop_triangles:
        weight = pad[list(triangle.vertices)]
        if max(weight) < .015:
            continue
        points = np.array([uv[i].uv[:] for i in triangle.loops]) * [w, h]
        px, py = points[0]
        (dx, dy), (ex, ey) = points[1:] - points[0]
        det = dx * ey - ex * dy
        if abs(det) < .0001:
            continue
        lo = np.maximum(0, np.floor(points.min(axis=0)).astype(int) - 1)
        hi = np.minimum([w, h], np.ceil(points.max(axis=0)).astype(int) + 1)
        xx, yy = np.meshgrid(np.arange(lo[0], hi[0]) + .5 - px, np.arange(lo[1], hi[1]) + .5 - py)
        b = (xx * ey - yy * ex) / det
        c = (yy * dx - xx * dy) / det
        # Extend one texel past a UV island edge for filtered game mips.
        margin = min(.2, max(np.hypot(dx, dy), np.hypot(ex, ey)) / abs(det))
        covered = (b >= -margin) & (c >= -margin) & (b + c <= 1 + margin)
        weight = np.where(covered, np.clip(weight[0] * (1 - b - c) + weight[1] * b + weight[2] * c, 0, 1), 0)
        patch = mask[lo[1]:hi[1], lo[0]:hi[0]]
        np.maximum(patch, weight, out=patch)
    rgb = albedo[:, :, :3]
    r, g, b = rgb.transpose(2, 0, 1)
    steel = mask * smooth(.18, .38, orm[:, :, 2]) * (1 - smooth(.075, .19, r - b))
    steel *= smooth(.09, .22, g)
    assert np.count_nonzero(steel > .35) > 1000
    rgb[:] += steel[..., None] * ([.115, .138, .164] - .060 * rgb)
    np.clip(rgb, 0, 1, out=rgb)
    orm[:, :, 2] += steel * (.29 - orm[:, :, 2])
    orm[:, :, 1] += steel * (.51 - orm[:, :, 1])
    with TemporaryDirectory(dir=output) as temporary:
        path = Path(temporary) / "paladin-silver-pauldrons.jpg"
        layer = pack_layer(color_in.image, "Silver steel pauldrons color", albedo)
        layer.file_format = "JPEG"
        layer.save(filepath=str(path), quality=98)
        color_in.image = bpy.data.images.load(str(path))
        color_in.image.pack()
        color_in.image.filepath = "//paladin-silver-pauldrons.jpg"
        bpy.data.images.remove(layer)
    orm_in.image = pack_layer(orm_in.image, "Silver steel pauldrons ORM", orm)
    orm_in.image.pack()


def build(source, output):
    source = source.resolve(strict=True)
    output = output.resolve()
    if sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256 or source.parent == output:
        raise ValueError("Use the adopted kite shield master and a separate output directory")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects['Tripo_Body']
    fit_pauldrons(body, output)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / 'paladin.blend'), compress=True)
    for obj in bpy.data.objects['Gear_alternate'].children:
        obj.hide_set(False)
    for track in body.parent.animation_data.nla_tracks:
        track.mute = False
    bpy.ops.export_scene.gltf(filepath=str(output / 'paladin.glb'), export_format='GLB',
                              export_animation_mode='NLA_TRACKS', export_anim_slide_to_zero=True,
                              export_frame_range=False, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_cameras=False, export_lights=False)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    build_args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    build(build_args.source, build_args.output)
