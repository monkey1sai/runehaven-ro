"""Regrade the existing Tripo armor and reshape the knee guards and rear tabard."""

from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def reshape(body):
    """Rest-mesh changes with the original skin weights and animation intact."""
    coords = np.array([vertex.co[:] for vertex in body.data.vertices])
    x, y, z = coords.T
    knee = (1 - smooth(-.095, -.041, y)) * smooth(.427, .51, z) * (1 - smooth(.59, .68, z))
    knee *= smooth(.063, .109, abs(x))
    robe = smooth(.076, .120, y) * (1 - smooth(.172, .216, abs(x)))
    robe *= smooth(.421, .51, z) * (1 - smooth(.67, .98, z))
    positions = np.column_stack((
        x + .008 * np.sign(x) * knee + .055 * x * robe,
        y - .025 * knee + .015 * robe,
        z - .035 * robe,
    ))
    body.data.vertices.foreach_set("co", positions.astype(np.float32).ravel())
    body.data.update()
    assert .010 < np.max(.025 * knee) < .026
    assert .023 < np.max(.035 * robe) <= .035
    print(f"Guard projection: {np.max(.025 * knee) * 1000:.1f} mm; rear hem drop: {np.max(.035 * robe) * 1000:.1f} mm")


def pixels(image):
    width, height = image.size
    data = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(height, width, 4)


def pack_layer(original, name, data):
    image = bpy.data.images.new(name, *original.size, alpha=False)
    image.colorspace_settings.name = original.colorspace_settings.name
    image.pixels.foreach_set(data.ravel())
    image.update()
    return image


def regrade(body, output):
    surface = body.data.materials[0].node_tree
    shader = next(node for node in surface.nodes if node.type == "BSDF_PRINCIPLED")
    color_in = shader.inputs["Base Color"].links[0].from_node
    metallic_in = shader.inputs["Metallic"].links[0].from_node
    orm_in = metallic_in.inputs["Color"].links[0].from_node
    albedo, orm = pixels(color_in.image), pixels(orm_in.image)
    rgb = albedo[:, :, :3]
    r, g, b = (rgb[:, :, channel].copy() for channel in range(3))
    metallic = orm[:, :, 2]
    roughness = orm[:, :, 1]
    metal = smooth(.43, .64, metallic)
    # The Tripo texture already paints the metal in silver and gold, but high metallic
    # values suppress its diffuse with the harbor's daytime lighting.
    silver = metal * (1 - smooth(.065, .17, r - b)) * smooth(.23, .42, g)
    gold = metal * smooth(.115, .24, r - b) * smooth(.055, .115, g - b)
    gold *= (1 - smooth(.18, .27, r - g)) * smooth(.45, .61, r)
    braid = smooth(.50, .68, g) * smooth(.043, .105, g - b)
    braid *= 1 - smooth(.106, .16, r - g)
    blue = smooth(.034, .07, b - r) * smooth(.035, .075, b - g) * (1 - metal)
    rgb[:] += (silver[..., None] * [.046, .054, .071]
               + gold[..., None] * [.088, .068, .020]
               + braid[..., None] * [.081, .074, .047])
    np.clip(rgb, 0, 1, out=rgb)
    metal_regrade = np.maximum(silver, gold)
    metallic[:] = metallic * (1 - metal_regrade) + .40 * silver + .44 * gold
    metallic[:] /= np.maximum(1, 1 - metal_regrade + silver + gold)
    metallic[:] += braid * (.08 - metallic)
    roughness[:] += silver * (.58 - roughness) + gold * (.48 - roughness)
    fabric = np.maximum(braid, blue)
    roughness[:] += fabric * (.74 - roughness)
    edited_color = pack_layer(color_in.image, "Paladin color bake", albedo)
    edited_color.file_format = "JPEG"
    # Color uses a high-quality opaque JPEG. Normal and material data stay lossless.
    with TemporaryDirectory(dir=output) as temporary:
        color_path = Path(temporary) / "paladin-albedo.jpg"
        edited_color.save(filepath=str(color_path), quality=98)
        color_in.image = bpy.data.images.load(str(color_path))
        color_in.image.pack()
        color_in.image.filepath = "//paladin-albedo.jpg"
    bpy.data.images.remove(edited_color)
    orm_in.image = pack_layer(orm_in.image, "Paladin restrained metal and matte cloth ORM", orm)
    orm_in.image.pack()


def build(args):
    source = args.source.resolve(strict=True)
    output = args.out.resolve()
    if sha256(source.read_bytes()).hexdigest() != args.source_sha256:
        raise ValueError("The source must match the approved editable Paladin containing the Morninglight mace")
    if output == source.parent:
        raise ValueError("Choose an output directory separate from the baseline master")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    body = bpy.data.objects["Tripo_Body"]
    reshape(body)
    regrade(body, output)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "paladin.blend"), compress=True)
    # Match the accepted Mace master export rather than using the muted editing preview.
    for obj in bpy.data.objects["Gear_alternate"].children:
        obj.hide_set(False)
    for track in body.parent.animation_data.nla_tracks:
        track.mute = False
    bpy.ops.export_scene.gltf(
        filepath=str(output / "paladin.glb"), export_format="GLB",
        export_animations=True, export_animation_mode="NLA_TRACKS",
        export_anim_slide_to_zero=True, export_frame_range=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_cameras=False, export_lights=False,
    )


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--source-sha256", required=True)
    parser.add_argument("--out", type=Path, required=True)
    build(parser.parse_args(sys.argv[sys.argv.index("--") + 1:]))
