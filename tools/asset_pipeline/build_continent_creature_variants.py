"""Derive the mineral and frost variants from the production rigged creatures in Blender."""
from pathlib import Path
import math
import sys

import bpy
import numpy as np
from mathutils import Vector


def tint_surface(material, species):
    image_node = next(node for node in material.node_tree.nodes
                      if node.type == 'TEX_IMAGE' and node.image.name.startswith('Color_'))
    source = image_node.image
    values = np.empty(len(source.pixels), dtype=np.float32)
    source.pixels.foreach_get(values)
    rgba = values.reshape((-1, 4))
    luminance = rgba[:, :3] @ np.array([0.27, 0.58, 0.15], dtype=np.float32)
    if species == 'mine-beetle':
        rgba[:, :3] = np.array([0.065, 0.085, 0.14]) + luminance[:, None] * np.array([0.37, 0.45, 0.62])
    else:
        frost = np.clip((luminance + 0.13) ** 0.74, 0, 1)
        rgba[:, :3] = np.array([0.16, 0.23, 0.34]) + frost[:, None] * np.array([0.75, 0.75, 0.65])
    variant = bpy.data.images.new(species + ' albedo', *source.size, alpha=True)
    variant.pixels.foreach_set(values)
    variant.update()
    variant.pack()
    image_node.image = variant
    material.name = species + ' hand-painted PBR'


def solid_material(name, color, roughness, metal, emission=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*color, 1)
    shader = next(node for node in material.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Emission Color'].default_value = (*color, 1)
    shader.inputs['Emission Strength'].default_value = emission
    return material


def facet(armature, bone, material, title, root, tip, width, depth, sides):
    root = Vector(root)
    tip = Vector(tip)
    rise = tip - root
    side = rise.normalized().cross(Vector((0, 1, 0))).normalized()
    other = rise.normalized().cross(side)
    vertices = []
    for height, spread in ((0, 0.69), (0.28, 1), (0.72, 0.77)):
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            vertices.append(root + rise * height + spread * (side * math.cos(angle) * width + other * math.sin(angle) * depth))
    vertices.append(tip)
    faces = [tuple(reversed(range(sides)))]
    for row in range(2):
        for i in range(sides):
            a = row * sides + i
            b = row * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    for i in range(sides):
        faces.append((2 * sides + i, 2 * sides + (i + 1) % sides, 3 * sides))
    mesh = bpy.data.meshes.new(title)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    attachment = bpy.data.objects.new(title, mesh)
    bpy.context.scene.collection.objects.link(attachment)
    mesh.materials.append(material)
    transform = attachment.matrix_world.copy()
    attachment.parent = armature
    attachment.parent_type = 'BONE'
    attachment.parent_bone = bone
    bpy.context.view_layer.update()
    attachment.matrix_world = transform
    return attachment


def merge_facets(attachments, name):
    bpy.ops.object.select_all(action='DESELECT')
    for attachment in attachments:
        attachment.select_set(True)
    bpy.context.view_layer.objects.active = attachments[0]
    bpy.ops.object.join()
    bpy.context.object.name = name


def build(source, folder, species):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.scene.frame_set(1)
    arm = next(obj for obj in bpy.context.scene.objects if obj.type == 'ARMATURE')
    surface = next(obj for obj in bpy.context.scene.objects if obj.name == 'Tripo_Surface')
    tint_surface(surface.data.materials[0], species)
    previous_pose = arm.data.pose_position
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()

    if species == 'mine-beetle':
        bpy.context.view_layer.objects.active = surface
        reduction = surface.modifiers.new('Keep crystals inside the creature triangle budget', 'DECIMATE')
        reduction.ratio = 0.92
        bpy.ops.object.modifier_apply(modifier=reduction.name)
        mineral = solid_material('Chalcedony crystal and inner shell', (0.16, 0.73, 0.52), 0.37, 0.23, 0.23)
        for obj in bpy.context.scene.objects:
            if obj.type == 'MESH':
                for i, material in enumerate(obj.data.materials):
                    if material.name.startswith('Dorsal armor'):
                        obj.data.materials[i] = mineral
        for side, direction in (('L', -1), ('R', 1)):
            shards = []
            for index, (x, y, z, height, radius) in enumerate([
                (0.22, -0.17, 0.88, 0.36, 0.095), (0.34, 0.06, 0.83, 0.27, 0.077),
                (0.17, 0.25, 0.85, 0.21, 0.062), (0.41, -0.22, 0.79, 0.16, 0.054),
            ]):
                shards.append(facet(arm, f'shell_{side}', mineral, f'Ore prism {side}{index}', (direction * x, y, z),
                                    (direction * (x + 0.075), y + 0.072, z + height), radius, radius * 0.78, 5))
            merge_facets(shards, f'Ore cluster {side}')
    else:
        ice = solid_material('Glacier-blue rime feathers', (0.40, 0.78, 0.92), 0.56, 0.04)
        crest = []
        for i, (y, z, height) in enumerate(((-0.18, 1.47, 0.21), (-0.09, 1.49, 0.29), (0.01, 1.47, 0.25))):
            crest.append(facet(arm, 'head', ice, f'Ice crest plume {i}', (0, y, z),
                               (0, y + 0.19, z + height), 0.047, 0.031, 4))
        merge_facets(crest, 'Three rime crest plumes')
        for side, direction in (('L', -1), ('R', 1)):
            shoulder = []
            for i in range(4):
                y = -0.06 + i * 0.092
                z = 0.98 - i * 0.035
                shoulder.append(facet(arm, f'wing_{side}', ice, f'Rime shoulder feather {side}{i}', (direction * 0.16, y, z),
                                       (direction * (0.35 - i * 0.015), y + 0.16, z - 0.18), 0.07, 0.035, 4))
            merge_facets(shoulder, f'Rime shoulder mantle {side}')

    arm.data.pose_position = previous_pose
    bpy.context.view_layer.update()
    folder.mkdir(parents=True, exist_ok=False)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'creature.blend'))
    bpy.ops.export_scene.gltf(filepath=str(folder / 'creature.glb'), export_format='GLB',
                             export_animations=True, export_animation_mode='NLA_TRACKS',
                             export_anim_slide_to_zero=True, export_image_format='AUTO', export_yup=True)


if __name__ == '__main__':
    root = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    pilot = root / 'assets_raw' / 'world' / 'harbor' / 'pilot'
    build(pilot / 'shore-quality' / 'millstone-beetle-front-window' / 'creature.blend',
          pilot / 'continent-mineral-beetle', 'mine-beetle')
    build(pilot / 'mooring-heron' / 'creature.blend', pilot / 'continent-frost-heron', 'frost-heron')
