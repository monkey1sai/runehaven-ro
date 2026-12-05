"""Paint restrained gold scrollwork on the tailored necromancer's coat tails."""

import argparse
import hashlib
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify
from refine_harbor_necromancer import atlas_positions


SOURCE_SHA = "bd8d00dbcd9b339dfd81bdb87ad3930bf4787906e7c36519bf73db7ed2898096"
ATLAS_SLOT = (slice(300, 385), slice(828, 1008))
ROWS = (0, .30, .63, .83, .964, 1)
COLUMNS = (0, .038, .24, .50, .75, .963, 1)


def painted_cloth():
    # Sample on the scale of the cloth, so each stroke has the same width
    # along the hem and up the slit even though the atlas rectangle is rotated.
    y, x = np.indices((85, 180), dtype=np.float32)
    u, v = (y + 300.5 - 311) / 64, (x + 828.5 - 844) / 146
    cloth = np.array((.127, .033, .082)) * np.ones((*x.shape, 1))
    soft_folds = .12 * np.cos(23*u + .85*v) - .15*np.exp(-((u-.79)/.09)**2)
    grain = .017 * np.sin(11*y + .18*x) * np.sin(9*x - .17*y)
    cloth *= (1 + soft_folds + grain)[..., None]

    # Place the scrollwork clear of the overlapping inner lining at Idle.
    ux, vy = (u-.11)*.28, v*.68
    mask = np.zeros_like(u)

    def curl(points, thickness):
        a, b, c, d = np.asarray(points) * (.28, .68)
        t = np.linspace(0, 1, 36)[:, None]
        sweep = (1-t)**3*a + 3*t*(1-t)**2*b + 3*(1-t)*t*t*c + t**3*d
        for index, (p, q) in enumerate(zip(sweep[:-1], sweep[1:])):
            delta = q-p
            projection = np.clip(((ux-p[0])*delta[0] + (vy-p[1])*delta[1]) / (delta @ delta), 0, 1)
            distance = np.hypot(ux-p[0]-projection*delta[0], vy-p[1]-projection*delta[1])
            taper = .58 + .42*np.sin(np.pi*index/(len(sweep)-2))
            np.maximum(mask, np.clip((thickness*taper - distance + .00155)/.0031, 0, 1), out=mask)

    # A parted vine rises from the inner hem. Short return strokes are open
    # curls and give the two mirrored rear panels the reference's scrollwork.
    curl(((.050, .972), (.117, .901), (.346, .783), (.272, .699)), .0038)
    curl(((.272, .699), (.246, .668), (.185, .671), (.204, .703)), .0035)
    curl(((.204, .703), (.218, .720), (.265, .713), (.243, .696)), .0035)
    curl(((.128, .900), (.101, .853), (.135, .793), (.167, .807)), .0035)
    curl(((.167, .807), (.208, .824), (.124, .867), (.138, .831)), .0029)
    curl(((.186, .870), (.335, .874), (.478, .813), (.413, .789)), .0038)
    curl(((.413, .789), (.366, .766), (.314, .798), (.361, .807)), .0030)
    curl(((.065, .956), (.210, .931), (.311, .947), (.349, .904)), .0038)
    curl(((.349, .904), (.399, .859), (.533, .883), (.455, .908)), .0032)

    side = np.exp(-((u - .042 + .008*np.sin(v*4))/.014)**2)
    end = np.exp(-((v - .980 - .002*np.sin(u*19))/.0058)**2)
    mask = np.maximum(mask*.86, np.maximum(side*.64, end*.55))
    gold = np.array((.43, .238, .104)) + .031*np.sin(u*20 + v*31)[..., None]
    return cloth*(1-mask[..., None]) + gold*mask[..., None]


def add_atlas_slot(body):
    material, = body.data.materials
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    base = shader.inputs["Base Color"].links[0].from_node.image
    normal = shader.inputs["Normal"].links[0].from_node.inputs["Color"].links[0].from_node.image
    roughness = shader.inputs["Roughness"].links[0].from_node.inputs["Color"].links[0].from_node.image
    atlas = atlas_positions(body, (1024, 1024))
    if np.isfinite(atlas[294:391, 822:1014, 0]).any():
        raise ValueError("The reserved coat patch would overwrite a sampled body atlas texel")
    linear = painted_cloth()
    # Existing garment pigments are linear vertex colors. The packed albedo
    # atlas stores sRGB values and glTF converts that texture back on sampling.
    srgb = np.where(linear <= .0031308, 12.92*linear, 1.055*linear**(1/2.4) - .055)
    for image, value in ((base, srgb), (normal, (.5, .5, 1)), (roughness, (1, .82, 0))):
        if tuple(image.size) != (1024, 1024):
            raise ValueError("The original packed atlas resolution changed")
        pixels = np.empty(1024*1024*4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        patch = pixels.reshape(1024, 1024, 4)[ATLAS_SLOT]
        patch[..., :3] = value
        patch[..., 3] = 1
        image.pixels.foreach_set(pixels)
        image.update()
        image.pack()
    return material


def map_tail(garment, coat_material):
    mesh = garment.data
    if (len(mesh.vertices), len(mesh.polygons)) != (106, 90):
        raise ValueError(f"{garment.name} no longer matches the tailored coat")
    # Only the original raised gold strokes are discarded. All 84 skin-weighted
    # shell vertices, boundary edges and lining faces remain in their original pose.
    shell = bmesh.new()
    shell.from_mesh(mesh)
    shell.verts.ensure_lookup_table()
    bmesh.ops.delete(shell, geom=list(shell.verts)[84:], context="VERTS")
    shell.to_mesh(mesh)
    shell.free()
    assert (len(mesh.vertices), len(mesh.polygons)) == (84, 82)
    mesh.materials.append(coat_material)
    texture = mesh.uv_layers.new(name="CoatAtlas")
    colors = mesh.color_attributes["GearColor"]
    for face in list(mesh.polygons)[:30]:
        face.material_index = 1
        for index in face.loop_indices:
            row, col = divmod(mesh.loops[index].vertex_index, len(COLUMNS))
            texture.uv[index].vector = ((844 + ROWS[row]*146)/1024, (311 + COLUMNS[col]*64)/1024)
            colors.data[index].color = (1, 1, 1, 1)
    mesh.update()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_blend", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source = args.source_blend.resolve(strict=True)
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA:
        raise ValueError("Use the combined tailored coat and Frostbone Blender source from b33d203")
    output = args.output.resolve()
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Use an isolated candidate path")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects["Tripo_Body"]
    cloth = add_atlas_slot(body)
    for plane in ("Front", "Rear"):
        for side in ("L", "R"):
            map_tail(bpy.data.objects[f"Coat_{plane}_{side}"], cloth)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "necromancer.blend"))
    for gear in bpy.data.objects["Gear_alternate"].children:
        gear.hide_set(False)
    for track in body.parent.animation_data.nla_tracks:
        track.mute = False
    target = output / "necromancer.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(target, expected_offhand=False)


if __name__ == "__main__":
    main()
