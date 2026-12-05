"""Assemble the old ferry and shoreline prop candidates as an editable art scene."""

import json
from math import pi, tan
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2] / "assets_raw" / "world" / "harbor"
output = root / "pilot" / "shore-rescue"
layout = json.loads((output / "ferry-layout.json").read_text(encoding="utf-8"))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Shoreline art study — old ferry"
scene.unit_settings.system = "METRIC"


def world(game_position):
    """Express Babylon's X/height/Z as the harbor Blender file's X/Y/height."""
    x, y, z = game_position
    return x, z, y


def link_scenes(file, names=None):
    with bpy.data.libraries.load(str(file), link=True, relative=True) as (library, destination):
        destination.scenes = names if names is not None else list(library.scenes)
    loaded = destination.scenes
    assert loaded and all(loaded), file
    return loaded


def instance(name, source_scene, position=(0, 0, 0), yaw=0, scale=1):
    linked = bpy.data.collections.new(name + " source objects")
    linked.use_fake_user = True
    for obj in source_scene.collection.all_objects:
        linked.objects.link(obj)
    mount = bpy.data.objects.new(name, None)
    scene.collection.objects.link(mount)
    mount.instance_type = "COLLECTION"
    mount.instance_collection = linked
    mount.location = world(position)
    mount.rotation_euler.z = yaw
    mount.scale = (scale,) * 3
    return mount


for name in ("stage", "route-land", "route-landmarks", "sky"):
    source, = link_scenes(root / (name + ".blend"))
    mount = instance(name, source, (*layout["camera"][:1], 0, layout["camera"][2]) if name == "sky" else (0, 0, 0))
    # The legacy headlands are superseded by the river banks in the game scene.
    if name == "stage":
        collection = mount.instance_collection
        collection.objects.unlink(collection.objects["Harbor_Headlands"])
        cutter = collection.objects["Harbor_Sailboat"]
        override = cutter.copy()
        override.location.x += 5.5
        collection.objects.unlink(cutter)
        collection.objects.link(override)

traveler, = link_scenes(root / "traveler.blend")
instance("Traveler scale reference", traveler, layout["traveler"], pi)
props = [prop for prop in layout["props"] if prop["asset"] != "ferry-lookdev"]
library = link_scenes(output / "shore-rescue-modules.blend", [prop["asset"] for prop in props])
for prop, source in zip(props, library, strict=True):
    instance(prop["asset"], source, prop["position"], pi - prop["yaw"], prop["scale"])

overlay, = link_scenes(output / "ferry-lookdev.blend")
instance("Ferry shore look development", overlay)

camera_data = bpy.data.cameras.new("Ferry review camera")
camera = bpy.data.objects.new(camera_data.name, camera_data)
scene.collection.objects.link(camera)
camera.location = world(layout["camera"])
camera.rotation_euler = (Vector(world(layout["target"])) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.sensor_fit = "VERTICAL"
camera_data.lens = camera_data.sensor_height / (2 * tan(layout["fov"] / 2))
camera_data.clip_start = 0.15
camera_data.clip_end = 200
scene.camera = camera
scene.render.resolution_x = 1525
scene.render.resolution_y = 763
scene.render.resolution_percentage = 100
scene.frame_set(26)
assert all(scene.objects.get(prop["asset"]) for prop in props)
bpy.context.preferences.filepaths.save_version = 0
assert bpy.ops.wm.save_as_mainfile(filepath=str(output / "ferry-staging.blend"), relative_remap=True, compress=True) == {"FINISHED"}
