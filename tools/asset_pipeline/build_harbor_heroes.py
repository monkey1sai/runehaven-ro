"""Author the five harbor characters, hand-held loadouts and clips in Blender."""

import argparse
import json
from math import cos, pi, radians, sin
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import RUNTIME, SOURCE, batch, box, limb, material, mesh, shape


# Body width, height multiplier, fabric, accent, complexion and hair.
CLASSES = {
    "barbarian": (1.16, 1.035, (0.21, 0.074, 0.037), (0.55, 0.15, 0.049), (0.51, 0.239, 0.105), (0.12, 0.041, 0.017)),
    "paladin": (1.07, 1.02, (0.027, 0.14, 0.25), (0.52, 0.31, 0.081), (0.57, 0.286, 0.163), (0.23, 0.126, 0.041)),
    "assassin": (0.88, 0.966, (0.049, 0.065, 0.089), (0.34, 0.052, 0.053), (0.48, 0.247, 0.15), (0.037, 0.023, 0.020)),
    "necromancer": (0.93, 1.025, (0.088, 0.040, 0.158), (0.15, 0.36, 0.30), (0.56, 0.448, 0.365), (0.37, 0.36, 0.37)),
    "druid": (1.00, 0.99, (0.069, 0.18, 0.085), (0.46, 0.281, 0.092), (0.44, 0.231, 0.108), (0.076, 0.040, 0.019)),
}


def parent(obj, pivot):
    # Author geometry in meter-scale rest coordinates, then preserve that rest pose at its joint.
    obj.parent = pivot
    obj.location -= pivot.matrix_world.translation
    return obj


def joint(name, location, pivot=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type = "SPHERE"
    obj.empty_display_size = 0.026
    obj.location = location
    if pivot:
        parent(obj, pivot)
    obj.update_tag()
    bpy.context.view_layer.update()
    return obj


def smooth(obj):
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def oval(name, mat, center, size):
    segments, rings = (20, 12) if max(size) > 0.04 else (12, 8)
    return smooth(shape(name, bpy.ops.mesh.primitive_uv_sphere_add, mat, center, size,
                        segments=segments, ring_count=rings))


def taper(name, mat, profiles, sides=24):
    """Tailored horizontal rings, each described by (center x, center y, height, width, depth)."""
    vertices = []
    for x, y, z, width, depth in profiles:
        vertices.extend((x + width * sin(a), y - depth * cos(a), z)
                        for a in (2 * pi * i / sides for i in range(sides)))
    faces = [tuple(reversed(range(sides)))]
    for row in range(len(profiles) - 1):
        for index in range(sides):
            a = row * sides + index
            b = row * sides + (index + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    obj = smooth(mesh(name, vertices, faces, [mat]))
    obj.data.polygons[0].use_smooth = False
    obj.data.polygons[-1].use_smooth = False
    return obj


def rod(name, mat, a, b, base, tip=None):
    return smooth(limb(name, mat, a, b, base, base if tip is None else tip, sides=10))


def relief(name, mat, points, front, back, bevel=0.006):
    """Beveled silhouette in the frontal X/Z plane, including a shaped edge."""
    n = len(points)
    vertices = [(x, y, z) for y in (front, back) for x, z in points]
    faces = [tuple(range(n)), tuple(reversed(range(n, n * 2)))]
    faces.extend(((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n))
    obj = mesh(name, vertices, faces, [mat])
    if bevel:
        mod = obj.modifiers.new("Forged edge", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj


def materials(kind):
    _, _, fabric, accent, skin, hair = CLASSES[kind]
    palette = {
        "fabric": (fabric, 0.82, 0.0),
        "dark": (tuple(c * 0.43 for c in fabric), 0.87, 0.0),
        "accent": (accent, 0.64, 0.10),
        "skin": (skin, 0.64, 0.0),
        "hair": (hair, 0.58, 0.0),
        "hairlight": (tuple(min(1, c * 1.34 + 0.015) for c in hair), 0.54, 0.0),
        "leather": ((0.067, 0.036, 0.025), 0.69, 0.0),
        "welt": ((0.171, 0.086, 0.046), 0.69, 0.0),
        "silver": ((0.41, 0.51, 0.58), 0.38, 0.60),
        "iron": ((0.105, 0.151, 0.178), 0.46, 0.40),
        "brass": ((0.58, 0.303, 0.083), 0.40, 0.49),
        "ivory": ((0.74, 0.642, 0.454), 0.58, 0.0),
        "iris": ((0.075, 0.153, 0.111), 0.46, 0.0),
        "pupil": ((0.025, 0.018, 0.016), 0.51, 0.0),
        "lip": ((0.286, 0.085, 0.073), 0.68, 0.0),
        "fire": ((0.88, 0.217, 0.061), 0.33, 0.16),
        "soul": ((0.12, 0.655, 0.49), 0.31, 0.10),
        "petal": ((0.583, 0.26, 0.48), 0.60, 0.0),
    }
    result = {name: material(f"{kind} {name}", rgb, rough, metal)
              for name, (rgb, rough, metal) in palette.items()}
    for name, strength in (("fire", 0.35), ("soul", 0.55)):
        shader = next(node for node in result[name].node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        shader.inputs["Emission Color"].default_value = result[name].diffuse_color
        shader.inputs["Emission Strength"].default_value = strength
    return result


def head_model(kind, m, pivot, height):
    z = 1.49 * height
    width = dict(barbarian=0.124, paladin=0.112, assassin=0.101, necromancer=0.104, druid=0.112)[kind]
    objs = [taper("Modeled face", m["skin"], [
        (0, -0.020, z - 0.140, width * 0.47, 0.047),
        (0, -0.022, z - 0.104, width * 0.77, 0.080),
        (0, -0.004, z - 0.058, width * 0.97, 0.103),
        (0, 0.003, z + 0.008, width, 0.109),
        (0, 0.010, z + 0.060, width * 0.98, 0.103),
        (0, 0.008, z + 0.112, width * 0.68, 0.075),
        (0, 0.010, z + 0.126, width * 0.22, 0.027),
    ])]
    for sign in (-1, 1):
        x = sign * width * 0.44
        ear = oval("Rounded ear", m["skin"], (sign * width, 0.012, z - 0.025), (0.020, 0.027, 0.040))
        ear.rotation_euler.y = sign * 0.28
        objs.extend([
            ear,
            oval("Deep eye socket", m["hair"], (x, -0.093, z + 0.007), (0.028, 0.011, 0.013)),
            oval("Warm eye white", m["ivory"], (x, -0.102, z + 0.008), (0.019, 0.005, 0.009)),
            oval("Iris", m["iris"], (x, -0.107, z + 0.008), (0.009, 0.004, 0.008)),
            oval("Pupil", m["pupil"], (x, -0.109, z + 0.008), (0.005, 0.003, 0.006)),
            rod("Sculpted brow", m["hair"], (x - 0.024, -0.099, z + 0.028),
                (x + 0.024, -0.098, z + 0.034 + sign * 0.007), 0.008, 0.004),
        ])
    objs.extend([
        oval("Nose bridge", m["skin"], (0, -0.104, z - 0.014), (0.021, 0.024, 0.038)),
        oval("Nose tip", m["skin"], (0, -0.123, z - 0.043), (0.026, 0.026, 0.021)),
        oval("Mouth", m["lip"], (0, -0.103, z - 0.085), (0.032, 0.008, 0.008)),
        oval("Hair cap", m["hair"], (0, 0.022, z + 0.074), (width * 1.04, 0.098, 0.080)),
    ])
    for n in range(7):
        x = (n - 3) * width * 0.255
        lock = oval("Curved hair lock", m["hairlight" if n % 3 == 0 else "hair"],
                    (x, -0.056 + abs(x) * 0.36, z + 0.089 - abs(x) * 0.16), (0.028, 0.043, 0.054))
        lock.rotation_euler.y = -0.58 + n * 0.15
        objs.append(lock)
    if kind == "barbarian":
        for index in range(5):
            x = (index - 2) * 0.035
            objs.append(oval("Braided beard", m["hairlight" if index % 2 else "hair"],
                             (x, -0.103, z - 0.120), (0.032, 0.036, 0.071 - abs(x)*0.30)))
        objs.extend([
            oval("High knotted crest", m["hairlight"], (0.008, 0.054, z + 0.167), (0.051, 0.060, 0.053)),
            oval("Crest band", m["brass"], (0.007, 0.053, z + 0.127), (0.042, 0.043, 0.017)),
        ])
    elif kind == "assassin":
        objs.append(oval("Asymmetric swept hair", m["hairlight"], (-0.065, -0.071, z + 0.053), (0.065, 0.036, 0.058)))
        objs.append(oval("Folded face scarf", m["dark"], (0, -0.051, z - 0.103), (width * 1.06, 0.080, 0.049)))
    elif kind == "necromancer":
        objs.append(oval("Back of pointed hood", m["fabric"], (0, 0.067, z + 0.018), (0.127, 0.099, 0.160)))
        tip = rod("Hood crest", m["fabric"], (0, 0.045, z + 0.089), (0, 0.086, z + 0.214), 0.077, 0.018)
        objs.append(tip)
        for sign in (-1, 1):
            objs.append(oval("Hood raised selvedge", m["accent"], (sign * 0.097, -0.041, z + 0.007), (0.020, 0.036, 0.128)))
            objs.append(oval("Silver temple lock", m["hairlight"], (sign * 0.076, -0.070, z - 0.004), (0.020, 0.022, 0.091)))
    elif kind == "druid":
        for sign in (-1, 1):
            objs.append(oval("Loose temple curl", m["hairlight"], (sign * 0.091, -0.023, z - 0.011), (0.044, 0.043, 0.093)))
            for index in range(3):
                leaf = oval("Ashleaf hair clasp", m["accent" if index == 0 else "fabric"],
                            (sign * (0.077 + index * 0.014), -0.008, z + 0.108 + index * 0.019),
                            (0.016, 0.026, 0.042))
                leaf.rotation_euler.y = sign * (0.40 + index * 0.23)
                objs.append(leaf)
    for obj in objs:
        parent(obj, pivot)


def hand_model(kind, m, grip, center, sign):
    x, y, z = center
    glove = m["skin" if kind in ("barbarian", "druid") else "leather"]
    for name, point, size in (
        ("Closed palm", (x, y + 0.015, z + 0.013), (0.042, 0.036, 0.045)),
        ("Curled fingers", (x, y - 0.011, z - 0.016), (0.037, 0.030, 0.027)),
        ("Wrapped thumb", (x - sign * 0.026, y - 0.012, z + 0.007), (0.018, 0.024, 0.029)),
    ):
        parent(oval(name, glove, point, size), grip)


def limbs_model(kind, m, body, root, width, height):
    joints = {"body": body}
    for sign, side in ((-1, "R"), (1, "L")):
        shoulder = (sign * 0.175 * width, 0.004, 1.215 * height)
        elbow = (sign * 0.257 * width, -0.013, 1.005 * height)
        wrist = (sign * 0.313 * width, -0.074, 0.811 * height)
        hip = (sign * 0.108 * width, 0.008, 0.879 * height)
        knee = (sign * 0.126 * width, -0.007, 0.467 * height)
        ankle = (sign * 0.145 * width, 0.009, 0.114 * height)
        arm = joint(f"Shoulder_{side}", shoulder, body)
        fore = joint(f"Elbow_{side}", elbow, arm)
        grip = joint(f"Grip_{side}", wrist, fore)
        thigh = joint(f"Hip_{side}", hip, root)
        shin = joint(f"Knee_{side}", knee, thigh)
        foot = joint(f"Boot_{side}", ankle, shin)
        for role, pivot in (("arm", arm), ("fore", fore), ("grip", grip), ("thigh", thigh), ("shin", shin), ("foot", foot)):
            joints[f"{role}{side}"] = pivot
        biceps = "skin" if kind == "barbarian" else "fabric"
        pauldron = "silver" if kind == "paladin" else "welt" if kind == "barbarian" else "dark"
        shoulderClay = oval("Rounded shoulder", m[pauldron], shoulder, (0.102 * width, 0.097, 0.093))
        shoulderClay.rotation_euler.y = sign * 0.31
        parent(shoulderClay, arm)
        for index in range(3 if kind == "paladin" or (kind == "barbarian" and side == "L") else 1):
            lamella = oval("Shoulder trim plate", m["accent"], (shoulder[0] + sign * (0.031 + index * 0.01),
                              -0.022, shoulder[2] - index * 0.036), (0.081, 0.082, 0.029))
            lamella.rotation_euler.y = sign * 0.47
            parent(lamella, arm)
        middle_biceps = Vector(shoulder).lerp(Vector(elbow), 0.48)
        parent(oval("Filled upper sleeve", m[biceps], middle_biceps, (0.079 * width, 0.076, 0.142)), arm)
        parent(oval("Sleeve articulation", m[biceps], elbow, (0.061, 0.059, 0.062)), fore)
        parent(rod("Forearm", m[biceps], elbow, wrist, 0.059 * width, 0.041), fore)
        parent(rod("Formed vambrace", m[pauldron], Vector(elbow).lerp(Vector(wrist), 0.34), wrist, 0.065, 0.046), fore)
        parent(rod("Wrapped cuff", m["brass" if kind == "paladin" else "accent"],
                   Vector(elbow).lerp(Vector(wrist), 0.84), Vector(elbow).lerp(Vector(wrist), 0.91), 0.049), fore)
        hand_model(kind, m, grip, wrist, sign)
        parent(oval("Gathered hip", m["dark"], hip, (0.092 * width, 0.102, 0.123)), thigh)
        parent(rod("Tailored trouser leg", m["dark"], hip, knee, 0.094 * width, 0.063), thigh)
        parent(oval("Knee guard", m[pauldron], (knee[0], -0.038, knee[2]), (0.074, 0.061, 0.077)), shin)
        parent(rod("Raised leather greave", m["leather"], knee, ankle, 0.079, 0.066), shin)
        parent(rod("Greave edging", m["accent"], (ankle[0], -0.059, 0.203 * height),
                   (knee[0], -0.079, 0.433 * height), 0.011, 0.017), shin)
        foot_x = ankle[0]
        parent(taper("Layered boot and sole", m["welt"], [
            (foot_x, -0.064, 0.001, 0.079, 0.123), (foot_x, -0.066, 0.017, 0.082, 0.125),
            (foot_x, -0.061, 0.038, 0.081, 0.124), (foot_x, -0.047, 0.046, 0.078, 0.111),
        ]), foot)
        parent(taper("Rounded leather boot", m["leather"], [
            (foot_x, -0.060, 0.038, 0.078, 0.119), (foot_x, -0.060, 0.068, 0.082, 0.120),
            (foot_x, -0.020, 0.109, 0.079, 0.097), (foot_x, 0.008, 0.161 * height, 0.060, 0.068),
        ]), foot)
    return joints


def weapon(kind, m, grip, alternate):
    base = grip.matrix_world.translation + Vector((-0.027, -0.026, 0))
    x, y, z = base
    gear = joint("Gear_alternate" if alternate else "Gear_primary", base, grip)
    handle = 0.36 if kind in ("barbarian", "necromancer", "druid") else 0.11
    shaft = 0.49 if kind in ("barbarian", "necromancer", "druid") else 0.17
    objs = [
        rod("Carved grip haft", m["welt"], (x, y, z - handle), (x, y, z + shaft), 0.019, 0.022),
        rod("Wrapped grip", m["leather"], (x, y, z - 0.073), (x, y, z + 0.071), 0.027),
    ]
    for raised in (-0.077, 0.076):
        objs.append(rod("Grip collar", m["brass"], (x, y, z + raised), (x, y, z + raised + 0.015), 0.029))

    def silhouette(label, mat, points, thickness=0.034, bevel=0.006):
        return relief(label, m[mat], [(x + a, z + b) for a, b in points], y - thickness / 2, y + thickness / 2, bevel)

    if kind == "barbarian":
        blade = [(-0.015, 0.38), (-0.142, 0.38), (-0.252, 0.34), (-0.266, 0.47), (-0.232, 0.579),
                 (-0.139, 0.521), (-0.012, 0.511), (0.049, 0.475), (0.042, 0.403)]
        if alternate:
            blade = [(-0.032, 0.350), (-0.167, 0.318), (-0.275, 0.368), (-0.294, 0.465), (-0.261, 0.590),
                     (-0.204, 0.635), (-0.148, 0.542), (-0.021, 0.511), (0.064, 0.574), (0.085, 0.433)]
        objs.append(silhouette("Forged axe bit", "iron", blade, 0.05))
        edge = blade[2:6] if alternate else blade[2:5]
        edge_bevel = [(vx + .030, vz) for vx, vz in reversed(edge)]
        edge_bevel[0] = (edge_bevel[0][0], edge_bevel[0][1] - .023)
        edge_bevel[-1] = (edge_bevel[-1][0], edge_bevel[-1][1] + .017)
        objs.append(silhouette("Ground axe cutting edge", "fire" if alternate else "silver",
                               edge + edge_bevel, 0.061, bevel=0.0015))
        for n in range(3):
            objs.append(oval("Raised peened rivet", m["brass"], (x - 0.047 - n * 0.043, y - 0.029, z + 0.454), (0.010, 0.009, 0.010)))
    elif kind in ("paladin", "assassin"):
        if kind == "paladin" and alternate:
            objs.extend([
                oval("Gilded mace crown", m["brass"], (x, y, z + 0.38), (0.096, 0.084, 0.127)),
                box("Mace haft", m["iron"], (x, y, z + 0.212), (0.036, 0.044, 0.31), 0.007),
            ])
            for index in range(6):
                angle = index * pi / 3
                fin = oval("Forged mace flange", m["silver"], (x + cos(angle) * 0.069, y + sin(angle) * 0.069, z + 0.391),
                           (0.055, 0.026, 0.103))
                fin.rotation_euler.z = angle
                objs.append(fin)
        else:
            length = 0.65 if kind == "paladin" else 0.38
            bend = -0.095 if alternate else 0
            objs.append(silhouette("Tempered blade", "silver",
                                   [(-0.040, 0.121), (-0.040 + bend * .35, length * .66),
                                    (bend, length), (0.039 + bend * .56, length * .71), (0.040, 0.121)]))
            objs.append(silhouette("Central fuller", "accent" if alternate else "iron",
                                   [(-0.014, 0.139), (bend, length * .90), (0.017, length * .69), (0.014, 0.14)], 0.040))
            objs.append(box("Guard", m["brass"], (x, y, z + 0.115), (0.18 if kind == "paladin" else 0.103, 0.044, 0.028), 0.010))
    elif kind == "necromancer":
        objs.append(rod("Carved upper staff", m["ivory"], (x, y, z + 0.28), (x, y, z + 0.61), 0.025, 0.038))
        if alternate:
            objs.append(oval("Soul lantern core", m["soul"], (x, y, z + 0.677), (0.069, 0.066, 0.095)))
            objs.append(oval("Lantern cap", m["brass"], (x, y, z + 0.783), (0.081, 0.079, 0.029)))
            for index in range(4):
                angle = (index + 0.5) * pi / 2
                a, b = x + 0.067 * cos(angle), y + 0.067 * sin(angle)
                objs.append(rod("Lantern strut", m["iron"], (a, b, z + 0.604), (a, b, z + 0.775), 0.012))
        else:
            objs.append(oval("Carved bone reliquary", m["ivory"], (x, y, z + 0.668), (0.075, 0.069, 0.085)))
            objs.append(oval("Reliquary carved jaw", m["ivory"], (x, y - 0.032, z + 0.608), (0.043, 0.055, 0.038)))
            for sign in (-1, 1):
                objs.append(oval("Frost inset", m["soul"], (x + sign * 0.033, y - 0.060, z + 0.665), (0.022, 0.014, 0.022)))
                objs.append(rod("Curved bone finial", m["ivory"], (x + sign * 0.049, y, z + 0.675), (x + sign * 0.088, y, z + 0.776),
                                0.018, 0.006))
    else:
        objs.append(rod("Ash branch bend", m["welt"], (x, y, z + 0.42), (x - 0.072, y, z + 0.678), 0.033, 0.018))
        for sign in (-1, 1):
            objs.append(rod("Ash fork", m["welt"], (x - 0.052, y, z + 0.548), (x + sign * 0.118, y, z + 0.737), 0.028, 0.010))
            for n in range(2):
                leaf = oval("Leaf sprig", m["petal" if alternate else "fabric"],
                            (x + sign * (0.097 - 0.036 * n), y + 0.008, z + 0.715 + n * 0.031), (0.046, 0.020, 0.071))
                leaf.rotation_euler.y = sign * (0.65 + n * 0.16)
                objs.append(leaf)
        if alternate:
            objs.append(oval("New bloom", m["brass"], (x, y - 0.017, z + 0.757), (0.035, 0.036, 0.047)))
    for obj in objs:
        parent(obj, gear)


def offhand(kind, m, grip):
    x, y, z = grip.matrix_world.translation
    objs = []
    if kind == "paladin":
        front = y - 0.084
        shape_points = [(-0.115, .164), (-0.152, .078), (-0.143, -.087), (-0.076, -.175),
                        (0, -.208), (0.077, -.175), (0.143, -.087), (0.152, .078), (0.117, .164)]
        objs.extend([
            relief("Crest shield rim", m["brass"], [(x+a, z+b) for a, b in shape_points], front - .016, front + .031, .013),
            relief("Crest shield enamel", m["fabric"], [(x+a*.87, z+b*.86) for a, b in shape_points], front - .028, front - .013),
            oval("Crest shield boss", m["silver"], (x, front -.046, z), (.060, .043, .069)),
            relief("Compass star", m["brass"], [(x+a, z+b) for a, b in ((0,.124),(-.020,.026),(-.082,0),(-.021,-.02),(0,-.13),
                                                                         (.021,-.02),(.082,0),(.02,.026))], front -.045, front -.030),
            rod("Shield hand strap", m["leather"], (x, y + .027, z - .065), (x, y + .027, z + .065), .030),
        ])
    elif kind == "assassin":
        objs.extend([
            rod("Left dagger grip", m["welt"], (x, y-.030, z-.14), (x, y-.030, z+.081), .019),
            relief("Left dagger blade", m["silver"], [(x-.030,z-.11),(x-.021,z-.30),(x+.041,z-.405),(x+.041,z-.11)],
                   y-.050,y-.012),
            box("Left dagger guard", m["brass"], (x, y-.03, z-.12), (.095, .035, .023), .008),
        ])
    for obj in objs:
        parent(obj, grip)


def torso_model(kind, m, pivot, width, height):
    def rings(profile):
        return [(0, 0, z * height, x * width, y * width) for z, x, y in profile]

    long_coat = kind in ("necromancer", "druid")
    chest = "skin" if kind == "barbarian" else "fabric"
    objs = [
        taper("Tailored torso", m[chest], rings([
            (0.84, 0.156, 0.114), (0.924, 0.163, 0.118), (1.049, 0.187, 0.129),
            (1.189, 0.218, 0.129), (1.254, 0.189, 0.109), (1.30, 0.095, 0.081),
        ])),
        oval("Neck", m["skin"], (0, 0.001, 1.321 * height), (0.066, 0.066, 0.091)),
        taper("Layered waist sash", m["leather"], rings([
            (0.855, 0.161, 0.120), (0.87, 0.172, 0.127), (0.926, 0.172, 0.128), (0.939, 0.165, 0.120),
        ])),
        box("Cast buckle", m["brass"], (0.015, -0.130 * width, 0.897 * height), (0.083, 0.025, 0.064), 0.012),
        box("Buckle inset", m["accent"], (0.015, -0.144 * width, 0.897 * height), (0.045, 0.012, 0.037), 0.008),
        box("Belt satchel", m["welt"], (width * 0.162, 0.031, 0.836 * height), (0.093, 0.098, 0.122), 0.022),
        box("Satchel flap", m["leather"], (width * 0.172, -0.007, 0.866 * height), (0.093, 0.055, 0.066), 0.018),
    ]
    hem = 0.62 if long_coat else 0.763
    # Separate articulated thigh panels leave knee and hip motion room.
    for sign in (-1, 1):
        pts = [(sign * a * width, b * height) for a, b in
               ((0.018, 0.888), (0.162, 0.878), (0.207, hem + 0.023), (0.105, hem), (0.035, hem + 0.042))]
        if sign > 0:
            pts.reverse()
        objs.append(relief("Split coat panel", m["dark" if kind == "assassin" else "fabric"],
                           pts, -0.141 * width, -0.121 * width, 0.009))
        for index in range(2):
            a = pts[index + 2]
            b = pts[index + 3]
            objs.append(rod("Stitched panel binding", m["accent"], (a[0], -0.145 * width, a[1]),
                            (b[0], -0.145 * width, b[1]), 0.006))
    if kind == "barbarian":
        for x, front, z in ((-0.18, -0.083, 1.222), (0.01, -0.151, 1.094), (0.158, -0.115, 0.954)):
            tile = oval("Layered hide harness", m["welt"], (x * width, front * width, z * height), (0.081, 0.036, 0.106))
            tile.rotation_euler.y = -0.80
            objs.append(tile)
        for index in range(7):
            x = (index - 3) * 0.039
            objs.append(oval("Carved waistplate bead", m["ivory"], (x, -0.136 * width, (0.948 - abs(x) * .29) * height),
                             (0.014, 0.015, 0.025)))
    elif kind == "paladin":
        objs.append(oval("Convex breastplate", m["iron"], (0, -0.096, 1.099 * height), (0.194, 0.079, 0.166)))
        for index in range(3):
            objs.append(oval("Overlapping silver lame", m["silver"], (0, -0.096, (1.071 + index * 0.043) * height),
                             (0.174 - index * 0.008, 0.081, 0.041)))
        objs.append(relief("Harbor sun heraldry", m["brass"],
                           [(0, 1.21 * height), (-0.043, 1.14 * height), (0, 1.061 * height), (0.043, 1.14 * height)],
                           -0.184, -0.173, 0.004))
    elif kind == "assassin":
        for sign in (-1, 1):
            objs.append(rod("Crossed harness", m["welt"], (sign * 0.148, -0.098, 1.242 * height),
                            (sign * -0.092, -0.132, 0.950 * height), 0.026))
        obu = oval("Back scarf", m["accent"], (0.05, 0.111, 0.96 * height), (0.096, 0.046, 0.255))
        obu.rotation_euler.y = -0.15
        objs.append(obu)
    elif kind == "necromancer":
        objs.append(oval("High wrapped collar", m["dark"], (0, 0.001, 1.263 * height), (0.164, 0.133, 0.067)))
        for index in range(6):
            z = (1.21 - index * 0.035) * height
            objs.append(oval("Jade bead", m["soul" if index % 3 == 0 else "ivory"], (0, -0.134, z), (0.012, 0.011, 0.014)))
            for sign in (-1, 1):
                objs.append(rod("Ribbed collar braid", m["accent"], (0, -0.138, z), (sign * (0.119 - index * 0.014), -0.113, z + 0.027),
                                0.008, 0.004))
    else:
        for sign in (-1, 1):
            for index in range(4):
                leaf = oval("Overlapping leaf mantle", m["accent" if index == 1 else "fabric"],
                            (sign * (0.074 + index * 0.043), -0.061, (1.245 - index * 0.014) * height),
                            (0.062, 0.066, 0.026))
                leaf.rotation_euler.y = -sign * (0.24 + index * 0.24)
                objs.append(leaf)
        objs.extend([
            oval("Carved acorn pendant", m["brass"], (0, -0.148, 1.110 * height), (0.026, 0.018, 0.036)),
            oval("Herb pouch", m["accent"], (-0.143, -0.056, 0.845 * height), (0.060, 0.059, 0.079)),
        ])
    for obj in objs:
        parent(obj, pivot)


def mantle_model(kind, m, body, width, height):
    if kind == "assassin":
        return None
    cape = joint("Mantle", (0, 0, 1.246 * height), body)
    hem = {"barbarian": 1.00, "necromancer": 0.48, "paladin": 0.64, "druid": 0.75}[kind]
    rows = (
        (1.259, 0.153, 0.110, 0.007), (1.212, 0.204, 0.146, 0.013),
        (1.146, 0.199, 0.166, 0.020), (1.081, 0.195, 0.184, 0.029),
        ((1.08 + hem) / 2, 0.219, 0.196, 0.035), (hem, 0.246, 0.203, 0.043),
    )
    columns = 25
    verts = []
    for index, (z, size, depth, folds) in enumerate(rows):
        for column in range(columns):
            u = column / (columns - 1)
            angle = 0.12 + u * 1.31 if kind == "barbarian" else (u - .5) * 2.3
            ripples = cos(angle * 9) * folds
            edge = 0
            if index >= len(rows) - 2:
                if kind == "barbarian":
                    edge = 0.045 * sin(u * 49) + 0.074 * cos(u * 19) + u * .11
                elif kind == "necromancer":
                    edge = max(0, 1 - abs(u - .5) * 11) * .24
                elif kind == "druid":
                    edge = 0.045 * cos(u * 6 * pi)
                edge *= 1 if index == len(rows) - 1 else .30
            verts.append(((size + ripples) * sin(angle) * width, 0.022 + (depth + ripples) * cos(angle),
                          (z + edge) * height))
    faces = [(a, a + columns, a + columns + 1, a + 1)
             for i in range(len(rows) - 1) for a in range(i * columns, (i + 1) * columns - 1)]
    name = "Uneven shoulder hide" if kind == "barbarian" else "Gathered mantle"
    surface = m["welt"] if kind == "barbarian" else m["fabric"]
    binding = m["leather"] if kind == "barbarian" else m["accent"]
    cloth = parent(smooth(mesh(name, verts, faces, [surface, binding])), cape)
    for face in list(cloth.data.polygons)[-columns + 1:]:
        face.material_index = 1
    seam = cloth.modifiers.new("Double-sided fabric hem", "SOLIDIFY")
    seam.thickness = 0.007
    return cape


def idle_pose(t):
    breathe = sin(t * 2 * pi)
    return {"body": (1.5 * breathe, 1.2 * breathe, 1.3 * breathe),
            "armR": (1.9 * breathe, 0, 0), "armL": (-1.9 * breathe, 0, 0),
            "head": (1.7 * breathe, 0, -1.8 * breathe),
            "mantle": (0.0, 1.9 * breathe, 1.1 * breathe)}


def run_pose(t):
    stride = sin(t * 2 * pi)
    pose = {"body": (7 + 1.9 * cos(t * 4 * pi), 4 * stride, 4 * stride),
            "head": (-3, -2 * stride, -3 * stride),
            "mantle": (12 + 3 * cos(t * 4 * pi), 4 * stride, 2 * stride)}
    for side, step in (("R", stride), ("L", -stride)):
        pose[f"thigh{side}"] = (-37 * step, 0, 0)
        pose[f"shin{side}"] = (48 * max(0, -step), 0, 0)
        # Counter the legs near contact so both heel and toe clear the ground.
        pose[f"foot{side}"] = (9 * max(0, step) - 74 * max(0, -step), 0, 0)
        pose[f"arm{side}"] = (26 * step - 6, 0, 0)
        pose[f"fore{side}"] = (-25 - 20 * max(0, -step), 0, 0)
        pose[f"grip{side}"] = (18 - 8 * step, 0, 0)
    return pose


def attack_poses(kind):
    if kind in ("necromancer", "druid"):
        prepare = {"body": (-3, -6, -7), "armR": (-20, 18, -7), "foreR": (-30, 2, -8),
                   "gripR": (42, -12, 2), "armL": (-30, -17, 8), "foreL": (-22, 0, 6),
                   "head": (-3, 0, 4), "mantle": (9, 3, -4)}
        impact = {"body": (10, 4, -5), "armR": (-62, 13, -5), "foreR": (-23, -3, 6), "gripR": (94, 10, 4),
                  "armL": (-70, -16, -14), "foreL": (-12, 0, 7), "head": (-8, 0, 4),
                  "thighL": (-10, 0, 0), "mantle": (9, -4, 6)}
    else:
        prepare = {"body": (-6, -9, -40), "armR": (-36, 60, -19), "foreR": (-46, -4, -6),
                   "gripR": (61, -15, -18), "armL": (-23, -11, 5), "foreL": (-25, 0, 9),
                   "head": (8, 0, 16), "mantle": (6, 6, -15)}
        impact = {"body": (15, 7, 31), "armR": (-78, 24, 8), "foreR": (-15, -7, 6), "gripR": (62, 24, 17),
                  "armL": (-24, -10, -16), "foreL": (-32, 0, 9), "head": (-8, 0, -19),
                  "thighL": (-8, 0, 0), "mantle": (22, -2, 17)}
    follow = {joint_name: tuple(axis * 0.43 for axis in rotation) for joint_name, rotation in impact.items()}
    return [(1, {}), (9, prepare), (15, impact), (20, follow), (31, {})]


def animation_clips(kind):
    return {
        "Idle": [(1 + i*12, idle_pose(i/4)) for i in range(5)],
        "Run": [(1 + i*3, run_pose(i/8)) for i in range(9)],
        "Action": attack_poses(kind),
        "Hit": [(1, {}), (5, {"body": (15, 8, -9), "head": (14, 12, -4), "armR": (-24, -10, 0), "armL": (-34, -10, 0),
                            "thighL": (-14, 0, 0), "shinL": (-19, 0, 0)}),
                (12, {"body": (7, -5, 4), "head": (3, -5, 0), "armR": (20, 6, 0), "armL": (22, -8, -4)}), (21, {})],
    }


def add_tracks(kind, joints):
    clips = animation_clips(kind)
    for role, obj in joints.items():
        data = obj.animation_data_create()
        for clip, keys in clips.items():
            data.action = None
            for frame, pose in keys:
                obj.rotation_euler = tuple(radians(degrees) for degrees in pose.get(role, (0, 0, 0)))
                obj.keyframe_insert(data_path="rotation_euler", frame=frame, group="Pose")
            action = data.action
            slot = data.action_slot
            action.name = f"{kind}_{role}_{clip}"
            data.action = None
            track = data.nla_tracks.new()
            track.name = clip
            strip = track.strips.new(action.name, 1, action)
            strip.action_slot = slot
            strip.extrapolation = "NOTHING"
        obj.rotation_euler = (0, 0, 0)


def model(kind):
    width, height, *_ = CLASSES[kind]
    m = materials(kind)
    root = joint("Root_Hero", (0, 0, 0))
    body = joint("Torso", (0, 0, 0.9 * height), root)
    head = joint("Head", (0, 0, 1.329 * height), body)
    head_model(kind, m, head, height)
    torso_model(kind, m, body, width, height)
    joints = limbs_model(kind, m, body, root, width, height)
    joints["head"] = head
    mantle = mantle_model(kind, m, body, width, height)
    if mantle:
        joints["mantle"] = mantle
    weapon(kind, m, joints["gripR"], False)
    weapon(kind, m, joints["gripR"], True)
    offhand(kind, m, joints["gripL"])
    add_tracks(kind, joints)
    return root


def validate_glb(filepath):
    with filepath.open("rb") as file:
        assert file.read(4) == b"glTF", filepath
        file.read(8)
        size, chunk = struct.unpack("<II", file.read(8))
        assert chunk == 0x4E4F534A, filepath
        data = json.loads(file.read(size))
    nodes = {node.get("name"): node for node in data["nodes"]}
    for node in ("Root_Hero", "Grip_R", "Grip_L", "Gear_primary", "Gear_alternate"):
        assert node in nodes, (filepath, node)
    for gear in ("Gear_primary", "Gear_alternate"):
        assert data["nodes"].index(nodes[gear]) in nodes["Grip_R"]["children"], (filepath, gear)
        assert any("mesh" in data["nodes"][i] for i in nodes[gear]["children"]), (filepath, gear)
    tracks = {entry["name"]: entry for entry in data["animations"]}
    assert set(tracks) == {"Idle", "Run", "Action", "Hit"}, (filepath, set(tracks))
    animated_joints = {"Torso", "Head"} | {f"{part}_{side}"
                       for side in "RL" for part in ("Shoulder", "Elbow", "Grip", "Hip", "Knee", "Boot")}
    if "Mantle" in nodes:
        animated_joints.add("Mantle")
    for clip, entry in tracks.items():
        node_names = {data["nodes"][channel["target"]["node"]]["name"] for channel in entry["channels"]
                      if channel["target"]["path"] == "rotation"}
        assert node_names == animated_joints, (filepath, clip, node_names ^ animated_joints)
    counts = ", ".join(f"{name} ({len(clip['channels'])} channels)" for name, clip in tracks.items())
    print(f'{filepath.name}: {filepath.stat().st_size:,} bytes, {len(nodes)} nodes, '
          f'clips {counts}')


def export_hero(kind, root, label_by_object):
    path = RUNTIME / "heroes" / f"{kind}.glb"
    path.parent.mkdir(parents=True, exist_ok=True)
    root.location = (0, 0, 0)
    objects = [root, *root.children_recursive]
    for obj in objects:
        obj.name = label_by_object[obj]
    # The master keeps each sculpted piece. The game version combines the pieces that share a pivot.
    for pivot in [obj for obj in objects if obj.type == "EMPTY"]:
        children = [obj for obj in pivot.children if obj.type == "MESH"]
        if len(children) > 1:
            batch(f"{pivot.name} mesh", children)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (root, *root.children_recursive):
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
                             export_apply=True, export_animation_mode="NLA_TRACKS",
                             export_optimize_animation_keep_anim_object=True,
                             export_frame_range=False, export_cameras=False, export_lights=False)
    validate_glb(path)
    for obj in (root, *root.children_recursive):
        obj.name = f"{kind}_{obj.name}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_end = 49
    roots = {}
    labels = {}
    for index, kind in enumerate(CLASSES):
        root = model(kind)
        roots[kind] = root
        collection = bpy.data.collections.new(f"COL_{kind}")
        scene.collection.children.link(collection)
        for obj in (root, *root.children_recursive):
            labels[obj] = obj.name
            obj.name = f"{kind}_{obj.name}"
            for original in list(obj.users_collection):
                original.objects.unlink(obj)
            collection.objects.link(obj)
        root.location.x = (index - 2) * 1.25
        for obj in root.children_recursive:
            if obj.name.endswith("_Gear_alternate"):
                for child in obj.children:
                    child.hide_set(True)
            if obj.animation_data:
                for track in obj.animation_data.nla_tracks:
                    track.mute = track.name != "Idle"
    scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version = 0
    master_path = str(SOURCE / "heroes.blend")
    bpy.ops.wm.save_as_mainfile(filepath=master_path, compress=True)
    for kind, root in roots.items():
        for obj in root.children_recursive:
            obj.hide_set(False)
            if obj.animation_data:
                for track in obj.animation_data.nla_tracks:
                    track.mute = False
        export_hero(kind, root, labels)
    if args.preview:
        bpy.ops.wm.open_mainfile(filepath=master_path)
        render_preview(args.preview, {kind: bpy.data.objects[f"{kind}_Root_Hero"] for kind in CLASSES})


def render_preview(path, roots):
    scene = bpy.context.scene
    for root in roots.values():
        for obj in root.children_recursive:
            if obj.name.endswith("_Gear_alternate"):
                for child in obj.children:
                    child.hide_render = True
    backdrop = material("Matte studio slate", (0.078, 0.112, 0.139), 0.84)
    box("Photographic stage", backdrop, (0, 0, -0.086), (200, 200, .17), 0)

    def point_at(obj, target):
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(0.4, -11, 2.6))
    scene.camera = bpy.context.object
    point_at(scene.camera, (0, 0, 0.91))
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 6.45
    for location, color, power, size in (
        ((-3, -5, 5), (1, .86, .70), 540, 5.0),
        ((4, -3, 3), (.69, .84, 1), 390, 5.0),
        ((0, 3, 4), (1, .83, .60), 540, 3.5),
    ):
        bpy.ops.object.light_add(type="AREA", location=location)
        obj = bpy.context.object
        obj.data.color = color
        obj.data.energy = power
        obj.data.shape = "DISK"
        obj.data.size = size
        point_at(obj, (0, 0, .9))
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1536
    scene.render.resolution_y = 610
    scene.render.resolution_percentage = 100
    path.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for root in roots.values():
        for obj in root.children_recursive:
            if obj.name.endswith("_Gear_alternate"):
                for child in obj.children:
                    child.hide_render = False


if __name__ == "__main__":
    main()
