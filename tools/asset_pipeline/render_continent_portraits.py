"""Render continent picker artwork from the normal playable GLBs.

Run from any directory:
blender -b --factory-startup --python tools/asset_pipeline/render_continent_portraits.py
Use -- barbarian (or another job) to refresh a single portrait.
"""

import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / "public/assets/world/harbor/heroes"
OUTPUT = ROOT / "src/ui/portraits"

# Azimuth away from the asset's -Y front, screen focus (X, height), and portrait height.
FRAMING = {
    "barbarian": (-24, 0, 1.49, 1.30),
    "paladin": (17, 0, 1.43, 1.16),
    "assassin": (-16, -0.04, 1.38, 0.98),
    "necromancer": (24, -0.10, 1.46, 1.15),
    "druid": (18, -0.02, 1.43, 1.06),
}


def aim(obj, point):
    obj.rotation_euler = (point - obj.location).to_track_quat("-Z", "Y").to_euler()


def area_light(name, position, point, power, color, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.color = color
    data.shape = "DISK"
    data.size = size
    light = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(light)
    light.location = position
    aim(light, point)


def render(job):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(MODELS / f"{job}-tripo.glb"))
    alternate = bpy.data.objects.get("Gear_alternate")
    if alternate is None:
        # Blender's glTF importer can turn sockets into bones.
        alternate_meshes = [
            obj for obj in bpy.data.objects if obj.parent_bone == "Gear_alternate"
        ]
    else:
        alternate_meshes = [alternate, *alternate.children_recursive]
    for obj in alternate_meshes:
        obj.hide_render = True

    scene = bpy.context.scene
    for obj in scene.objects:
        if obj.animation_data:
            for track in obj.animation_data.nla_tracks:
                track.mute = track.name != "Idle"
    scene.frame_set(12)
    scene.world = bpy.data.worlds.new("Studio")
    ambient = scene.world.node_tree.nodes.get("Background")
    ambient.inputs["Color"].default_value = (0.40, 0.49, 0.61, 1)
    ambient.inputs["Strength"].default_value = 0.28

    degrees, focus_x, focus_z, portrait_height = FRAMING[job]
    angle = math.radians(degrees)
    facing = Vector((math.sin(angle), -math.cos(angle), 0))
    side = Vector((-facing.y, facing.x, 0))
    target = Vector((focus_x, 0, focus_z))
    camera_data = bpy.data.cameras.new("Picker portrait")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = portrait_height
    camera = bpy.data.objects.new("Picker portrait", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = target + 3.8 * facing + Vector((0, 0, 0.17))
    aim(camera, target)
    scene.camera = camera
    area_light("Warm key", target + 2.0 * facing - 1.8 * side + Vector((0, 0, 2.0)),
               target, 280, (1.0, 0.91, 0.79), 2.0)
    area_light("Fill", target + 1.9 * facing + 1.6 * side + Vector((0, 0, 0.65)),
               target, 100, (0.80, 0.90, 1.0), 2.2)
    area_light("Rim", target - 1.1 * facing + 1.05 * side + Vector((0, 0, 1.7)),
               target, 300, (0.83, 0.94, 1.0), 1.6)

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = 288
    scene.render.resolution_y = 360
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 86
    scene.render.filepath = str(OUTPUT / f"{job}.webp")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    jobs = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else FRAMING
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for job in jobs:
        render(job)
