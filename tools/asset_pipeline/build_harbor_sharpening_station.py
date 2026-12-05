"""Build and check the gate armorer's sharpening station against the exported NPC."""

from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import box, projected_uv


STONE_X = .16
STONE_Y = -.37
STONE_TOP = 1.0025
STONE_THICKNESS = .055


def load_materials(library):
    names = ["Honey cedar", "Harbor roan ashlar"]
    with bpy.data.libraries.load(str(library)) as (available, destination):
        if any(name not in available.materials for name in names):
            raise ValueError("The harbor landmark library must contain cedar and ashlar materials")
        destination.materials = names
    return destination.materials


def station(wood, stone):
    root = bpy.data.objects.new("Armorer_Sharpening_Station", None)
    bpy.context.collection.objects.link(root)
    table = [
        box("Cedar trestle leg", wood, (x, y, .435), (.091, .103, .87), .008)
        for x in (-.34, .34) for y in (-.25, -.59)
    ]
    for x in (-.34, .34):
        table.append(box("Trestle brace", wood, (x, -.42, .27), (.072, .39, .082), .007))
    table.append(box("Long stretcher", wood, (0, -.42, .27), (.72, .076, .081), .008))
    for index in range(4):
        y = -.25 - index * .11
        table.append(box("Joined cedar worktop plank", wood, (0, y, .9075), (.83, .107, .075), .007))
    table.append(box("Stone bedding block", wood, (STONE_X, STONE_Y, .9475), (.435, .17, .023), .004))
    for x in (STONE_X - .218, STONE_X + .218):
        table.append(box("Retaining cleat", wood, (x, STONE_Y, .96), (.025, .17, .047), .004))
    whetstone = box("Armorer_Whetstone", stone, (STONE_X, STONE_Y, STONE_TOP - STONE_THICKNESS / 2),
                    (.413, .113, STONE_THICKNESS), .011)
    for part in (*table, whetstone):
        projected_uv(part, (.38, .44))
        part.parent = root


def turnaround_station(wood, stone):
    """Match the approved cedar workbench while keeping the blade working plane."""
    root = bpy.data.objects.new("Armorer_Sharpening_Station", None)
    bpy.context.collection.objects.link(root)
    table_y = -.535  # Set the legs behind the armorer's standing area.
    stone_height = .224
    deck_top = STONE_TOP - stone_height

    def cedar(name, xyz, size, edge, grain_axis=0, tint=(1, 1, 1)):
        piece = box(name, wood, xyz, size, edge)
        uv = piece.data.uv_layers.active
        color = piece.data.color_attributes.new("Cedar tone", "FLOAT_COLOR", "CORNER")
        for face in piece.data.polygons:
            normal_axis = max(range(3), key=lambda axis: abs(face.normal[axis]))
            along, across = sorted((axis for axis in range(3) if axis != normal_axis),
                                   key=lambda axis: axis != grain_axis)
            for loop_index in face.loop_indices:
                point = piece.data.vertices[piece.data.loops[loop_index].vertex_index].co
                # The shared cedar texture runs along V, with growth rings across U.
                uv.data[loop_index].uv = (point[across] / .66 + xyz[0], point[along] / .88 + xyz[1])
                color.data[loop_index].color = (*tint, 1)
        piece.parent = root

    cedar("Cedar worktop", (STONE_X, table_y, deck_top - .0725), (1.93, .80, .145), .014)
    for x in (STONE_X - .795, STONE_X + .795):
        for y in (table_y - .258, table_y + .258):
            cedar("Cedar post", (x, y, .317), (.198, .18, .634), .009, grain_axis=2)
        cedar("Side apron", (x, table_y, .566), (.115, .46, .15), .008, grain_axis=1, tint=(.57, .39, .32))
        cedar("Side stretcher", (x, table_y, .232), (.103, .46, .107), .008, grain_axis=1)
    for y in (table_y - .256, table_y + .256):
        cedar("Long apron", (STONE_X, y, .566), (1.57, .094, .15), .009, tint=(.57, .39, .32))
        cedar("Long stretcher", (STONE_X, y, .234), (1.57, .091, .116), .009)
    for x in (STONE_X - .675, STONE_X + .675):
        cedar("Retaining cleat", (x, STONE_Y, deck_top + .0715), (.176, .46, .143), .010, grain_axis=1)
    # Drop the left end by 16 mm under the moving hilt, then ramp to the original working plane.
    profile = [(-.436, deck_top), (.756, deck_top), (.756, STONE_TOP),
               (-.036, STONE_TOP), (-.069, STONE_TOP - .016), (-.436, STONE_TOP - .016)]
    vertices = [(x, STONE_Y + y, z) for y in (-.25, .25) for x, z in profile]
    count = len(profile)
    faces = [tuple(range(count)), tuple(reversed(range(count, 2 * count)))]
    for index in range(count):
        next_index = (index + 1) % count
        faces.append((next_index, index, index + count, next_index + count))
    mesh = bpy.data.meshes.new("Whetstone profile")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    whetstone = bpy.data.objects.new("Armorer_Whetstone", mesh)
    bpy.context.collection.objects.link(whetstone)
    mesh.materials.append(stone)
    bevel = whetstone.modifiers.new("Worn edges", "BEVEL")
    bevel.width = .008
    projected_uv(whetstone, (.37, .36))
    whetstone.parent = root


def sha(path):
    return sha256(path.read_bytes()).hexdigest()


def evaluate(station_glb, armorer_glb):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    for path in (station_glb, armorer_glb):
        bpy.ops.import_scene.gltf(filepath=str(path))
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    blade = bpy.data.objects["Sharpening_Blade"]
    stone = bpy.data.objects["Armorer_Whetstone"]
    rig.animation_data.action = None
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != "Sharpen"
    # Use a vertex on the underside of the steel edge beside the blade tip, clear of the handle.
    blade_vertices = [v.co for v in blade.data.vertices]
    edge = min((point for point in blade_vertices if .30 < point.x < .40),
               key=lambda point: point.z - point.y * .001)
    stone_inverse = stone.matrix_world.inverted()
    down = stone_inverse.to_3x3() @ Vector((0, 0, -1))

    def stone_surface(position, min_normal=.99):
        start = stone_inverse @ (position + Vector((0, 0, .20)))
        hit, point, normal, _ = stone.ray_cast(start, down)
        if hit and (stone.matrix_world.to_3x3() @ normal).z >= min_normal:
            return stone.matrix_world @ point
        return None

    samples = []
    for frame in range(1, 32):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        blade_contact = blade.matrix_world @ edge
        stone_contact = stone_surface(blade_contact)
        if stone_contact is None:
            raise ValueError(f"Blade misses the whetstone working face at frame {frame}: {blade_contact}")
        for vertex in blade_vertices:
            point = blade.matrix_world @ vertex
            surface = stone_surface(point, min_normal=.01)
            if surface is not None and point.z < surface.z - .0002:
                raise ValueError(f"Blade or hilt penetrates the working surface at frame {frame}")
        samples.append({"frame": frame, "edge_xyz_m": [round(v, 6) for v in blade_contact],
                        "stone_xyz_m": [round(v, 6) for v in stone_contact],
                        "gap_mm": round((blade_contact.z - stone_contact.z) * 1000, 2)})
    gaps = [sample["gap_mm"] for sample in samples]
    edge_x = [sample["edge_xyz_m"][0] for sample in samples]
    print("Measured blade gaps in millimeters:", min(gaps), max(gaps))
    if min(gaps) < 0 or max(gaps) > 2 or max(edge_x) - min(edge_x) < .20:
        raise ValueError("Blade edge must move at least 0.20 m along the stone with 0–2 mm clearance")
    return {
        "station_glb_sha256": sha(station_glb), "armorer_glb_sha256": sha(armorer_glb), "fps": 30,
        "clip": "Sharpen", "clearance_mm": [min(gaps), max(gaps)], "frames": samples,
    }


def build(args):
    landmark = args.landmark.resolve(strict=True)
    armorer = args.armorer.resolve(strict=True)
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    materials = load_materials(landmark)
    if args.turnaround:
        turnaround_station(*materials)
    else:
        station(*materials)
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "sharpening-station.blend"))
    glb = output / "sharpening-station.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animations=False,
                              export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE" if args.turnaround else "MATERIAL")
    report = evaluate(glb, armorer)
    if args.turnaround and report["clearance_mm"] != [.5, .5]:
        raise ValueError("The revised bench must preserve the 0.5 mm blade clearance")
    (output / "sharpening-contact-check.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--landmark", type=Path, required=True)
    parser.add_argument("--armorer", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--turnaround", action="store_true", help="Build the approved wide cedar workbench")
    build(parser.parse_args(sys.argv[sys.argv.index("--") + 1:]))
