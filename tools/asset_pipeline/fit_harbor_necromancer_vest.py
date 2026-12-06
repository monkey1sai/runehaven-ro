"""Fit the necromancer's travel vest above the moving coat panels."""
from argparse import ArgumentParser
from hashlib import sha256
from math import hypot
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_wardrobe_candidates import export_selection


def fit_hem(vest):
    for vertex in vest.data.vertices:
        x, y, z = vertex.co
        radius = hypot(x, y)
        if z >= 1.22 or radius < .001:
            continue
        rear = max(0, y / radius)
        side = abs(x) / radius
        taper = min(1, max(0, (1.22 - z) / .28))
        falloff = taper * taper * (3 - 2 * taper)
        # Make room for the coat as it follows the hips, carrying the attached
        # trim and back lacing through the same smooth surface adjustment.
        vertex.co.z += (.063 + .028 * rear) * falloff
        allowance = (.009 + .031 * rear + .013 * side) * falloff
        vertex.co.x += x / radius * allowance
        vertex.co.y += y / radius * allowance
    vest.data.update()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("wardrobe_blend", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source = args.wardrobe_blend.resolve(strict=True)
    if sha256(source.read_bytes()).hexdigest() != "da71dcb238e9470a72e85bb8886d3cbfabbb468dd026eff13bcf0aaaecb91749":
        raise ValueError("Expected the approved necromancer wardrobe fitting master")
    args.output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    rig, = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    vest = bpy.data.objects["G14_Mill_Traveler_Vest"]
    fit_hem(vest)
    bpy.ops.wm.save_as_mainfile(filepath=str(args.output / "wardrobe-fit.blend"))
    root = [rig.parent] if rig.parent else []
    export_selection(args.output / "g14-vest.glb", [*root, rig, vest])


if __name__ == "__main__":
    main()
