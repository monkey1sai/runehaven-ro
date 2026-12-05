"""Expose the front edge of the beetle's folded membrane as the shells lift."""

import argparse
from hashlib import file_digest
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_creatures import rotation
from build_harbor_tripo_creature import export


SOURCE_SHA = "b0387b7e4e0c3807e3335b5b81e6431d5aede8cc844bf0f32c8193e66ff86937"
HALF_OPEN_FRAME = 10


def refine_membrane(mesh, sign):
    if len(mesh.vertices) != 84:
        raise ValueError(f"Unexpected membrane layout: {mesh.name}")
    colors = mesh.color_attributes["DorsalTint"].data
    for layer, reach in ((0, .155), (1, .105)):
        start = layer * 42
        for row, weight in ((1, 1), (2, .25)):
            for column in range(5):
                index = start + row * 5 + column
                point = mesh.vertices[index].co
                point.x += sign * .038 * weight
                point.y -= reach * weight
                point.z += .046 * weight
                r, g, b, a = colors[index].color
                colors[index].color = (r, g * (1 + weight * .31), b * (1 + weight * .38), a)

        # Re-seat the two existing vein strips on the changed membrane face.
        for branch, (row, edge) in enumerate(((1, 4), (2, 0))):
            for sample, (across, down, width) in enumerate(((0, 0, .004), (.54, .30, .0045), (.94, .92, .001))):
                column = 2 + across * (edge - 2)
                left = min(3, int(column))
                portion = column - left
                top = start + row * 5 + left
                bottom = top + 5
                middle = mesh.vertices[top].co.lerp(mesh.vertices[top + 1].co, portion)
                tip = mesh.vertices[bottom].co.lerp(mesh.vertices[bottom + 1].co, portion)
                point = middle.lerp(tip, down)
                for side in range(2):
                    index = start + 30 + branch * 6 + sample * 2 + side
                    mesh.vertices[index].co = (point.x, point.y + (side * 2 - 1) * width, point.z + .005)
    mesh.update()


def set_half_open_pose(rig):
    strip = rig.animation_data.nla_tracks["Action"].strips[0]
    curves = strip.action.layers[0].strips[0].channelbag(strip.action_slot).fcurves
    for sign, side in ((-1, "L"), (1, "R")):
        shell = f"shell_{side}"
        shell_basis = rig.pose.bones[shell].bone.matrix_local.to_3x3()
        shell_rotation = (shell_basis.inverted() @ rotation(18, sign * 9, -sign * 2) @ shell_basis).to_quaternion()
        for bone, property_name, values in (
            (shell, "rotation_quaternion", shell_rotation),
            (f"wing_{side}", "scale", (.82, .92, .86)),
        ):
            for index, value in enumerate(values):
                curve = curves.find(f'pose.bones["{bone}"].{property_name}', index=index)
                point, = (point for point in curve.keyframe_points if point.co.x == HALF_OPEN_FRAME)
                delta = value - point.co.y
                point.co.y = value
                point.handle_left.y += delta
                point.handle_right.y += delta
                curve.update()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    with args.source.open("rb") as source:
        if file_digest(source, "sha256").hexdigest() != SOURCE_SHA:
            raise ValueError("Supply the df574446 candidate's editable Blender source")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    root = bpy.data.objects["MillstoneBeetle"]
    rig, = (obj for obj in root.children_recursive if obj.type == "ARMATURE")
    for sign, side in ((-1, "L"), (1, "R")):
        refine_membrane(bpy.data.objects[f"SM_{root.name}_wing_{side}"].data, sign)
    set_half_open_pose(rig)
    export(root, output)


if __name__ == "__main__":
    main()
