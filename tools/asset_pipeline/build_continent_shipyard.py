"""Build the bay repair yard and its shore-aligned haulway in Blender."""

import json
from math import ceil, cos, pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from continent_environment import Surface

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "assets_raw/world/harbor/pilot/continent-shipyard"
surface = Surface(json.loads((ROOT / "src/data/world/continent-surface.json").read_text()))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = "METRIC"

with bpy.data.libraries.load(str(ROOT / "assets_raw/world/harbor/pilot/landmark-modules/harbor-landmark-modules.blend"),
                            link=False) as (_, incoming):
    incoming.materials = ["Honey cedar", "Cream-cut limestone"]
cedar, rock = incoming.materials


def material(name, rgb):
    value = bpy.data.materials.new(name)
    value.use_nodes = True
    value.diffuse_color = (*rgb, 1)
    shader = next(node for node in value.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = value.diffuse_color
    shader.inputs["Roughness"].default_value = .82
    return value


tar = material("Tar-darkened oak", (.15, .066, .033))
iron = material("Riveted iron", (.095, .115, .124))
rope = material("Flax towline", (.48, .29, .12))
paint = material("Shipyard sea-green paint", (.035, .26, .26))

origin = Vector((-95, 73))
out = Vector((-121, 5))
axis = (out - origin).normalized()
side = Vector((-axis.y, axis.x))
length = (out - origin).length


def terrain(distance, across):
    x, y = origin + axis * distance + side * across
    return surface.sample(x, y)


def at(distance, across, height):
    x, y = axis * distance + side * across
    return Vector((x, y, height))


def mesh(name, vertices, faces, mat):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(vertices, [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.scene.collection.objects.link(obj)
    geometry.materials.append(mat)
    uv = geometry.uv_layers.new()
    for face in geometry.polygons:
        for loop_index in face.loop_indices:
            v = geometry.vertices[geometry.loops[loop_index].vertex_index].co
            u = v.xy.dot(side) if abs(face.normal.xy.dot(axis)) > .65 else v.xy.dot(axis)
            uv.data[loop_index].uv = (u * 1.7, (v.xy.dot(side) if abs(face.normal.z) > .6 else v.z) * 1.25)
    return obj


def beam(name, a, b, width, thickness, mat):
    along = (b - a).normalized()
    across = along.cross(Vector((0, 0, 1)))
    if across.length < .05:
        across = Vector((1, 0, 0))
    across.normalize()
    vertical = across.cross(along)
    rim = (-across * width / 2 - vertical * thickness / 2, across * width / 2 - vertical * thickness / 2,
           across * width / 2 + vertical * thickness / 2, -across * width / 2 + vertical * thickness / 2)
    faces = [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i + 4, (i + 1) % 4 + 4, (i + 1) % 4, i) for i in range(4)]
    return mesh(name, [point + corner for point in (a, b) for corner in rim], faces, mat)


def cylinder(name, a, b, radius, mat):
    ray = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=ray.length, location=(a + b) / 2)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = ray.to_track_quat('Z', 'Y').to_euler()
    obj.data.materials.append(mat)


def merged(label):
    pieces = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH' and obj.parent is None]
    groups = {}
    for obj in pieces:
        groups.setdefault(obj.data.materials[0], []).append(obj)
    holder = bpy.data.objects.new(label, None)
    bpy.context.scene.collection.objects.link(holder)
    for mat, group in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        bpy.ops.object.join()
        batch = bpy.context.object
        batch.name = label + '_' + mat.name
        batch.parent = holder


def grade(distance):
    # Hold both rails above the cross-slope while keeping the carriage level sideways.
    return max(terrain(distance, across) for across in (-1.17, 1.17)) + .10


samples = [i * length / ceil(length / 1.25) for i in range(ceil(length / 1.25) + 1)]
for index, (start, end) in enumerate(zip(samples, samples[1:])):
    for across in (-1.04, 1.04):
        beam("Scarf-jointed timber rail", at(start, across, grade(start)),
             at(end, across, grade(end)), .18, .16, tar)
    if index % 2 == 0:
        beam("Recessed cross tie", at(start, -1.48, grade(start) - .13),
             at(start, 1.48, grade(start) - .13), .23, .24, cedar)
    # The last section is a plank slipway. Its lower rungs are under the real sea plane.
    if end > length - 13:
        for row in (0, .5):
            distance = start + row * (end - start)
            beam("Spaced slipway tread", at(distance, -1.65, grade(distance) - .10),
                 at(distance, 1.65, grade(distance) - .10), .48, .21, cedar)
assert grade(0) > surface.water and grade(length) < surface.water
merged("Shipyard_Haulway")

bed = grade(0) + .29


def rib(distance, angle):
    shape = .22 + .78 * cos(distance * pi / 10)
    return at(distance, (1.63 + .16 * (1 - cos(angle))) * shape * sin(angle),
              bed + .91 * (1 - cos(angle)) + .38 * (abs(distance) / 5) ** 3)


for offset in (-3, -1.3, 1.3, 3):
    base = grade(max(0, offset))
    beam("Cradle cross stock", at(offset, -1.53, base + .05), at(offset, 1.53, base + .05), .31, .34, tar)
    for across in (-.93, .93):
        beam("Cradle knee", at(offset, across, base + .11), rib(offset, across * .8), .19, .24, cedar)
for offset in range(-4, 5):
    sweep = [rib(offset, i * pi / 12) for i in range(-6, 7)]
    for a, b in zip(sweep, sweep[1:]):
        beam("Exposed steamed rib", a, b, .11, .12, cedar)
for sign in (-1, 1):
    for row in range(4 if sign > 0 else 2):
        angle = sign * (.21 + row * .29)
        lower = [rib(distance / 2, angle) for distance in range(-10, 11)]
        upper = [rib(distance / 2, angle + sign * .31) for distance in range(-10, 11)]
        mesh("Partially fitted clinker strake", lower + upper,
             [(i, i + 1, i + 22, i + 21) if sign < 0 else (i + 21, i + 22, i + 1, i)
              for i in range(20)], paint if row == 3 else cedar if row % 2 == 0 else tar)
for position in (-3.6, 0, 3.6):
    cylinder("Reused net float", rib(position, 1.23), rib(position, 1.57), .095, rope)
beam("Heavy oak keel", rib(-5, 0), rib(-1, 0), .16, .22, tar)
beam("Heavy oak keel", rib(-1, 0), rib(5, 0), .16, .22, tar)
merged("Shipyard_Hull")

# Keep the working winch and skids to one side of the arrival and the low haulway.
for distance, across in ((1.5, -3.1), (5.2, -3.3), (length - 9, 2.6)):
    base = terrain(distance, across)
    for index in range(5):
        offset = across + (index - 2) * .27
        beam("Loading bay slat", at(distance - 1, offset, base + .12),
             at(distance + 1, offset, base + .12), .245, .18, cedar)
    for lateral in (-.43, .43):
        cylinder("Stone landing footing", at(distance, across + lateral, base - .23),
                 at(distance, across + lateral, base + .09), .22, rock)
    if distance == 1.5:
        for offset in (-.57, .57):
            beam("Winch trestle", at(distance, across + offset, base + .16),
                 at(distance, across + offset, base + .95), .20, .22, cedar)
        cylinder("Towing winch drum", at(distance, across - .63, base + .81),
                 at(distance, across + .63, base + .81), .24, iron)
        for offset in range(-3, 4):
            cylinder("Wound tow rope", at(distance, across + offset * .09, base + .81),
                     at(distance, across + offset * .09 + .038, base + .81), .276, rope)
        cylinder("Towline to the carriage", at(distance, across + .3, base + .76),
                 at(3.5, 0, bed + .17), .044, rope)
    else:
        for row in range(3):
            beam("Strapped spare board", at(distance - .7, across - .15 + row * .14, base + .29),
                 at(distance + .83, across - .15 + row * .14, base + .29), .135, .14, cedar)
        for offset in (-.29, .46):
            beam("Board strap", at(distance + offset, across - .27, base + .36),
                 at(distance + offset, across + .29, base + .36), .10, .03, iron)
merged("Shipyard_Loading")

TARGET.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(TARGET / "shipyard.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(TARGET / "shipyard.glb"), export_format="GLB")
