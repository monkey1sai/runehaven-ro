"""Bake the four Meadow village fronts as one Blender-authored P1 GLB."""

import json
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets_raw/world/harbor/pilot"
sys.path.insert(0, str(Path(__file__).parent))
from build_harbor import batch, box, material, projected_uv
from continent_environment import Surface

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.scene.unit_settings.system = "METRIC"
world = ROOT / "src/data/world"
layout = json.loads((world / "world-blockout.json").read_text(encoding="utf-8"))
surface = Surface(json.loads((world / "continent-surface.json").read_text(encoding="utf-8")))
meadow = next(mark for mark in layout["landmarks"] if mark["id"] == "meadow")

# Runtime reuses the existing shared PBR finishes for oak, plaster, painted timber and stone.
materials = {name: material(name, color) for name, color in {
    "Village oak": (.24, .115, .046), "Village golden oak": (.49, .27, .11),
    "Village limewash": (.68, .57, .41), "Village cut stone": (.50, .42, .32),
    "Village green paint": (.23, .30, .18), "Village blue paint": (.16, .30, .34),
    "Village warm glass": (.26, .43, .53), "Village brass": (.50, .26, .07),
}.items()}
materials["Village warm glass"].node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = .38
batches = []


def facade(name, dx, dz, scale, trim, trade):
    x, y = meadow["x"] + dx, meadow["z"] + dz
    z = surface.sample(x, y)
    groups = {}

    def piece(label, finish, at, size, slope=0):
        obj = box(label, materials[finish], tuple(base + coord * scale for base, coord in zip((x, y, z), at)),
                  tuple(coord * scale for coord in size), .018 * scale)
        obj.rotation_euler.y = slope
        bpy.context.view_layer.update()
        projected_uv(obj, (1.46, 1.42))
        groups.setdefault(finish, []).append(obj)
        return obj

    oak = "Village oak"
    gold = "Village golden oak"
    stone = "Village cut stone"
    plaster = "Village limewash"
    glass = "Village warm glass"
    brass = "Village brass"
    # Recessed glazing, projecting stone sill and timbers read clearly even from the road.
    for wx in (-1.52, 1.52):
        piece("Painted window set", trim, (wx, -3.64, 2.50), (1.12, .18, 1.33))
        piece("Inset blue glass", glass, (wx, -3.744, 2.50), (.85, .041, 1.05))
        piece("Crossbar", oak, (wx, -3.78, 2.52), (.91, .095, .10))
        piece("Mullion", oak, (wx, -3.78, 2.50), (.09, .095, 1.12))
        piece("Cut sill", stone, (wx, -3.68, 1.86), (1.27, .46, .17))
        for side in (-1, 1):
            ax = wx + side * .72
            piece("Open shutter", trim, (ax, -3.62, 2.50), (.28, .18, 1.13))
            piece("Shutter strap", gold, (ax, -3.73, 2.73), (.32, .064, .07))

    piece("Door trim", oak, (0, -3.64, 1.28), (1.6, .26, 2.64))
    for dx in (-.48, -.24, 0, .24, .48):
        piece("Door plank", trim if trade != "granary" else gold, (dx, -3.81, 1.24), (.223, .12, 2.36))
    for height in (.58, 1.82):
        piece("Door cross brace", oak, (0, -3.88, height), (1.30, .07, .18))
    piece("Forged handle", brass, (.43, -3.945, 1.18), (.12, .16, .14))
    piece("Threshold", stone, (0, -3.87, .05), (1.90, 1.03, .25))
    piece("Eave header", oak, (0, -3.58, 4.28), (6.2, .27, .27))
    for side in (-1, 1):
        piece("Exposed side post", oak, (side * 3.035, -2.94, 2.25), (.19, .27, 4.45))
        piece("Side foundation band", stone, (side * 3.048, 0, .22), (.19, 7.02, .45))

    if trade in ("homestead", "weaver"):
        piece("Upper lime panel", plaster, (0, -3.527, 3.69), (5.75, .13, 1.18))
        for side in (-1, 1):
            piece("Half timber diagonal", oak, (side * 1.76, -3.65, 3.77), (1.93, .18, .21), side * .35)
            piece("Side plaster panel", plaster, (side * 3.046, .1, 3.64), (.11, 6.7, 1.36))
            piece("Side wall tie", oak, (side * 3.12, 0, 3.02), (.19, 6.99, .23))
        piece("Front wall tie", oak, (0, -3.63, 3.055), (5.92, .18, .218))

    if trade == "homestead":
        piece("Settle bench", gold, (-2.11, -3.96, .52), (1.20, .70, .19))
        for dx in (-2.49, -1.73):
            piece("Bench leg", oak, (dx, -3.96, .23), (.16, .48, .50))
        piece("Herb box", trim, (1.92, -3.92, 1.04), (1.17, .43, .43))
    elif trade == "granary":
        piece("Vent surround", gold, (0, -4.045, 5.01), (.85, .26, .66))
        for dx in (-.25, 0, .25):
            piece("Loft grille", oak, (dx, -4.20, 5.03), (.14, .13, .49))
        for rx, rz in ((-2.28, .34), (-1.72, .33), (-2.04, .92)):
            piece("Grain crate", gold, (rx, -3.92, rz), (.52, .71, .53))
            piece("Crate front strap", oak, (rx, -4.29, rz), (.55, .10, .11))
    elif trade == "weaver":
        piece("Dyed awning", trim, (0, -4.15, 3.20), (2.46, 1.50, .13), .015)
        piece("Awning scallop hem", gold, (0, -4.88, 3.12), (2.43, .18, .33))
        for dx in (-.95, -.48, 0, .48, .95):
            piece("Hem scallop", trim, (dx, -4.99, 3.03), (.26, .13, .26))
    else:
        piece("Workshop beam canopy", gold, (0, -4.10, 3.10), (2.50, 1.30, .17))
        for dx in (-1.1, 1.1):
            piece("Sloped canopy brace", oak, (dx, -3.83, 2.87), (.18, .69, .57))
        piece("Hanging workshop board", trim, (2.32, -3.91, 3.13), (.65, .12, .60))
        piece("Board inset", gold, (2.32, -4.00, 3.13), (.47, .065, .11), -.50)

    for finish, objects in groups.items():
        batches.append((f"Meadow facade {name} / {finish}", objects))


facade("farmhouse", -18, -18, 1.8, "Village blue paint", "homestead")
facade("granary", 38, -2, 1.8, "Village green paint", "granary")
facade("weaver", -17, 36, 1.45, "Village blue paint", "weaver")
facade("carpenter", 15, 28, 1.25, "Village green paint", "workshop")

path = OUT / "meadow-facades"
assert bpy.ops.wm.save_as_mainfile(filepath=str(path.with_suffix(".blend")), compress=True) == {"FINISHED"}
for name, parts in batches:
    if len(parts) > 1:
        batch(name, parts)
    else:
        parts[0].name = name
assert bpy.ops.export_scene.gltf(filepath=str(path.with_suffix(".glb")), export_format="GLB") == {"FINISHED"}
