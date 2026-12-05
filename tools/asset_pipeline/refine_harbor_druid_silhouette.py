"""Fit the approved Druid's swept crown and layered leaf mantle in Blender."""

import argparse
from hashlib import file_digest
import json
from math import cos, exp, pi, radians, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, inspect_druid_grip, verify


SOURCE_SHA = "0c6e015afff49620a41f94cc19679d1e2130df978b159a71d89deab695309de1"

# Centerline, transverse half-width and raised center of each lock or leaf.
HAIR = (
    ("Swept front wave", (0, -1, .65), (.5522, .9706), (
        (.074, .027, 1.753, .015, .006), (.052, -.010, 1.779, .022, .009),
        (.015, -.042, 1.786, .024, .008), (-.029, -.062, 1.769, .022, .008),
        (-.059, -.072, 1.732, .015, .007), (-.091, -.059, 1.717, .002, .002),
    )),
    ("Near temple sweep", (-1, -.2, .1), (.1714, .627), (
        (-.047, -.036, 1.729, .014, .005), (-.066, .007, 1.725, .023, .010),
        (-.077, .041, 1.707, .020, .010), (-.087, .073, 1.685, .018, .010),
        (-.127, .086, 1.682, .002, .002),
    )),
    ("Far temple sweep", (1, .2, .2), (.1204, .6289), (
        (.091, -.014, 1.734, .014, .005), (.116, .027, 1.724, .021, .008),
        (.127, .069, 1.709, .022, .011), (.136, .112, 1.697, .018, .009),
        (.132, .159, 1.704, .002, .002),
    )),
    ("Upper swept tail", (.11, .66, .64), (.5522, .9706), (
        (.033, .063, 1.758, .017, .005), (.061, .110, 1.748, .029, .010),
        (.070, .156, 1.718, .027, .012), (.063, .183, 1.691, .019, .009),
        (.041, .209, 1.696, .002, .002),
    )),
    ("Rear left curl", (-.33, 1, .14), (.6394, .842), (
        (-.030, .109, 1.707, .016, .006), (-.056, .151, 1.680, .023, .012),
        (-.067, .171, 1.642, .022, .010), (-.071, .168, 1.604, .017, .009),
        (-.108, .146, 1.577, .002, .002),
    )),
    ("Rear center curl", (.18, 1, .05), (.1204, .6289), (
        (.042, .132, 1.713, .018, .005), (.067, .175, 1.678, .025, .011),
        (.074, .177, 1.639, .027, .010), (.067, .171, 1.600, .019, .010),
        (.037, .153, 1.537, .002, .002),
    )),
    ("Rear right curl", (.65, .8, .08), (.1714, .627), (
        (.083, .122, 1.669, .015, .006), (.110, .144, 1.643, .023, .010),
        (.126, .150, 1.605, .019, .010), (.131, .141, 1.571, .014, .008),
        (.154, .128, 1.555, .002, .002),
    )),
)

MANTLE = (
    ("Top gold leaf", (.27, -.76, .62), (.8088, .8847), (
        (.143, -.036, 1.480, .016, .004), (.196, -.072, 1.474, .030, .007),
        (.246, -.085, 1.454, .035, .011), (.301, -.078, 1.431, .027, .008),
        (.362, -.061, 1.421, .002, .002),
    )),
    ("Shoulder blade", (.68, -.33, .62), (.5325, .0266), (
        (.210, -.037, 1.456, .015, .004), (.258, -.071, 1.425, .031, .009),
        (.320, -.080, 1.403, .041, .012), (.361, -.072, 1.365, .028, .009),
        (.401, -.055, 1.328, .002, .002),
    )),
    ("Draping side blade", (.80, .12, .30), (.5852, .9076), (
        (.302, .016, 1.416, .015, .005), (.349, .020, 1.376, .037, .010),
        (.379, .035, 1.321, .041, .012), (.408, .053, 1.268, .029, .009),
        (.441, .077, 1.229, .002, .002),
    )),
    ("Rear overlap", (.43, .92, .25), (.0688, .9623), (
        (.199, .138, 1.461, .015, .005), (.245, .181, 1.429, .038, .009),
        (.291, .207, 1.380, .047, .012), (.330, .213, 1.324, .030, .009),
        (.366, .195, 1.279, .002, .002),
    )),
    ("Long back blade", (.12, 1, .15), (.0627, .8228), (
        (.166, .155, 1.416, .014, .004), (.181, .190, 1.363, .031, .008),
        (.205, .213, 1.290, .042, .013), (.215, .214, 1.213, .037, .011),
        (.215, .201, 1.146, .021, .007), (.199, .183, 1.087, .002, .002),
    )),
)


HEAD_CENTER = Vector((.022, .033, 1.628))
LOOK_FORWARD = Matrix.Rotation(radians(10.5), 3, "X")


def forward_pose(point):
    neck = max(0, min(1, (point.z - 1.505) / .078))
    neck = neck * neck * (3 - 2 * neck)
    return point.lerp(HEAD_CENTER + LOOK_FORWARD @ (point - HEAD_CENTER), neck)


def shape_head(body):
    for vertex in body.data.vertices:
        x, y, z = vertex.co
        if z < 1.505:
            continue
        if y > .104 and 1.54 < z < 1.68:
            rear = min(1, (y - .104) / .06)
            rounding = exp(-((z - 1.610) / .031) ** 2 - ((x - .022) / .106) ** 4)
            vertex.co.y -= .023 * rear * rounding
        face = max(0, min(1, (-y - .034) / .035))
        eye_span = exp(-((abs(x - .022) - .039) / .020) ** 4)
        brow = eye_span * exp(-((z - 1.670) / .015) ** 2)
        socket = eye_span * exp(-((z - 1.645) / .010) ** 2)
        nose = exp(-((x - .022) / .017) ** 2 - ((z - 1.622) / .021) ** 2)
        beard = exp(-((x - .022) / .055) ** 4 - ((z - 1.55) / .021) ** 2)
        vertex.co.y += face * (-.017 * brow + .006 * socket - .009 * nose + .009 * beard)
        vertex.co = forward_pose(vertex.co)
    body.data.update()


def make_layer(body, name, shapes, bones, pitch_head=False):
    points, polygons, texture = [], [], []
    sides = 8
    for _, facing, patch, rows in shapes:
        first = len(points)
        centers = [Vector(row[:3]) for row in rows]
        for ring, (center, (_, _, _, width, depth)) in enumerate(zip(centers, rows, strict=True)):
            tangent = (centers[min(len(rows)-1, ring+1)] - centers[max(0, ring-1)]).normalized()
            across = Vector(facing).cross(tangent).normalized()
            normal = tangent.cross(across).normalized()
            for i in range(sides):
                angle = 2 * pi * i / sides
                point = center + across * (width * cos(angle)) + normal * (depth * sin(angle))
                points.append(forward_pose(point) if pitch_head else point)
                texture.append((patch[0] + .0056 * cos(angle), patch[1] + .012 * (ring / (len(rows)-1) - .5)))
                if ring:
                    old = first + (ring - 1) * sides
                    nxt = (i + 1) % sides
                    polygons.append((old + i, old + nxt, old + sides + nxt, old + sides + i))
        polygons.append(tuple(range(first + sides - 1, first - 1, -1)))
        polygons.append(tuple(range(len(points) - sides, len(points))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], polygons)
    mesh.materials.append(body.active_material)
    uv = mesh.uv_layers.new(name=body.data.uv_layers.active.name)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    for loop in mesh.loops:
        uv.data[loop.index].uv = texture[loop.vertex_index]
    layer = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(layer)
    layer.parent = body.parent
    modifier = layer.modifiers.new("Character skin", "ARMATURE")
    modifier.object = body.parent
    for bone, weight in bones:
        group = layer.vertex_groups.new(name=bone)
        group.add(list(range(len(points))), weight, "REPLACE")
    return layer


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    with args.source.open("rb") as source:
        if file_digest(source, "sha256").hexdigest() != SOURCE_SHA:
            raise ValueError("Supply the ea877426 two-staff editable model")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    body = bpy.data.objects["Tripo_Body"]
    shape_head(body)
    hair = make_layer(body, "Sculpted crown locks", HAIR, (("Head", 1),), pitch_head=True)
    leaves = make_layer(body, "Left leaf mantle blades", MANTLE, (("Shoulder_L", .9), ("Torso", .1)))
    # Join the fitted pieces to the original skin, keeping one Babylon skin/export batch.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (body, hair, leaves):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "druid.blend"))
    tracks = body.parent.animation_data.nla_tracks
    for child in bpy.data.objects["Gear_alternate"].children:
        child.hide_set(False)
    for track in tracks:
        track.mute = False
    glb = output / "druid.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)
    for track in tracks:
        track.mute = True
    result = {"floor_m": inspect_deformation(body, tracks), "grip": inspect_druid_grip(body, tracks)}
    (output / "rig-check.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
