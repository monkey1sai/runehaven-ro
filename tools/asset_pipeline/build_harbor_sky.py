"""Build the original harbor backdrop with Blender's bundled Python."""

import json
from math import cos, pi, sin
from pathlib import Path
from struct import unpack_from
from tempfile import TemporaryDirectory

import bpy
import numpy as np


REPO = Path(__file__).resolve().parents[2]
SOURCE = REPO / "assets_raw/world/harbor/sky.blend"
RUNTIME = REPO / "public/assets/world/harbor/sky.glb"
WIDTH, HEIGHT = 3072, 768
DISTANCE, SECTORS = 102, 64
BOTTOM, TOP = -25, 75


def smooth(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, weight):
    weight = weight[..., None]
    return a * (1 - weight) + b * weight


def noise(grid, x, y):
    """Sample a seeded grid with smooth interpolation at fractional positions."""
    column, row = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = smooth(0, 1, x - column), smooth(0, 1, y - row)
    column, row = column % (grid.shape[1] - 1), row % (grid.shape[0] - 1)
    lower = (1 - u) * grid[row, column] + u * grid[row, column + 1]
    upper = (1 - u) * grid[row + 1, column] + u * grid[row + 1, column + 1]
    return (1 - v) * lower + v * upper


def paint_sky():
    """Paint broad, sheared cloud banks over a dawn gradient in display sRGB."""
    angle = np.linspace(-np.pi, np.pi, WIDTH)[None, :]
    x = DISTANCE * np.sin(angle) + 68 * (1 - np.cos(angle))
    h = np.linspace(BOTTOM, TOP, HEIGHT)[:, None] + 1.4
    rng = np.random.default_rng(3389)
    grid = rng.random((257, 257))

    light = np.exp(-((x + 56) / 96) ** 2) * (0.55 + 0.45 * np.cos(angle))
    horizon = mix(np.array([186, 202, 211]), np.array([235, 207, 172]), light)
    lower_blue = mix(np.array([140, 168, 187]), np.array([175, 187, 193]), light)
    sky = mix(horizon, lower_blue, smooth(-1, 21, h))
    sky = mix(sky, np.array([105, 140, 164]), smooth(16, 71, h))

    flow = noise(grid, x / 58 + 12, h / 19 + 26)
    flecks = noise(grid, (x + h * 4) / 9 + 55, h / 1.9 + 3)
    lift = h + x * 0.032 + (flow - 0.5) * 6 + (flecks - 0.5) * 1.1
    billows = (
        noise(grid, (x + h * 2) / 32 + 4, lift / 4.7 + 16) * 0.57
        + noise(grid, (x + h * 3) / 16 + 19, lift / 2.8 + 7) * 0.29
        + flecks * 0.14
    )
    high_bank = np.exp(-((lift - 12) / 6.8) ** 2) * np.exp(-((x + 7) / 89) ** 2)
    drift = np.exp(-((lift - 29) / 9) ** 2) * np.exp(-((x - 69) / 102) ** 2)
    cloud = smooth(0.46, 0.71, billows) * (high_bank * 0.92 + drift * 0.50)
    shadow = noise(grid, (x + h * 2 - 6) / 32 + 4, (lift - 1.5) / 4.7 + 16)
    highlight = smooth(0.03, 0.31, billows - shadow + 0.21 + light * 0.04)
    shade_color = np.array([148, 163, 180])
    lit_color = mix(np.array([225, 228, 220]), np.array([253, 227, 196]), light)
    cloud_color = mix(shade_color, lit_color, highlight)
    sky = mix(sky, cloud_color, cloud)

    # Thin broken brushstrokes sit lower and warm up toward the left-hand light.
    seams = noise(grid, x / 53 + 104, (h + x * 0.008) / 1.7 + 40)
    seams = 0.79 * seams + 0.21 * flecks
    vapor = smooth(0.49, 0.82, seams) * np.exp(-((h - 4.9) / 4.9) ** 2)
    blush = mix(np.array([211, 217, 213]), np.array([250, 219, 184]), light)
    sky = mix(sky, blush, vapor * 0.55)
    return np.clip((sky + (flecks[..., None] - 0.5) * 1.2) / 255, 0, 1)


def bake_image(scene, path):
    rgb = paint_sky()
    rgba = np.ones((HEIGHT, WIDTH, 4), dtype=np.float32)
    rgba[..., :3] = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    source = bpy.data.images.new("Sky paint bake", WIDTH, HEIGHT, alpha=False, float_buffer=True)
    source.pixels.foreach_set(rgba.ravel())
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 96
    source.save_render(str(path), scene=scene)
    bpy.data.images.remove(source)
    image = bpy.data.images.load(str(path))
    image.name = "Harbor dawn — painted clouds"
    image.pack()
    return image


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    backdrop = bpy.data.collections.new("COL_Harbor_Sky")
    scene.collection.children.link(backdrop)
    mesh = bpy.data.meshes.new("Harbor_Sky_Panorama")
    vertices, faces = [], []
    for i in range(SECTORS):
        angle = 2 * pi * i / SECTORS - pi
        for height in (BOTTOM, TOP):
            vertices.append((DISTANCE * sin(angle), DISTANCE * cos(angle), height))
        a, b = 2 * i, 2 * ((i + 1) % SECTORS)
        faces.append((a, b, b + 1, a + 1))
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new().uv
    for face in mesh.polygons:
        left, right = face.index / SECTORS, (face.index + 1) / SECTORS
        for i, coord in zip(face.loop_indices, ((left, 0), (right, 0), (right, 1), (left, 1))):
            uv[i].vector = coord
    sky = bpy.data.objects.new("Harbor_Sky", mesh)
    backdrop.objects.link(sky)

    material = bpy.data.materials.new("MAT_Harbor_Dawn")
    material.use_backface_culling = True
    nodes = material.node_tree.nodes
    nodes.clear()
    texture = nodes.new("ShaderNodeTexImage")
    texture.extension = "EXTEND"
    emission = nodes.new("ShaderNodeEmission")
    light_path = nodes.new("ShaderNodeLightPath")
    camera_only = nodes.new("ShaderNodeMixShader")
    output = nodes.new("ShaderNodeOutputMaterial")
    texture.location = (-580, 80)
    light_path.location = (-580, -260)
    emission.location = (-250, 80)
    camera_only.location = (-40, 80)
    output.location = (150, 80)
    # Blender's glTF exporter recognizes this camera-ray wiring as unlit.
    material.node_tree.links.new(texture.outputs["Color"], emission.inputs["Color"])
    material.node_tree.links.new(light_path.outputs["Is Camera Ray"], camera_only.inputs[0])
    material.node_tree.links.new(emission.outputs[0], camera_only.inputs[2])
    material.node_tree.links.new(camera_only.outputs[0], output.inputs["Surface"])
    mesh.materials.append(material)

    with TemporaryDirectory(dir=SOURCE.parent) as work:
        texture.image = bake_image(scene, Path(work) / "harbor-dawn.jpg")
        texture.image.filepath = "//harbor-dawn.jpg"
        bpy.context.view_layer.objects.active = sky
        sky.select_set(True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)
        bpy.ops.export_scene.gltf(filepath=str(RUNTIME), use_selection=True, export_image_format="AUTO")

    payload = RUNTIME.read_bytes()
    manifest_size, = unpack_from("<I", payload, 12)
    manifest = json.loads(payload[20:20 + manifest_size])
    assert payload[:4] == b"glTF" and len(payload) < 1_000_000
    assert [node["name"] for node in manifest["nodes"]] == ["Harbor_Sky"]
    assert "KHR_materials_unlit" in manifest["materials"][0]["extensions"]
    assert manifest["images"][0]["mimeType"] == "image/jpeg"
    assert "bufferView" in manifest["images"][0]
    print(f"Verified harbor panorama: {len(payload):,} bytes, {SECTORS} inward faces, embedded JPEG")


if __name__ == "__main__":
    build()
