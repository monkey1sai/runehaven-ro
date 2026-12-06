"""Refit the existing necromancer coat panels to the approved turnaround."""

import argparse
import hashlib
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify


BASELINE_BLEND = "08a4338e672e1666775ad32c04b6df01a5f14cbb681825389b4bc38cf0ec806b"

# Both lining and outer cloth have the same six rows and seven columns.
# The first row meets the waist and the last column joins the side seam.
ROW_INFLUENCE = (0, .08, .37, .65, .90, 1)
SEAM_INFLUENCE = (1, 1, .95, .82, .52, .10, 0)
FRONT_OPENING = (1, .98, .68, .23, 0, 0, 0)
REAR_OPENING = (1, .90, .54, .15, 0, 0, 0)
REAR_HEM = (0, .08, .48, 1, .63, .12, 0)


def fit_panel(panel, rear, side):
    vertices = panel.data.vertices
    columns = len(SEAM_INFLUENCE)
    layer_size = len(ROW_INFLUENCE) * columns
    if len(vertices) != 2 * layer_size:
        raise ValueError(f"Unexpected coat panel topology: {panel.name}")
    sign = -1 if side == "R" else 1
    for vertex in vertices:
        row, column = divmod(vertex.index % layer_size, columns)
        lower = ROW_INFLUENCE[row]
        seam = SEAM_INFLUENCE[column]
        if rear:
            # Taper the projecting side profile while preserving the low inner tail.
            vertex.co.y -= .060 * seam * lower
            vertex.co.z += .084 * REAR_HEM[column] * lower
            # Narrow the high part of the split; keep separation and width at the hem.
            opening = (0, 0, .020, .035, .023, .012)[row]
            vertex.co.x -= sign * opening * REAR_OPENING[column]
        else:
            # Pull the front cloth toward the shin and lift the inner edge.
            vertex.co.y += .057 * seam * lower
            vertex.co.z += (.073 if side == "R" else .099) * FRONT_OPENING[column] * lower
        # Shift both halves equally at the side seam to preserve the sewn join.
        vertex.co.x += sign * .014 * (1 - seam) * lower
    panel.data.update()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_blend", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if hashlib.sha256(args.source_blend.read_bytes()).hexdigest() != BASELINE_BLEND:
        raise ValueError("Expected the editable necromancer tailored hem baseline")

    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source_blend.resolve(strict=True)))
    for side in ("L", "R"):
        fit_panel(bpy.data.objects[f"Coat_Front_{side}"], rear=False, side=side)
        fit_panel(bpy.data.objects[f"Coat_Rear_{side}"], rear=True, side=side)

    bpy.ops.wm.save_as_mainfile(filepath=str(output / "necromancer.blend"))
    for gear in bpy.data.objects["Gear_alternate"].children:
        gear.hide_set(False)
    rig, = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    for track in rig.animation_data.nla_tracks:
        track.mute = False
    target = output / "necromancer.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(target, expected_offhand=False)


if __name__ == "__main__":
    main()
