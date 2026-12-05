"""Author the P1 architecture material library with packed editable Blender swatches.

Run from the repository with Blender --background --python this_file.py.
Color and relief maps tile independently. Babylon shares them across unchanged
building meshes, keeping collision and the older harbor scene intact.
"""

from pathlib import Path

import bpy
import numpy as np


ROOT = Path(__file__).resolve().parents[2]
MAPS = ROOT / "src/data/world/building-materials"
MASTER = ROOT / "assets_raw/world/harbor/pilot/continent-building-materials.blend"
SIZE = 512
TAU = 2 * np.pi
u, v = np.meshgrid(np.arange(SIZE) / SIZE, np.arange(SIZE) / SIZE)


def noise(frequency, seed):
    """Interpolated periodic noise for broad paint patches and small chips."""
    palette = np.random.default_rng(seed).random((frequency, frequency), dtype=np.float32)
    px, py = u * frequency, v * frequency
    ix, iy = px.astype(int), py.astype(int)
    wx, wy = px - ix, py - iy
    wx, wy = wx * wx * (3 - 2 * wx), wy * wy * (3 - 2 * wy)
    bottom = palette[iy, ix] * (1 - wx) + palette[iy, (ix + 1) % frequency] * wx
    top = palette[(iy + 1) % frequency, ix] * (1 - wx) + palette[(iy + 1) % frequency, (ix + 1) % frequency] * wx
    return bottom * (1 - wy) + top * wy


cloud = noise(5, 51)
patches = noise(17, 19)
sand = noise(83, 53)
pores = noise(137, 73)
chips = np.clip((pores - 0.61) * 2.9, 0, 1)
fleck = (sand - 0.48) + 0.22 * (pores - 0.5)


def tint(level, rgb):
    return level[:, :, None] * np.array(rgb, dtype=np.float32)


def lay_courses(rows, cols, seam):
    """Return inset course and staggered joins with rough, chipped edges."""
    row = (v * rows).astype(int)
    y = (v * rows) % 1
    x = ((u + 0.5 * (row % 2) / cols) * cols) % 1
    col = ((u + 0.5 * (row % 2) / cols) * cols).astype(int) % cols
    edge = np.minimum(np.minimum(y, 1-y), np.minimum(x, 1-x))
    inset = np.clip((edge - seam - 0.048 * (patches - 0.5) - 0.021 * chips) * 10, 0, 1)
    return row, col, x, y, inset


def surface_images(name, rgb, height, strength):
    gx = (np.roll(height, 1, 1) - np.roll(height, -1, 1)) * strength
    gy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * strength
    norm = np.sqrt(gx * gx + gy * gy + 1)
    normals = np.stack((0.5 + 0.5 * gx / norm, 0.5 + 0.5 * gy / norm, 0.5 + 0.5 / norm), axis=-1)
    normals = normals.reshape(SIZE // 2, 2, SIZE // 2, 2, 3).mean(axis=(1, 3))
    return image(name, rgb, False), image(name + "-normal", normals, True)


def image(name, channels, data_map):
    target = MAPS / f"{name}.png"
    # Blender's byte image pixels use encoded color. Mark normal maps as data.
    height, width, _ = channels.shape
    texture = bpy.data.images.new(name, width=width, height=height, alpha=False)
    if data_map:
        texture.colorspace_settings.name = "Non-Color"
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(channels, 0, 1)
    texture.pixels.foreach_set(rgba.ravel())
    texture.file_format = "PNG"
    texture.filepath_raw = str(target)
    texture.save()
    texture.pack()
    return texture


def course_stone():
    row, col, _, y, inset = lay_courses(4, 3, 0.031)
    colors = np.array([
        [0.64, 0.62, 0.52], [0.72, 0.65, 0.53], [0.72, 0.70, 0.59],
        [0.60, 0.62, 0.58], [0.67, 0.62, 0.52], [0.74, 0.71, 0.63],
        [0.63, 0.61, 0.53], [0.66, 0.67, 0.61], [0.59, 0.56, 0.48],
        [0.67, 0.63, 0.55], [0.62, 0.60, 0.54], [0.73, 0.69, 0.58],
    ])
    wash = np.clip(0.77 + 0.20 * cloud + 0.14 * patches - 0.11 * chips + 0.12 * fleck + 0.12 * y, 0, 1.15)
    face = colors[(row * 3 + col) % len(colors)] * wash[:, :, None]
    mortar = tint(0.75 + 0.18 * patches + 0.24 * fleck, (0.39, 0.39, 0.33))
    height = 0.84 * inset - 0.11 * chips + 0.23 * patches
    return surface_images("cut-ashlar", mortar * (1-inset[:, :, None]) + face * inset[:, :, None], height, 14)


def pitted_stone():
    seam = 0.41 + 0.59 * np.sin(TAU * (2 * u - 3 * v + 0.22 * cloud)) ** 2
    vein = np.maximum(seam - 0.90, 0) * (0.25 + patches)
    salt = np.maximum(cloud - 0.54, 0)
    light = 0.74 + 0.12 * cloud + 0.15 * patches + 0.19 * fleck - 0.19 * chips + vein
    base = tint(light, (0.89, 0.86, 0.77)) + tint(salt, (0.13, 0.12, 0.08))
    return surface_images("salt-limestone", base, 0.45 * patches + 0.19 * sand - 0.31 * chips + vein, 12)


def limewash():
    islands = np.clip((noise(9, 75) - 0.51) * 2.8 + 0.21 * chips, 0, 1)
    trowel = np.sin(TAU * (3 * u + 5 * v + 0.55 * patches))
    light = 0.88 + 0.17 * cloud + 0.05 * patches + 0.035 * trowel - 0.15 * chips
    paint = tint(light, (0.88, 0.81, 0.68)) - tint(islands, (0.069, 0.082, 0.094))
    return surface_images("chalk-limewash", paint, 0.15 * trowel + 0.43 * patches - 0.37 * chips, 9)


def timber():
    knots = sum(
        np.exp(-((np.sin(np.pi * (u - x)) * 3.6) ** 2 + (np.sin(np.pi * (v - y)) * 6.5) ** 2) * 3)
        for x, y in ((0.21, 0.43), (0.64, 0.72), (0.81, 0.13))
    )
    shape = 1.04 * np.sin(TAU * (2 * v + u)) + 1.65 * cloud + 1.45 * knots
    grain = np.sin(TAU * (17 * u) + shape) + 0.36 * np.sin(TAU * (37 * u - v) + shape)
    splinters = np.maximum(-grain - 0.68, 0) * (0.42 + patches)
    warm = 0.70 + 0.18 * cloud + 0.12 * patches + 0.16 * fleck + 0.075 * grain - 0.20 * splinters - 0.15 * knots
    return surface_images("split-oak", tint(warm, (0.83, 0.69, 0.52)),
                          0.28 * grain + 0.23 * fleck - 0.36 * splinters - 0.22 * knots, 7)


def tile_roof():
    row, col, x, y, inset = lay_courses(4, 5, 0.035)
    color_rng = np.random.default_rng(122)
    kiln = color_rng.uniform(0.75, 1.20, size=(4, 5))[row, col]
    ridge = np.sin(np.pi * x) ** 0.6
    brightness = kiln * (0.69 + 0.18 * ridge + 0.18 * y + 0.12 * patches + 0.13 * fleck)
    body = tint(brightness, (0.93, 0.86, 0.76))
    crevices = tint(0.80 + patches * 0.18, (0.31, 0.30, 0.29))
    height = (0.28 * ridge + y * 0.55 + 0.23) * inset - 0.15 * chips
    return surface_images("lapped-roof", crevices * (1-inset[:, :, None]) + body * inset[:, :, None], height, 13)


def swatch(name, maps, index):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.83
    base, normal = (nodes.new("ShaderNodeTexImage") for _ in range(2))
    base.image, normal.image = maps
    base.location, normal.location = (-510, 130), (-510, -220)
    relief = nodes.new("ShaderNodeNormalMap")
    relief.location = (-180, -210)
    relief.inputs["Strength"].default_value = 0.68
    links.new(base.outputs["Color"], shader.inputs["Base Color"])
    links.new(normal.outputs["Color"], relief.inputs["Color"])
    links.new(relief.outputs[0], shader.inputs["Normal"])
    bpy.ops.mesh.primitive_plane_add(size=2, location=((index % 3) * 2.3, -(index // 3) * 2.3, 0))
    panel = bpy.context.object
    panel.name = name
    panel.data.materials.append(material)


def build():
    MAPS.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for index, (name, recipe) in enumerate((
        ("Staggered dressed ashlar", course_stone),
        ("Pitted coastal limestone", pitted_stone),
        ("Mottled chalk limewash", limewash),
        ("Split oak grain", timber),
        ("Lapped roof courses", tile_roof),
    )):
        swatch(name, recipe(), index)
    bpy.context.scene.unit_settings.system = "METRIC"
    assert bpy.ops.wm.save_as_mainfile(filepath=str(MASTER), compress=True) == {"FINISHED"}


if __name__ == "__main__":
    build()
