"""Build the editable WO3 creatures and their game GLBs with Blender Python."""

from argparse import ArgumentParser
from math import cos, pi, radians, sin
from pathlib import Path
from random import Random
from struct import unpack_from
import json
import sys

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import RUNTIME, SOURCE, batch, box, limb, material, mesh, shape


def color(name, rgb, roughness=0.82, metal=0, light=0):
    mat = material(name, rgb, roughness, metal)
    if light:
        bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = light
    return mat


def organic(name, mat, at, radii):
    segments, rings = (20, 12) if max(radii) >= 0.12 else (12, 8)
    obj = shape(name, bpy.ops.mesh.primitive_uv_sphere_add, mat, at, radii, segments=segments, ring_count=rings)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def taper(name, mat, start, end, radius, point, sides=9):
    obj = limb(name, mat, start, end, radius, point, sides)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return obj


def tube(name, mat, points, radii, sides=8):
    vertices, faces = [], []
    points = [Vector(point) for point in points]
    for index, (point, radius) in enumerate(zip(points, radii, strict=True)):
        direction = (points[min(index + 1, len(points) - 1)] - points[max(0, index - 1)]).normalized()
        tangent = direction.cross(Vector((0, 1, 0)))
        if tangent.length_squared < 0.001:
            tangent = direction.cross(Vector((0, 0, 1)))
        tangent.normalize()
        normal = direction.cross(tangent)
        for side in range(sides):
            angle = side * 2 * pi / sides
            vertices.append(point + radius * (cos(angle) * tangent + sin(angle) * normal))
        if index:
            for side in range(sides):
                old = (index - 1) * sides
                new = index * sides
                next_side = (side + 1) % sides
                faces.append((old + side, old + next_side, new + next_side, new + side))
    faces += [tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))]
    obj = mesh(name, vertices, faces, [mat])
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return obj


def collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[name]
    return group


def skeleton(root_name, joints):
    root = bpy.data.objects.new(root_name, None)
    bpy.context.collection.objects.link(root)
    arm = bpy.data.armatures.new(f"{root_name} joints")
    rig = bpy.data.objects.new(f"ARM_{root_name}", arm)
    bpy.context.collection.objects.link(rig)
    rig.parent = root
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, location in joints:
        bone = arm.edit_bones.new(name)
        bone.head = location
        bone.tail = Vector(location) + Vector((0, 0, 0.09))
        if parent:
            bone.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return root, rig


def bind(rig, joint, parts):
    if len(parts) > 1:
        batch(f"SM_{rig.name[4:]}_{joint}", parts)
    obj = parts[0]
    obj.name = f"SM_{rig.name[4:]}_{joint}"
    bpy.context.view_layer.update()
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = "BONE"
    obj.parent_bone = joint
    obj.matrix_world = world


def minion():
    bone = color("Bone | polished chalk", (0.68, 0.58, 0.39))
    worn = color("Bone | weathered ochre", (0.43, 0.33, 0.205))
    trim = color("Pitted bronze", (0.28, 0.16, 0.065), 0.56, 0.44)
    iron = color("Cold rusted steel", (0.22, 0.20, 0.19), 0.67, 0.38)
    edge = color("Ground steel bevel", (0.56, 0.53, 0.44), 0.58, 0.5)
    dark = color("Iron-stained recess", (0.035, 0.027, 0.042))
    rag = color("Grave violet linen", (0.16, 0.092, 0.255))
    light = color("Violet soul sparks", (0.32, 0.045, 0.72), 0.34, light=0.7)

    rider = [("body", None, (0, 0, 0.76)), ("ribs", "body", (0, 0, 0.89)),
             ("skull", "ribs", (0, -0.01, 1.31)), ("jaw", "skull", (0, 0.045, 1.405))]
    for sign, side in ((-1, "L"), (1, "R")):
        rider.extend([
            ("arm_" + side, "ribs", (sign * 0.215, 0.012, 1.215)),
            ("forearm_" + side, "arm_" + side, (sign * 0.316, 0, 0.978)),
            ("hand_" + side, "forearm_" + side, (sign * 0.353, -0.07, 0.754)),
            ("thigh_" + side, "body", (sign * 0.112, 0, 0.77)),
            ("shin_" + side, "thigh_" + side, (sign * 0.13, -0.05, 0.41)),
            ("foot_" + side, "shin_" + side, (sign * 0.15, 0, 0.104)),
        ])
    root, rig = skeleton("Skeleton_Minion", rider)
    pelvis = []
    for sign in (-1, 1):
        x = sign * 0.092
        pelvis.append(organic("Flared ilium", worn, (x, 0.017, 0.81), (0.095, 0.093, 0.086)))
        pelvis.append(organic("Hip socket", bone, (sign * 0.11, -0.023, 0.758), (0.047, 0.052, 0.049)))
    pelvis.extend([
        organic("Coccyx", bone, (0, 0.021, 0.795), (0.088, 0.08, 0.093)),
        organic("Leather waist strap", dark, (0, 0.008, 0.842), (0.194, 0.112, 0.038)),
        box("Bronze clasp", trim, (0, -0.11, 0.843), (0.089, 0.037, 0.057), 0.009),
    ])
    cloth_vertices = [
        (-0.083, -0.108, 0.83), (0.09, -0.108, 0.83), (-0.09, -0.121, 0.77), (0, -0.132, 0.765),
        (0.094, -0.107, 0.755), (-0.078, -0.13, 0.61), (-0.053, -0.141, 0.65),
        (0.012, -0.156, 0.60), (0.023, -0.145, 0.66), (0.083, -0.126, 0.625),
    ]
    cloth = mesh("Torn grave shroud", cloth_vertices, [(0, 2, 3, 1), (1, 3, 4), (2, 5, 6, 3),
                                                       (3, 6, 7, 8), (3, 8, 9, 4)], [rag])
    cloth.modifiers.new("Cloth thickness", "SOLIDIFY").thickness = 0.004
    pelvis.append(cloth)
    bind(rig, "body", pelvis)

    ribs = [organic("Sternum", bone, (0, -0.097, 1.098), (0.03, 0.035, 0.131))]
    for index in range(10):
        z = 0.867 + index * 0.041
        ribs.append(organic("Vertebra", bone if index % 2 else worn, (0, 0.065, z), (0.079, 0.052, 0.025)))
    for side in (-1, 1):
        ribs.append(tube("Clavicle", bone, [(0, -0.07, 1.221), (side * 0.09, -0.042, 1.255),
                                           (side * 0.19, -0.005, 1.228)], [0.022, 0.025, 0.031]))
        ribs.append(organic("Scapula", worn, (side * 0.15, 0.063, 1.166), (0.052, 0.048, 0.085)))
        for index, width in enumerate((0.145, 0.169, 0.171, 0.156, 0.128)):
            z = 1.182 - index * 0.055
            ribs.append(tube("Curved rib", bone, [(side * 0.03, 0.066, z), (side * width * 0.74, 0.037, z - 0.007),
                (side * width, -0.027, z - 0.029), (side * width * 0.71, -0.104, z - 0.041),
                (side * 0.02, -0.123, z - 0.053)], [0.018, 0.024, 0.022, 0.018, 0.01]))
    bind(rig, "ribs", ribs)
    skull = [
        organic("Cranium", bone, (0, 0.006, 1.499), (0.143, 0.123, 0.151)),
        organic("Upper maxilla", bone, (0, -0.067, 1.397), (0.096, 0.064, 0.045)),
        organic("Nasal aperture", dark, (0, -0.132, 1.439), (0.024, 0.013, 0.029)),
    ]
    for sign in (-1, 1):
        x = sign * 0.064
        brow = organic("Swept brow", bone, (x, -0.093, 1.535), (0.072, 0.046, 0.029))
        brow.rotation_euler.y = sign * 0.19
        skull.extend([
            brow,
            organic("Recessed orbit", dark, (x, -0.116, 1.501), (0.052, 0.025, 0.045)),
            organic("Soul iris", light, (x, -0.142, 1.501), (0.022, 0.01, 0.022)),
            organic("Angular cheekbone", worn, (sign * 0.105, -0.082, 1.43), (0.039, 0.07, 0.034)),
        ])
    jaw = [
        tube("Horseshoe mandible", bone, [(-0.098, 0.03, 1.435), (-0.083, -0.06, 1.344),
            (-0.038, -0.109, 1.338), (0.038, -0.109, 1.338), (0.083, -0.06, 1.344),
            (0.098, 0.03, 1.435)], [0.021, 0.026, 0.022, 0.022, 0.026, 0.021]),
        organic("Mouth recess", dark, (0, -0.094, 1.358), (0.066, 0.034, 0.021)),
    ]
    for index in range(6):
        x = (index - 2.5) * 0.021
        tooth_y = -0.133 + abs(x) * 0.28
        skull.append(box("Upper tooth", bone, (x, tooth_y, 1.369), (0.015, 0.018, 0.025), 0.003))
        jaw.append(box("Lower tooth", worn if index == 2 else bone, (x, tooth_y, 1.352),
                       (0.013, 0.017, 0.020), 0.003))
    bind(rig, "skull", skull)
    bind(rig, "jaw", jaw)

    for sign, side in ((-1, "L"), (1, "R")):
        x, elbow, palm = sign * 0.215, sign * 0.316, sign * 0.353
        upper = [
            organic("Humeral head", bone, (x, 0.012, 1.215), (0.062, 0.057, 0.056)),
            taper("Humerus", bone, (x, 0.014, 1.215), (elbow, 0, 0.978), 0.040, 0.032),
            organic("Olecranon", worn, (elbow, 0, 0.978), (0.045, 0.048, 0.048)),
        ]
        if side == "L":
            pauldron = organic("Pitted shoulder plate", iron, (x - 0.016, 0.018, 1.247), (0.113, 0.104, 0.054))
            pauldron.rotation_euler.y = -0.24
            upper += [pauldron, box("Shoulder trim", trim, (x, -0.054, 1.232), (0.125, 0.035, 0.031), 0.009)]
        bind(rig, "arm_" + side, upper)
        bind(rig, "forearm_" + side, [
            taper("Radius", bone, (elbow + 0.019, -0.018, 0.979), (palm + 0.015, -0.071, 0.757), 0.023, 0.016),
            taper("Ulna", worn, (elbow - 0.013, 0.017, 0.979), (palm - 0.012, -0.047, 0.755), 0.02, 0.017),
            organic("Bronze knuckle cuff", trim, (palm, -0.057, 0.784), (0.044, 0.041, 0.034)),
        ])
        hand = [organic("Palm", bone, (palm, -0.072, 0.746), (0.047, 0.032, 0.065))]
        for digit in range(4):
            finger = palm + (digit - 1.5) * 0.022
            hand.append(tube("Bent knuckles", bone, [(finger, -0.082, 0.728), (finger, -0.107, 0.697),
                                                    (finger, -0.124, 0.713)], [0.011, 0.013, 0.008]))
        if side == "R":
            hand += [
                taper("Leather sword grip", dark, (palm, -0.104, 0.687), (palm + 0.027, -0.108, 0.812), 0.029, 0.026),
                organic("Sword pommel", trim, (palm, -0.104, 0.677), (0.043, 0.032, 0.03)),
                box("Sword crossguard", trim, (palm + 0.032, -0.115, 0.812), (0.176, 0.055, 0.038), 0.012),
                mesh("Chipped sword", [
                    (palm - 0.008, -0.114, 0.822), (palm + 0.068, -0.114, 0.822),
                    (palm + 0.134, -0.114, 1.172), (palm + 0.104, -0.114, 1.15),
                    (palm + 0.079, -0.114, 1.186), (palm + 0.044, -0.114, 1.106),
                    (palm + 0.03, -0.142, 0.833), (palm + 0.08, -0.137, 1.14),
                    (palm + 0.03, -0.085, 0.833), (palm + 0.08, -0.088, 1.14),
                ], [(0, 6, 7, 5), (5, 7, 4), (6, 1, 2, 7), (7, 2, 3, 4), (8, 0, 5, 9),
                    (9, 5, 4), (1, 8, 9, 2), (9, 4, 3, 2), (0, 8, 1, 6)], [iron, edge]),
            ]
            for face in hand[-1].data.polygons:
                face.material_index = face.index % 2
        bind(rig, "hand_" + side, hand)
        hip, knee, ankle = sign * 0.112, sign * 0.13, sign * 0.15
        bind(rig, "thigh_" + side, [
            taper("Thick femur", bone, (hip, 0, 0.77), (knee, -0.05, 0.41), 0.049, 0.038),
            organic("Patella", bone, (knee, -0.065, 0.414), (0.053, 0.041, 0.055)),
        ])
        bind(rig, "shin_" + side, [
            taper("Tibia", bone, (knee, -0.045, 0.406), (ankle, -0.012, 0.104), 0.04, 0.027),
            taper("Fibula", worn, (knee + sign * 0.027, -0.016, 0.391),
                  (ankle + sign * 0.027, 0.005, 0.114), 0.021, 0.016),
        ])
        bind(rig, "foot_" + side, [
            organic("Heel", worn, (ankle, 0.027, 0.068), (0.052, 0.064, 0.068)),
            *[organic("Skeletal toe", bone, (ankle + (index - 1.5) * 0.024, -0.082, 0.032),
                      (0.014, 0.070 - index * 0.006, 0.030)) for index in range(4)],
        ])
    return root, rig


def briarback():
    coat = color("Briarback | ochre hide", (0.245, 0.132, 0.072))
    cheek = color("Briarback | copper fur", (0.345, 0.201, 0.118))
    snout = color("Briarback | umber snout", (0.095, 0.050, 0.048))
    dark = color("Briarback | dark hoof", (0.032, 0.027, 0.021))
    moss = color("Briarback | oak moss", (0.16, 0.219, 0.069))
    leaf = color("Briarback | young ivy", (0.34, 0.37, 0.105))
    bark = color("Briarback | dried briar", (0.29, 0.169, 0.074))
    wood = color("Briarback | pale gnarled thorn", (0.42, 0.302, 0.138))
    horn = color("Briarback | aged tusk", (0.69, 0.54, 0.32), 0.68)
    eye_color = color("Briarback | warm amber", (0.83, 0.35, 0.035), 0.40, light=0.15)

    joints = [("body", None, (0, 0.03, 0.61)), ("shoulder", "body", (0, -0.20, 0.76)),
              ("head", "shoulder", (0, -0.53, 0.681)), ("jaw", "head", (0, -0.635, 0.54)),
              ("tail", "body", (0, 0.63, 0.678))]
    for sign, side in ((-1, "L"), (1, "R")):
        for pair, parent, x, y, knee_y, hock in (
            ("front", "shoulder", sign * 0.205, -0.342, -0.27, -0.4),
            ("rear", "body", sign * 0.174, 0.466, 0.372, 0.523),
        ):
            thigh = f"{pair}_hip_{side}"
            shin = f"{pair}_shin_{side}"
            joints.extend([
                (thigh, parent, (x, y, 0.627 if pair == "front" else 0.59)),
                (shin, thigh, (x, knee_y, 0.295)),
                (f"{pair}_hoof_{side}", shin, (x, hock, 0.11)),
            ])
    root, rig = skeleton("Briarback", joints)
    bind(rig, "body", [
        organic("Barrel torso", coat, (0, 0.08, 0.633), (0.27, 0.60, 0.282)),
        organic("Underside", cheek, (0, 0.205, 0.519), (0.215, 0.431, 0.151)),
        organic("Haunches", coat, (0, 0.427, 0.654), (0.235, 0.272, 0.232)),
        organic("Mossy saddle", moss, (0, 0.294, 0.828), (0.165, 0.353, 0.11)),
    ])
    shoulders = [
        organic("Shoulder mantle", coat, (0, -0.31, 0.737), (0.312, 0.343, 0.319)),
        organic("Under throat", cheek, (0, -0.448, 0.613), (0.218, 0.277, 0.179)),
        organic("Moss covering", moss, (0, -0.285, 0.956), (0.246, 0.36, 0.115)),
    ]
    rng = Random(31)
    for line in (-1, 0, 1):
        for index in range(5):
            y = -0.53 + index * 0.142
            x = line * (0.14 + rng.uniform(-0.012, 0.016))
            top = 1.036 - abs(y + 0.24) * 0.17 - abs(x) * 0.20
            height = rng.uniform(0.14, 0.25) - abs(line) * 0.038
            shoulders.append(tube("Bent spine thorn", wood if index % 2 else bark,
                [(x, y, top - 0.06), (x + line * 0.03, y + 0.055, top + height * 0.52),
                 (x + line * 0.05, y + 0.141, top + height)], [0.042, 0.027, 0.002], 7))
    for side in (-1, 1):
        shoulders.append(tube("Running ivy", leaf, [(side * 0.13, -0.54, 0.972), (side * 0.239, -0.31, 0.962),
            (side * 0.285, -0.15, 0.875), (side * 0.244, 0.02, 0.879)], [0.018, 0.026, 0.02, 0.008]))
        for index in range(8):
            y = -0.47 + index * 0.054
            x = side * (0.223 + 0.035 * sin(index * 0.45))
            z = 0.962 - index * 0.009
            leaves = organic("Ivy leaf", leaf if index % 3 else moss, (x, y, z), (0.045, 0.08, 0.012))
            leaves.rotation_euler = Euler((0.28, side * radians(32), side * (0.5 - abs(index - 3) * 0.24)))
            shoulders.append(leaves)
    bind(rig, "shoulder", shoulders)

    head = [
        organic("Heavy wedge skull", cheek, (0, -0.678, 0.725), (0.232, 0.317, 0.205)),
        organic("Tapered muzzle", coat, (0, -0.866, 0.648), (0.159, 0.228, 0.106)),
        organic("Flat mud nose", snout, (0, -1.057, 0.651), (0.134, 0.061, 0.084)),
        organic("Forehead mantle", coat, (0, -0.652, 0.817), (0.211, 0.237, 0.122)),
    ]
    jaw = [
        organic("Hanging lower jaw", coat, (0, -0.832, 0.573), (0.157, 0.226, 0.076)),
        organic("Mouth shadow", snout, (0, -0.891, 0.595), (0.153, 0.144, 0.034)),
    ]
    for sign in (-1, 1):
        head.extend([
            organic("Nostril", dark, (sign * 0.052, -1.111, 0.663), (0.024, 0.012, 0.019)),
            organic("Shadowed eye socket", snout, (sign * 0.164, -0.836, 0.77), (0.061, 0.034, 0.043)),
            organic("Amber eye", eye_color, (sign * 0.18, -0.86, 0.772), (0.029, 0.017, 0.022)),
            organic("Black slit pupil", dark, (sign * 0.182, -0.875, 0.776), (0.007, 0.005, 0.015)),
            taper("Frowning brow ridge", coat, (sign * 0.128, -0.882, 0.798),
                  (sign * 0.212, -0.812, 0.826), 0.029, 0.035),
            tube("Folded ear", coat, [(sign * 0.168, -0.598, 0.845), (sign * 0.215, -0.55, 0.977),
                 (sign * 0.278, -0.489, 1.052)], [0.07, 0.058, 0.008]),
            tube("Ear inner fold", cheek, [(sign * 0.192, -0.644, 0.891), (sign * 0.237, -0.592, 0.995),
                 (sign * 0.266, -0.519, 1.037)], [0.028, 0.029, 0.008]),
        ])
        jaw.append(tube("Hooked ivory tusk", horn, [(sign * 0.113, -0.912, 0.568), (sign * 0.152, -1.004, 0.593),
            (sign * 0.178, -1.054, 0.66), (sign * 0.179, -1.058, 0.728), (sign * 0.156, -1.057, 0.772)],
            [0.041, 0.038, 0.031, 0.017, 0.003], 10))
        jaw.append(tube("Short inner tooth", horn, [(sign * 0.097, -1.022, 0.567), (sign * 0.107, -1.054, 0.604),
            (sign * 0.113, -1.055, 0.627)], [0.021, 0.015, 0.003]))
    bind(rig, "head", head)
    bind(rig, "jaw", jaw)
    bind(rig, "tail", [
        tube("Coiled tail", coat, [(0, 0.625, 0.68), (0, 0.763, 0.724), (0.055, 0.823, 0.803),
            (0.122, 0.785, 0.841), (0.136, 0.729, 0.819), (0.105, 0.719, 0.767)], [0.04, 0.036, 0.029, 0.024, 0.015, 0.01]),
        organic("Tail brush", moss, (0.105, 0.72, 0.767), (0.035, 0.053, 0.048)),
    ])

    for sign, side in ((-1, "L"), (1, "R")):
        for pair, x, y, knee_y, ankle in (
            ("front", sign * 0.205, -0.342, -0.27, -0.4), ("rear", sign * 0.174, 0.466, 0.372, 0.523),
        ):
            bind(rig, f"{pair}_hip_{side}", [
                organic("Sturdy ham", coat, (x, y, 0.537), (0.102, 0.137, 0.197)),
                taper("Upper leg", cheek, (x, y, 0.54), (x, knee_y, 0.29), 0.084, 0.059),
                organic("Knee", coat, (x, knee_y, 0.301), (0.07, 0.086, 0.08)),
            ])
            bind(rig, f"{pair}_shin_{side}", [
                taper("Tapered shank", coat, (x, knee_y, 0.298), (x, ankle, 0.11), 0.057, 0.046),
                organic("Fetlock", cheek, (x, ankle, 0.117), (0.055, 0.05, 0.06)),
            ])
            bind(rig, f"{pair}_hoof_{side}", [
                organic("Upper hoof", dark, (x, ankle, 0.074), (0.055, 0.064, 0.053)),
                *[box("Cloven hoof edge", dark, (x + claw * 0.028, ankle - 0.032, 0.05),
                      (0.051, 0.111, 0.100), 0.019) for claw in (-1, 1)],
            ])
    return root, rig


CLIPS = ("Idle", "Run", "Action", "Hit")


def rotation(x=0, y=0, z=0):
    return Euler(tuple(radians(value) for value in (x, y, z)), "XYZ").to_matrix()


def key(rig, frame, angles, shift):
    for bone in rig.pose.bones:
        axes = bone.bone.matrix_local.to_3x3()
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = (axes.inverted() @ rotation(*angles.get(bone.name, (0, 0, 0))) @ axes).to_quaternion()
        bone.location = axes.inverted() @ Vector(shift if bone.name == "body" else (0, 0, 0))
        bone.keyframe_insert("rotation_quaternion", frame=frame, group=bone.name)
        bone.keyframe_insert("location", frame=frame, group=bone.name)


def minion_poses():
    neutral = (0, 0, 0)
    idle = [
        (1, {}, neutral), (17, {"ribs": (3, 0, 4), "skull": (2, 0, -9), "jaw": (4, 0, 0)}, (0, 0, 0.023)),
        (36, {"ribs": (-2, 0, -3), "skull": (-3, 0, 7), "jaw": (-1, 0, 0)}, (0, 0, -0.014)),
        (57, {}, neutral),
    ]
    run = []
    for index in range(9):
        phase = index * pi / 4
        speed = cos(phase)
        pose = {"ribs": (11, 0, 12 * speed), "skull": (-8, -3 * speed, -5 * speed)}
        for sign, side in ((-1, "L"), (1, "R")):
            swing = sign * speed
            pose[f"thigh_{side}"] = (34 * swing, 0, 0)
            pose[f"shin_{side}"] = (max(0, -swing) * 47 + 4, 0, 0)
            pose[f"foot_{side}"] = (-min(23, max(0, -swing) * 29 + 2), 0, 0)
            pose[f"arm_{side}"] = (-31 * swing, -sign * 9, 0)
            pose[f"forearm_{side}"] = (-23 - max(0, swing) * 23, 0, 0)
        run.append((1 + index * 3, pose, (0, 0, -0.09 + 0.064 * sin(phase) ** 2)))
    action = [
        (1, {}, neutral),
        (9, {"ribs": (-8, -7, -25), "arm_R": (-66, -25, -38), "forearm_R": (-78, 0, 18),
             "arm_L": (12, 12, 21), "skull": (0, -4, 9), "thigh_L": (-7, 0, 0)}, (0, 0.022, -0.021)),
        (14, {"ribs": (24, 6, 47), "arm_R": (-94, 18, 38), "forearm_R": (-8, 16, 11),
              "arm_L": (24, 5, -20), "skull": (-14, 0, -22), "jaw": (12, 0, 0),
              "thigh_R": (-14, 0, 0), "shin_R": (25, 0, 0)}, (0.01, -0.10, -0.046)),
        (22, {"ribs": (7, 4, 13), "arm_R": (-31, 6, 18), "forearm_R": (-16, 0, 8)}, (0, -0.028, -0.016)),
        (30, {}, neutral),
    ]
    hit = [
        (1, {}, neutral),
        (3, {"ribs": (-23, -6, -17), "skull": (-19, 15, 12), "jaw": (20, 0, 0),
             "arm_R": (19, -10, -12), "arm_L": (21, 12, 15)}, (0, 0.057, -0.02)),
        (10, {"ribs": (7, 4, 8), "skull": (6, -5, 0)}, (0, 0.022, -0.013)),
        (18, {}, neutral),
    ]
    return dict(zip(CLIPS, (idle, run, action, hit), strict=True))


def briarback_poses():
    neutral = (0, 0, 0)
    idle = [
        (1, {}, neutral), (16, {"shoulder": (-3, 1, 0), "head": (5, 0, 5), "jaw": (7, 0, 0),
                              "tail": (0, 0, 14)}, (0, 0, 0.013)),
        (36, {"shoulder": (2, 0, 0), "head": (-5, 0, -4), "tail": (0, 0, -18)}, (0, 0, -0.012)),
        (57, {}, neutral),
    ]
    run = []
    for index in range(9):
        phase = index * pi / 4
        pose = {"body": (4 * sin(phase), 0, 0), "shoulder": (-4 * sin(phase), 0, 0),
                "head": (5 * cos(phase), 0, 0), "tail": (6 * cos(phase), 0, 16 * sin(phase))}
        for sign, side in ((-1, "L"), (1, "R")):
            for pair, offset in (("front", 0), ("rear", 2.45)):
                swing = sign * cos(phase + offset)
                pose[f"{pair}_hip_{side}"] = (swing * 31, 0, 0)
                pose[f"{pair}_shin_{side}"] = (6 + max(0, -swing) * 39, 0, 0)
                pose[f"{pair}_hoof_{side}"] = (-swing * 14, 0, 0)
        run.append((1 + index * 3, pose, (0, 0, -0.045 - 0.057 * cos(phase) ** 2)))
    action = [
        (1, {}, neutral),
        (9, {"body": (5, 0, 0), "shoulder": (18, 0, 0), "head": (26, 0, 0), "jaw": (5, 0, 0),
             "front_hip_L": (16, 0, 0), "front_hip_R": (21, 0, 0), "rear_hip_L": (-8, 0, 0),
             "rear_hip_R": (-14, 0, 0)}, (0, 0.065, -0.052)),
        (15, {"body": (-14, 0, 0), "shoulder": (-11, 0, 0), "head": (-14, 0, 0), "jaw": (24, 0, 0),
              "front_hip_L": (28, 0, 0), "front_hip_R": (33, 0, 0), "front_shin_L": (27, 0, 0),
              "front_shin_R": (34, 0, 0), "tail": (20, 0, 0)}, (0, -0.22, 0.032)),
        (22, {"body": (3, 0, 0), "head": (-4, 0, 0), "jaw": (6, 0, 0)}, (0, -0.058, -0.05)),
        (34, {}, neutral),
    ]
    hit = [
        (1, {}, neutral),
        (4, {"body": (-11, 9, 3), "shoulder": (-14, 0, -11), "head": (-20, 2, -14),
             "jaw": (18, 0, 0), "tail": (-10, 0, 17), "front_hip_R": (18, 0, 0)}, (0.013, 0.057, -0.04)),
        (10, {"body": (5, -4, 0), "head": (6, 0, 6), "tail": (2, 0, -14)}, (0, 0.025, -0.021)),
        (19, {}, neutral),
    ]
    return dict(zip(CLIPS, (idle, run, action, hit), strict=True))


def plant_feet(rig, clip, first, last):
    scene = bpy.context.scene
    body = rig.pose.bones["body"]
    local_up = body.bone.matrix_local.to_3x3().inverted() @ Vector((0, 0, 1))
    feet = [obj for obj in rig.children if obj.parent_bone.startswith("foot_") or "_hoof_" in obj.parent_bone]
    grounded = []
    for frame in range(first, last + 1):
        scene.frame_set(frame)
        floor = min((foot.matrix_world @ vertex.co).z for foot in feet for vertex in foot.data.vertices)
        # Both running cycles lift briefly between contacts, with the root kept at the actor's location.
        lift = 0.035 * sin(pi * (frame - first) / 6) ** 2 if clip == "Run" else 0
        grounded.append((frame, body.location.copy() + local_up * (lift - floor)))
    for frame, location in grounded:
        body.location = location
        body.keyframe_insert("location", frame=frame, group=body.name)


def animate(rig, poses):
    # Space tracks on the master timeline for editing. glTF moves each track start to zero.
    frame_start = 1
    data = rig.animation_data_create()
    for name, frames in poses.items():
        action = bpy.data.actions.new(f"{rig.name[4:]} | {name}")
        data.use_nla = False
        data.action = action
        for frame, rotations, shift in frames:
            key(rig, frame, rotations, shift)
        plant_feet(rig, name, frames[0][0], frames[-1][0])
        data.action = None
        data.use_nla = True
        track = data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, frame_start, action)
        strip.extrapolation = "NOTHING"
        frame_start += frames[-1][0] + 10
    bpy.context.scene.frame_end = frame_start - 10


def export_creature(root, stem):
    bpy.context.scene.frame_set(1)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (root, *root.children_recursive):
        obj.select_set(True)
    target = RUNTIME / "creatures" / f"{stem}.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", use_selection=True,
                             export_animations=True, export_animation_mode="NLA_TRACKS",
                             export_anim_slide_to_zero=True, export_yup=True)
    contents = target.read_bytes()
    assert contents[:4] == b"glTF", target
    json_size = unpack_from("<I", contents, 12)[0]
    document = json.loads(contents[20:20 + json_size])
    assert {item["name"] for item in document["animations"]} == set(CLIPS), target
    assert root.name in {node.get("name") for node in document["nodes"]}, target
    assert all(len(animation["channels"]) >= 10 for animation in document["animations"]), target
    gltf_to_binary = 20 + json_size + 8
    signatures = set()
    for animation in document["animations"]:
        animated = []
        for sampler in animation["samplers"]:
            attr = document["accessors"][sampler["output"]]
            view = document["bufferViews"][attr["bufferView"]]
            dims = {"VEC3": 3, "VEC4": 4}[attr["type"]]
            offset = gltf_to_binary + view.get("byteOffset", 0) + attr.get("byteOffset", 0)
            stride = view.get("byteStride", 4 * dims)
            first = unpack_from(f"<{dims}f", contents, offset)
            last = unpack_from(f"<{dims}f", contents, offset + (attr["count"] - 1) * stride)
            assert all(abs(a - b) < 0.0001 for a, b in zip(first, last)), (target, animation["name"], "open loop")
            if any(unpack_from(f"<{dims}f", contents, offset + i * stride) != first
                   for i in range(1, attr["count"])):
                animated.append(contents[offset:offset + stride * attr["count"]])
        assert animated, (target, animation["name"])
        signatures.add(tuple(animated))
    assert len(signatures) == len(CLIPS), f"{target} has duplicate animation poses"
    print(f"Validated {target.name}: {', '.join(item['name'] for item in document['animations'])}")


def preview(path, groups):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 768
    scene.render.resolution_y = 630
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.world = bpy.data.worlds.new("Creature review background")
    scene.world.color = (0.045, 0.05, 0.055)
    camera_type = bpy.data.cameras.new("Creature review lens")
    camera = bpy.data.objects.new("Creature review lens", camera_type)
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera_type.type = "ORTHO"
    camera_type.ortho_scale = 2.4
    for group, stem, coords, look_at, action_frame in (
        (groups[0], "minion", (2.4, -5, 2.1), (0, 0, 0.85), 116),
        (groups[1], "briarback", (2.6, -4.4, 2.2), (0, -0.10, 0.57), 117),
    ):
        for hidden in groups:
            hidden.hide_render = hidden != group
        camera.location = coords
        camera.rotation_euler = (Vector(look_at) - camera.location).to_track_quat("-Z", "Y").to_euler()
        for pose, frame in (("idle", 1), ("action", action_frame)):
            scene.frame_set(frame)
            scene.render.filepath = str(path / f"{stem}-{pose}.png")
            bpy.ops.render.render(write_still=True)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=Path, help="Optional local folder for stills from the master timeline")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.fps = 30
    groups = []
    exports = []
    for name, create, motions, stem in (
        ("COL_Harbor_SkeletonMinion", minion, minion_poses, "minion"),
        ("COL_Harbor_Briarback", briarback, briarback_poses, "enemy"),
    ):
        groups.append(collection(name))
        root, rig = create()
        animate(rig, motions())
        exports.append((root, stem))
    scene.frame_set(1)
    for obj in bpy.context.scene.objects:
        obj.select_set(False)
    SOURCE.mkdir(parents=True, exist_ok=True)
    (RUNTIME / "creatures").mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "creatures.blend"), compress=True)
    for root, stem in exports:
        export_creature(root, stem)
    if args.preview:
        args.preview.mkdir(parents=True, exist_ok=True)
        preview(args.preview, groups)


if __name__ == "__main__":
    main()
