"""Replace the necromancer's surface coat with individually skinned garment pieces."""

import argparse
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, verify
from refine_harbor_necromancer_parts import REAR_PANELS, surface_guides


PLUM = (.127, .033, .082)
LINING = (.147, .024, .057)
SHADE = (.083, .023, .058)
TRIM = (.39, .201, .076)
LEATHER = (.135, .062, .030)
METAL = (.56, .325, .115)


def remove_superseded_surface(body, guides):
    mesh = bmesh.new()
    mesh.from_mesh(body.data)
    discard = []
    tally = {"hems": 0, "shoulders": 0, "satchel": 0}
    for face in mesh.faces:
        point = face.calc_center_median()
        x, y, z = point
        width = abs(x)
        if .302 < z < .89 and width < .36 and (y > .079 or width > .247):
            # Existing overcoat extends beyond the Tripo guide after its first fitting.
            tally["hems"] += 1
            discard.append(face)
            continue
        if .30 < z < 1.075 and width < .33 and (y > .085 or width > .175):
            distance = min(guides[part].find_nearest(point)[3] for part in REAR_PANELS)
            if distance < .038:
                tally["hems"] += 1
                discard.append(face)
                continue
        if 1.48 < z < 1.60 and .148 < width < .247 and -.070 < y < .096:
            # The sculpted shelf top is replaced by the layered shoulder plates.
            if z > 1.555 - .39 * (width - .148) or abs(y - .023) > .055:
                tally["shoulders"] += 1
                discard.append(face)
                continue
        if -.242 < x < -.088 and y < -.128 and .972 < z < 1.174:
            tally["satchel"] += 1
            discard.append(face)
    assert all(tally.values()), tally
    bmesh.ops.delete(mesh, geom=discard, context="FACES")
    mesh.to_mesh(body.data)
    mesh.free()
    print("Replaced source faces:", tally)


def garment(name, rig, material, points, faces, colors, weights):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    mesh.materials.append(material)
    color = mesh.color_attributes.new(name="GearColor", type="FLOAT_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = color
    for polygon, value in zip(mesh.polygons, colors, strict=True):
        for loop in polygon.loop_indices:
            color.data[loop].color = (*value, 1.0)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = rig
    skin = obj.modifiers.new("Shared character rig", "ARMATURE")
    skin.object = rig
    groups = {bone: obj.vertex_groups.new(name=bone) for bone in rig.data.bones.keys()}
    for index, values in enumerate(weights):
        assert abs(sum(values.values()) - 1) < .00001, (name, index, values)
        for bone, amount in values.items():
            if amount > 0:
                groups[bone].add([index], amount, "REPLACE")
    return obj


def shell(name, rig, material, grid, strips, weights, flip=False, embroidered=False):
    """Make a lining and face from one grid, including closed perimeter and woven edge."""
    rows, cols = len(grid), len(grid[0])
    points = [Vector(point) for row in grid for point in row]
    front, colors = [], []
    for row in range(rows - 1):
        for col in range(cols - 1):
            i = row * cols + col
            face = (i, i + cols, i + cols + 1, i + 1)
            front.append(face[::-1] if flip else face)
            colors.append(strips[row][col])
    normal = (points[front[len(front)//2][1]] - points[front[len(front)//2][0]]).cross(
        points[front[len(front)//2][3]] - points[front[len(front)//2][0]]).normalized()
    count = len(points)
    lining = [p - normal * .006 for p in points]
    faces = front + [tuple(index + count for index in reversed(face)) for face in front]
    colors.extend([LINING] * len(front))
    perimeter = [*range(cols), *(row*cols+cols-1 for row in range(1, rows)),
                 *range(count-2, count-cols-1, -1), *(row*cols for row in range(rows-2, 0, -1))]
    for a, b in zip(perimeter, perimeter[1:] + perimeter[:1]):
        face = (a, b, b + count, a + count)
        faces.append(face[::-1] if flip else face)
        colors.append(SHADE)
    points.extend(lining)
    weights = weights + weights
    if embroidered:
        # Three fine stitched branches follow the panels and share their weights.
        for trace in (((2.67, 2.5), (3.30, 2.75), (3.70, 3.50), (4.30, 3.38)),
                      ((3.29, 2.76), (3.57, 2.48), (4.08, 2.02), (4.25, 2.23)),
                      ((3.65, 3.40), (3.93, 4.02), (4.36, 4.30))):
            start = len(points)
            for r, c in trace:
                row = int(r)
                for s in (-.10, .10):
                    column = int(c+s)
                    i = row * cols + column
                    a, b = c+s-column, r-row
                    weights_on_quad = ((1-a)*(1-b), a*(1-b), (1-a)*b, a*b)
                    indices = (i, i+1, i+cols, i+cols+1)
                    pt = sum((points[j]*w for j, w in zip(indices, weights_on_quad)), Vector())
                    points.append(pt+normal*.003)
                    weights.append({bone: sum(weights[j][bone]*w for j,w in zip(indices,weights_on_quad))
                                    for bone in weights[i]})
            for index in range(start, len(points)-2, 2):
                face = (index, index+2, index+3, index+1)
                faces.append(face[::-1] if flip else face)
                colors.append(TRIM)
    return garment(name, rig, material, points, faces, colors, weights)


def coat_tail(rig, material, side, rear):
    sign = -1 if side == "R" else 1
    # Sloping front rise opens the knees; the deep rear split parts below the hip.
    if rear:
        profiles = (((.002, .111, 1.111), (.098, .107, 1.11), (.170, .034, 1.10)),
                    ((.003, .155, .88), (.151, .173, .877), (.217, .041, .882)),
                    ((.036, .199, .65), (.173, .222, .615), (.264, .059, .619)),
                    ((.070, .173, .364), (.132, .223, .322), (.300, .064, .433)))
    else:
        profiles = (((.063, -.136, 1.101), (.122, -.121, 1.110), (.170, .034, 1.10)),
                    ((.112, -.161, .894), (.189, -.133, .887), (.217, .041, .882)),
                    ((.169, -.176, .702), (.235, -.138, .678), (.264, .059, .619)),
                    ((.218, -.176, .502), (.288, -.105, .387), (.300, .064, .433)))
    grid, weights, strips = [], [], []
    stations = (0, .038, .24, .50, .75, .963, 1)
    for position in (0, .30, .63, .83, .964, 1):
        along = min(2, int(position * 3))
        q = position * 3 - along
        controls = [Vector(a).lerp(Vector(b), q) for a, b in zip(profiles[along], profiles[along+1])]
        row = []
        for across in stations:
            segment = min(1, int(across * 2))
            x, y, z = controls[segment].lerp(controls[segment+1], across * 2 - segment)
            y += (1 if rear else -1) * position * .012 * math.sin(across * math.tau)
            if rear:
                y += .041 * position * math.sin(math.pi*across) + .037 * position**2 * (1-across)
            else:
                y -= .027 * position * (1-across)
            if side == "R":
                # Tuck the hip seam clear of the relaxed right hand in Idle.
                x -= .038 * max(0, 1-abs(z-.88)/.18) * across**2
            row.append((sign*x, y, z))
            leg = (.49 + (.14 if not rear else -.07) * (1-across)) * position
            shin = .42 * max(0, (.72-z)/.40)
            weights.append({"Pelvis": 1-leg-shin, f"Hip_{side}": leg, f"Knee_{side}": shin})
        grid.append(row)
    for row in range(len(grid) - 1):
        strips.append([TRIM if col == 0 or row == len(grid)-2 else
                       (PLUM if rear else LINING) if col in (1, 3, 4) else SHADE
                       for col in range(len(stations)-1)])
    return shell(f"Coat_{'Rear' if rear else 'Front'}_{side}", rig, material, grid, strips,
                 weights, flip=(side == "L") == rear, embroidered=True)


def shoulder(rig, material, side):
    sign = -1 if side == "R" else 1
    # Front seam, crest and rear seam have separate angles and a folded outer lip.
    profile = (((.085,-.098,1.551),(.089,-.053,1.614),(.088,.049,1.606),(.088,.091,1.557)),
               ((.134,-.105,1.532),(.144,-.060,1.590),(.149,.049,1.584),(.136,.096,1.530)),
               ((.207,-.076,1.472),(.213,-.041,1.551),(.206,.053,1.544),(.194,.103,1.490)),
               ((.239,-.062,1.428),(.253,-.023,1.497),(.247,.061,1.504),(.214,.092,1.460)),
               ((.235,-.066,1.422),(.248,-.028,1.488),(.242,.063,1.494),(.211,.095,1.453)))
    grid = [[(sign*x, y, z) for x, y, z in row] for row in profile]
    colors = [(SHADE, PLUM, SHADE), (PLUM, PLUM, PLUM), (SHADE, PLUM, SHADE), (TRIM, TRIM, TRIM)]
    weights = [{"Torso": 1-arm, f"Shoulder_{side}": arm}
               for arm in (.04, .16, .46, .71, .71) for _ in range(4)]
    return shell(f"Coat_Shoulder_{side}", rig, material, grid, colors, weights, flip=side == "R")


def satchel(rig, material):
    points, faces, colors = [], [], []
    center = Vector((-.163, -.153, 1.073))

    def box(offset, dimensions, value):
        i = len(points)
        for x, y, z in ((-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
                        (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)):
            dx, dy, dz = Vector((x*dimensions[0], y*dimensions[1], z*dimensions[2])) + Vector(offset)
            points.append(center + Vector((dx + .23*dz, dy + .24*dx, dz - .23*dx)))
        corners = ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))
        faces.extend(tuple(i+j for j in face) for face in corners)
        colors.extend([value]*len(corners))

    box((0, 0, 0), (.071, .042, .091), LEATHER)
    box((.009, -.041, .044), (.061, .009, .034), (.216, .104, .049))
    box((-.052, -.042, -.017), (.007, .005, .060), SHADE)
    for x, z, sx, sz in ((-.021, -.016, .004, .021), (.021, -.016, .004, .021),
                         (0, -.034, .021, .004), (0, .003, .021, .004), (0, -.015, .003, .014)):
        box((x, -.056, z), (sx, .006, sz), METAL)
    garment("Coat_GrimoireSatchel", rig, material, points, faces, colors, [{"Pelvis": 1}] * len(points))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("detailed", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    guides, _ = surface_guides(options.detailed.resolve(strict=True))
    output = options.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(options.source.resolve(strict=True)))
    bpy.context.preferences.filepaths.save_version = 0
    rig, = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    body = bpy.data.objects["Tripo_Body"]
    equipment, = bpy.data.objects["Gear_primary"].children
    material, = equipment.data.materials
    remove_superseded_surface(body, guides)
    for side in ("R", "L"):
        shoulder(rig, material, side)
        for rear in (False, True):
            coat_tail(rig, material, side, rear)
    satchel(rig, material)
    tracks = rig.animation_data.nla_tracks
    for track in tracks:
        track.mute = True
    inspect_deformation(body, tracks)
    tracks["Idle"].mute = False
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "necromancer.blend"))
    for gear in bpy.data.objects["Gear_alternate"].children:
        gear.hide_set(False)
    for track in tracks:
        track.mute = False
    target = output / "necromancer.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(target, expected_offhand=False)


if __name__ == "__main__":
    main()
