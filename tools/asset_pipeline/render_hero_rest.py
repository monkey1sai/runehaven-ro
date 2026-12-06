"""Render the release GLB bind pose in isolated Blender, without held gear."""

import hashlib
import json
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


VIEWS = {"front": (0, -1, 0), "side": (1, 0, 0), "back": (0, 1, 0)}
GEAR_NODES = {"Gear_primary", "Gear_alternate", "Gear_offhand"}


def attached_gear(obj):
    while obj is not None:
        if obj.name in GEAR_NODES:
            return True
        obj = obj.parent
    return False


def render(glb, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    scene = bpy.context.scene
    for obj in scene.objects:
        obj.animation_data_clear()
    rigs = [obj for obj in scene.objects if obj.type == "ARMATURE"]
    if len(rigs) != 1:
        raise ValueError(f"Expected one skeleton in {glb.name}")
    rig = rigs[0]
    rig.data.pose_position = "REST"
    widgets = {bone.custom_shape for bone in rig.pose.bones if bone.custom_shape}
    meshes = [obj for obj in scene.objects if obj.type == "MESH" and obj not in widgets]
    visible = [obj for obj in meshes if not attached_gear(obj)]
    hidden = sorted(obj.name for obj in meshes if attached_gear(obj))
    if len(hidden) < 2 or not visible:
        raise ValueError(f"Could not identify body and at least both primary weapons in {glb.name}")
    for obj in widgets:
        obj.hide_render = True
    for obj in meshes:
        obj.hide_render = obj.name in hidden
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    vertices = []
    for mesh in visible:
        evaluated = mesh.evaluated_get(depsgraph)
        instance = evaluated.to_mesh()
        try:
            vertices.extend(evaluated.matrix_world @ vertex.co for vertex in instance.vertices)
        finally:
            evaluated.to_mesh_clear()
    if not vertices:
        raise ValueError(f"No evaluated body vertices in {glb.name}")
    bottom = min(point.z for point in vertices)
    top = max(point.z for point in vertices)
    height = top - bottom
    center = Vector((0, 0, (top + bottom) / 2))

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 512
    scene.render.resolution_y = 620
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("Neutral studio")
    scene.world.use_nodes = True
    background = next(node for node in scene.world.node_tree.nodes if node.type == "BACKGROUND")
    background.inputs["Color"].default_value = (0.8, 0.8, 0.8, 1)
    background.inputs["Strength"].default_value = 0.8

    camera = bpy.data.objects.new("Orthographic camera", bpy.data.cameras.new("Camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = height * 1.17
    output.mkdir(parents=True, exist_ok=True)
    projections = {}
    for view, offset in VIEWS.items():
        camera.location = center + Vector(offset) * height * 3
        camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.view_layer.update()
        projections[view] = {
            "topPx": (1 - world_to_camera_view(scene, camera, Vector((0, 0, top))).y) * scene.render.resolution_y,
            "groundPx": (1 - world_to_camera_view(scene, camera, Vector((0, 0, bottom))).y) * scene.render.resolution_y,
        }
        scene.render.filepath = str(output / f"{view}.png")
        bpy.ops.render.render(write_still=True)
    joints = {name: list(rig.matrix_world @ rig.data.bones[name].head_local)
              for name in ("Head", "Pelvis", "Shoulder_L", "Elbow_L", "Grip_L",
                           "Shoulder_R", "Elbow_R", "Grip_R", "Hip_L", "Hip_R",
                           "Knee_L", "Knee_R", "Boot_L", "Boot_R")}
    with glb.open("rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
    (output / "rest.json").write_text(json.dumps({
        "glb": glb.name, "glbSha256": digest, "blenderVersion": bpy.app.version_string,
        "rest": True, "unit": "metres", "groundZ": bottom, "height": height,
        "bodyMeshes": sorted(obj.name for obj in visible), "hiddenGearMeshes": hidden,
        "excludedRigWidgets": sorted(obj.name for obj in widgets),
        "projections": projections,
        "worldJoints": joints,
    }, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1:]
    if len(arguments) < 2:
        raise SystemExit("Usage: blender -b --python render_hero_rest.py -- OUTPUT_DIR HERO.glb [HERO.glb ...]")
    root, *inputs = map(Path, arguments)
    for path in inputs:
        render(path.resolve(), (root / path.stem.removesuffix("-tripo")).resolve())
