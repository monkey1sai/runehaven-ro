"""Create editable Blender source and the game GLB for the first harbor landmarks."""

from math import cos, hypot, pi, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, batch, box, export_glb, limb, material, mesh, projected_uv, stage_material, stage_surfaces


def root(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.empty_display_size = 0.4
    return obj


def finish(name, objects, parent, repeat=(0.9, 0.9)):
    batch(name, objects)
    obj = objects[0]
    projected_uv(obj, repeat)
    transform = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = transform
    return obj


def palette():
    surfaces = stage_surfaces()
    colors = [
        ("stone", "Harbor roan ashlar", (0.38, 0.37, 0.32), "stone"),
        ("shadow", "Slate grey joints", (0.17, 0.20, 0.21), "stone"),
        ("trim", "Cream-cut limestone", (0.55, 0.47, 0.34), "stone"),
        ("plaster", "Warm white limewash", (0.68, 0.58, 0.40), "stone"),
        ("wood", "Tarred oak framing", (0.14, 0.073, 0.036), "wood"),
        ("cedar", "Honey cedar", (0.42, 0.236, 0.105), "wood"),
        ("roof", "Verdigris-blue shakes", (0.067, 0.175, 0.174), "wood"),
        ("roof_dark", "Deep green shakes", (0.051, 0.132, 0.146), "wood"),
        ("blue", "Loom-dyed port blue", (0.052, 0.23, 0.288), "cloth"),
        ("red", "Ferry oxide paint", (0.51, 0.107, 0.058), "wood"),
        ("gold", "Gilded flax cord", (0.83, 0.53, 0.21), "cloth"),
        ("linen", "Undyed sailcloth", (0.81, 0.71, 0.49), "cloth"),
        ("dark", "Wrought iron", (0.055, 0.061, 0.065), None),
    ]
    result = {}
    for identifier, name, color, surface in colors:
        mat = result[identifier] = material(name, color, 0.78)
        if surface:
            stage_material(mat, surfaces[surface])
    amber = result["glow"] = material("Lantern amber", (0.94, 0.48, 0.12), 0.35)
    shader = amber.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Emission Color"].default_value = (0.95, 0.48, 0.12, 1)
    shader.inputs["Emission Strength"].default_value = 0.55
    return result


def lantern(parts, p, position, size=1):
    x, y, z = position
    parts.extend([
        box("Amber pane", p["glow"], (x, y, z), (0.22 * size, 0.22 * size, 0.34 * size), 0.015),
        box("Iron sill", p["dark"], (x, y, z - 0.18 * size), (0.28 * size, 0.28 * size, 0.06 * size)),
        limb("Pitched lantern cap", p["dark"], (x, y, z + 0.14 * size), (x, y, z + 0.32 * size),
             0.21 * size, 0.045 * size, 4),
    ])
    for a in (-0.115, 0.115):
        for b in (-0.115, 0.115):
            parts.append(limb("Lamp stile", p["dark"], (x + a * size, y + b * size, z - 0.17 * size),
                              (x + a * size, y + b * size, z + 0.14 * size), 0.018 * size, 0.018 * size, 5))


def city_gate(p):
    gate = root("Route_CityGate")
    masonry, cloth, fixtures = [], [], []
    for x in (-2.06, 2.06):
        y = 5.70
        masonry.extend([
            limb("Limestone plinth", p["trim"], (x, y, -0.40), (x, y, 0.21), 0.90, 0.88, 12),
            limb("Stone stack", p["shadow"], (x, y, 0.18), (x, y, 3.04), 0.735, 0.665, 12),
            limb("Projecting corbel", p["trim"], (x, y, 2.80), (x, y, 3.19), 0.78, 0.90, 12),
        ])
        for index in range(10):
            base = 0.21 + index * 0.257
            radius = 0.79 - index * 0.007
            ring = limb("Dressed stone course", p["stone"] if index % 4 else p["trim"],
                        (x, y, base), (x, y, base + 0.244), radius, radius - 0.009, 12)
            ring.rotation_euler.z = (index % 2) * pi / 12
            masonry.append(ring)
        for start, end, lower, upper, key in (
            (3.16, 3.22, 0.97, 0.975, "gold"),
            (3.21, 3.59, 0.97, 0.655, "roof"),
            (3.58, 4.06, 0.67, 0.37, "roof_dark"),
            (4.05, 4.76, 0.38, 0.075, "roof"),
            (4.74, 4.99, 0.085, 0.015, "gold"),
        ):
            canopy = limb("Swept turret roof", p[key], (x, y, start), (x, y, end), lower, upper, 12)
            for face in canopy.data.polygons:
                face.use_smooth = len(face.vertices) == 4
            masonry.append(canopy)

        for facing in (-1, 1):
            face_y = y + facing * 0.82
            top = 2.59
            cloth.append(mesh("Forked indigo pennant", [
                (x - 0.31, face_y, top), (x + 0.31, face_y, top), (x + 0.28, face_y + 0.04 * facing, 1.53),
                (x, face_y, 1.65), (x - 0.26, face_y + 0.06 * facing, 1.48),
            ], [(0, 1, 2, 3, 4)], [p["blue"]]))
            cloth.append(mesh("Embroidered compass badge", [
                (x, face_y + 0.04 * facing, 2.40), (x + 0.113, face_y + 0.05 * facing, 2.11),
                (x, face_y + 0.045 * facing, 1.88), (x - 0.113, face_y + 0.05 * facing, 2.11),
            ], [(0, 1, 2, 3)], [p["gold"]]))
            fixtures.append(limb("Swaged pennant rod", p["gold"], (x - 0.39, face_y, top + 0.035),
                                 (x + 0.39, face_y, top + 0.035), 0.03, 0.03, 8))
        side_x = x + (-0.49 if x > 0 else 0.49)
        lantern(fixtures, p, (side_x, y - 0.52, 1.19), 0.9)
    finish("Gate_Stonework", masonry, gate)
    finish("Gate_Pennants", cloth, gate, (0.52, 0.62))
    finish("Gate_Fixtures", fixtures, gate)


def mill(p):
    mill_root = root("Route_Mill")
    x, y = 3.01, 38.0
    width, length = 4.7, 5.4
    floor, eave, ridge = 0.56, 3.05, 4.81
    house = [
        box("Mill stone foundation", p["shadow"], (x, y, 0.06), (width + 0.30, length + 0.30, 1.07), 0.12),
        box("Limestone sill", p["trim"], (x, y, floor), (width + 0.17, length + 0.16, 0.24), 0.06),
        box("Plastered mill walls", p["plaster"], (x, y, (floor + eave) / 2), (width, length, eave - floor), 0.06),
    ]
    for face_y in (y - length / 2, y + length / 2):
        house.append(mesh("Limewashed gable", [(x - width / 2, face_y, eave), (x + width / 2, face_y, eave),
                                            (x, face_y, ridge)], [(0, 1, 2)], [p["plaster"]]))
        for face_x in (x - width / 2 + 0.01, x, x + width / 2 - 0.01):
            house.append(box("Vertical half-timber", p["wood"], (face_x, face_y, (floor + eave) / 2),
                             (0.19, 0.19, eave - floor), 0.024))
        house.append(box("Gable timber", p["wood"], (x, face_y, (ridge + eave) / 2),
                         (0.18, 0.17, ridge - eave), 0.018))
        house.append(box("Gridded attic glass", p["shadow"], (x + 0.47, face_y, 3.48),
                         (0.34, 0.19, 0.50), 0.025))
    for face_x in (x - width / 2, x + width / 2):
        sign = 1 if face_x > x else -1
        for span in (y - 2.25, y - 0.78, y + 0.78, y + 2.25):
            house.append(box("Framing post", p["wood"], (face_x, span, (floor + eave) / 2),
                             (0.19, 0.21, eave - floor)))
        for span in (y - 1.37, y + 1.37):
            house.extend([
                box("Cedar shutter frame", p["cedar"], (face_x + sign * 0.03, span, 2.13), (0.15, 0.77, 0.83)),
                box("Deep mullioned glass", p["shadow"], (face_x + sign * 0.11, span, 2.13), (0.055, 0.59, 0.68)),
                box("Vertical glass mullion", p["wood"], (face_x + sign * 0.135, span, 2.13), (0.05, 0.07, 0.66)),
                box("Horizontal glass mullion", p["wood"], (face_x + sign * 0.135, span, 2.13), (0.05, 0.60, 0.07)),
            ])
        for z in (1.19, 2.86):
            house.append(box("Side beam", p["wood"], (face_x, y, z), (0.22, length + 0.05, 0.21)))
    face_y = y - length / 2
    house.extend([
        box("Front timber rail", p["wood"], (x, face_y, 2.88), (width + 0.10, 0.20, 0.22)),
        box("Mill plank door", p["wood"], (x - 0.64, face_y - 0.05, 1.52), (1.02, 0.22, 1.77), 0.05),
        box("Worn door ledge", p["trim"], (x - 0.64, face_y - 0.37, 0.25), (1.30, 0.76, 0.49), 0.06),
        box("Door bar", p["cedar"], (x - 0.64, face_y - 0.185, 1.75), (0.91, 0.08, 0.11)),
    ])
    lantern(house, p, (x + 1.30, face_y - 0.20, 2.16))
    for face_y in (y - length / 2, y + length / 2):
        for sign in (-1, 1):
            house.append(limb("Diagonal oak brace", p["wood"], (x + sign * 0.12, face_y, 2.13),
                              (x + sign * 1.97, face_y, 2.81), 0.126, 0.126, 4))
    rng = Random(830)
    roof = []
    for side in (-1, 1):
        spread = width / 2 + 0.43
        drop = ridge - (eave - 0.32)
        slant = hypot(spread, drop)
        for course in range(9):
            offset = (course + 0.47) / 9
            boundaries = [0, *(j + 0.5 for j in range(10)), 10] if course % 2 else list(range(11))
            for left, right in zip(boundaries, boundaries[1:]):
                along_ridge = ((left + right) / 2 - 5) * 0.63
                tile = box("Overlapping roof shake", p[rng.choice(("roof", "roof", "roof_dark"))],
                           (x + side * spread * offset, y + along_ridge, ridge - offset * drop),
                           (slant / 9 + 0.11, (right - left) * 0.63 - 0.006, 0.115), 0.014)
                tile.rotation_euler.y = side * Vector((spread, drop - 0.20)).angle(Vector((1, 0)))
                roof.append(tile)
    roof.append(limb("Ridge cap", p["wood"], (x, y - 3.15, ridge + 0.04), (x, y + 3.15, ridge + 0.04), 0.13, 0.13, 8))
    roof.extend([
        box("Mill chimney", p["stone"], (x - 1.12, y + 1.83, 4.19), (0.59, 0.64, 1.82), 0.045),
        box("Chimney crown", p["trim"], (x - 1.12, y + 1.83, 5.08), (0.73, 0.78, 0.18), 0.05),
    ])
    finish("Mill_HalfTimber", house, mill_root)
    finish("Mill_Shakes", roof, mill_root, (0.75, 1.2))

    center = Vector((6.38, 37.35, 1.62))
    wheel = root("Mill_Wheel", center, mill_root)
    radius = 1.99
    def radial(depth, angle, distance):
        return center + Vector((depth, distance * cos(angle), distance * sin(angle)))
    moving = [limb("Wheel axle", p["wood"], center - Vector((1.23, 0, 0)),
                   center + Vector((0.66, 0, 0)), 0.17, 0.15, 12)]
    for side in (-0.27, 0.27):
        for index in range(32):
            a, b = index * pi / 16, (index + 1) * pi / 16
            moving.append(limb("Segmented oak tread", p["wood"],
                               radial(side, a, radius - 0.10), radial(side, b, radius - 0.10),
                               0.119, 0.119, 5))
        for index in range(8):
            a = index * pi / 4
            moving.append(limb("Wheel spoke", p["cedar"], radial(side, a, 0.10),
                               radial(side, a, radius - 0.13), 0.092, 0.069, 6))
    for index in range(16):
        a = index * pi / 8
        paddle = box("Wheel bucket paddle", p["cedar"], radial(0, a, radius - 0.06),
                     (0.72, 0.40, 0.103), 0.026)
        paddle.rotation_euler.x = a
        moving.append(paddle)
        moving.append(limb("Paddle pin", p["dark"], radial(0.285, a, radius - 0.13),
                           radial(0.345, a, radius - 0.13), 0.039, 0.03, 5))
    finish("Mill_Paddles", moving, wheel, (0.7, 0.8))


def ferry(p):
    ferry_root = root("Route_Ferry")
    x, y = 6.14, 64.63

    def hull_band(radius, length, height, sheer):
        return [(x + radius * cos(angle) * (1.10 - 0.10 * cos(4 * angle)), y + length * sin(angle),
                 height + sheer * sin(angle)**4) for angle in (n * pi / 16 for n in range(32))]

    rings = ((0.34, 2.65, -0.90, 0.19), (0.90, 3.05, -0.54, 0.28),
             (1.36, 3.38, 0.08, 0.53), (1.40, 3.42, 0.16, 0.55),
             (1.22, 3.22, 0.145, 0.49), (0.85, 2.95, -0.26, 0.24))
    vertices = [v for ring in rings for v in hull_band(*ring)]
    faces = [(row * 32 + j, row * 32 + (j + 1) % 32, (row + 1) * 32 + (j + 1) % 32, (row + 1) * 32 + j)
             for row in range(len(rings) - 1) for j in range(32)]
    faces.extend([tuple(reversed(range(32))), tuple(range(160, 192))])
    hull = mesh("Lapstrake ferry hull", vertices, faces, [p["wood"], p["red"], p["cedar"]])
    for face in hull.data.polygons:
        face.material_index = (0, 1, 2, 2, 0, 0)[face.index // 32]
        face.use_smooth = face.index < 160
    fittings = [hull]
    for offset in (-2.14, -1.19, 1.01, 2.01):
        fittings.append(box("Cedar thwart", p["cedar"], (x, y + offset, -0.02),
                            (2.32 - abs(offset) * .32, 0.37, 0.14), 0.035))
    for side in (-1, 1):
        for offset in (-1.63, 1.63):
            fittings.append(limb("Ferry awning post", p["wood"], (x + side * 0.92, y + offset, -0.06),
                                 (x + side * 0.92, y + offset, 1.75), 0.063, 0.044, 8))
    for row in range(8):
        for index in range(8):
            p1, p2 = row / 8, (row + 1) / 8
            q1, q2 = index / 8, (index + 1) / 8
            def canvas(u, v):
                return (x + (u - 0.5) * 2.20, y + (v - 0.5) * 3.68,
                        1.72 + 0.30 * sin(pi * u) - 0.06 * sin(pi * v) * sin(4 * pi * u)**2)
            fittings.append(mesh("Woven ferry awning", [canvas(p1, q1), canvas(p2, q1), canvas(p2, q2), canvas(p1, q2)],
                                 [(0, 1, 2, 3)], [p["red"] if row in (0, 7) else p["linen"]]))
    finish("Ferry_Launch", fittings, ferry_root, (0.78, 0.84))

    landing = []
    for dock_y in (62.45, 65.55):
        landing.extend([
            limb("Larch mooring pile", p["wood"], (8.12, dock_y, -0.82), (8.12, dock_y, 0.69), 0.137, 0.122, 9),
            limb("Brass post cap", p["gold"], (8.12, dock_y, 0.68), (8.12, dock_y, 0.77), 0.136, 0.11, 9),
            limb("Taut hemp mooring", p["linen"], (8.10, dock_y, 0.51), (7.37, dock_y + 0.43, 0.23),
                 0.037, 0.028, 7),
        ])
    sign_x, sign_y = 15.90, 64.0
    landing.extend([
        box("Quayside waymark post", p["wood"], (sign_x, sign_y, 0.77), (0.25, 0.24, 1.75), 0.045),
        box("Ferry pictogram sign frame", p["gold"], (sign_x, sign_y, 1.54), (0.81, 0.125, 0.70), 0.065),
        box("Painted sign face", p["blue"], (sign_x, sign_y, 1.54), (0.71, 0.151, 0.59), 0.035),
    ])
    for side in (-1, 1):
        front = sign_y + side * 0.083
        landing.append(mesh("Ferry waymark painted boat", [
            (sign_x - 0.25, front, 1.45), (sign_x + 0.25, front, 1.45), (sign_x + 0.15, front, 1.35),
            (sign_x - 0.15, front, 1.35),
        ], [(0, 1, 2, 3)], [p["gold"]]))
        landing.append(mesh("Ferry waymark painted sail", [
            (sign_x - 0.13, front, 1.49), (sign_x + 0.10, front, 1.49), (sign_x + 0.10, front, 1.73),
        ], [(0, 1, 2)], [p["linen"]]))
    lantern(landing, p, (sign_x, sign_y, 2.10))
    finish("Ferry_Waymark", landing, ferry_root)


def validate():
    expected_roots = {"Route_CityGate", "Route_Mill", "Route_Ferry"}
    assert {obj.name for obj in bpy.context.scene.objects if obj.parent is None} == expected_roots
    wheel = bpy.data.objects["Mill_Wheel"]
    assert wheel.parent.name == "Route_Mill" and len(wheel.children) == 1
    assert abs(wheel.location.x - 6.38) < 0.001 and hypot(*wheel.rotation_euler) < 0.001
    bpy.context.view_layer.update()
    for gate_mesh in bpy.data.objects["Route_CityGate"].children:
        assert min(abs((gate_mesh.matrix_world @ v.co).x) for v in gate_mesh.data.vertices) >= 1.08
    for image in bpy.data.images:
        if image.users:
            assert image.packed_file, image.name


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    collection = bpy.data.collections.new("COL_Harbor_Route_Landmarks")
    bpy.context.scene.collection.children.link(collection)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[collection.name]
    p = palette()
    city_gate(p)
    mill(p)
    ferry(p)
    validate()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "route-landmarks.blend"), compress=True)
    export_glb("route-landmarks")


if __name__ == "__main__":
    main()
