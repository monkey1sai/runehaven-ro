"""Dress the existing Frostspine supply trail without writing the continent model."""

import json
from math import cos, hypot, pi, sin
from pathlib import Path
from random import Random
import sys

import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from build_harbor import batch, box, limb, material, mesh
from continent_environment import Surface


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.scene.unit_settings.system = "METRIC"
rng = Random(88124)
data = ROOT / "src/data/world"
ground = Surface(json.loads((data / "continent-surface.json").read_text(encoding="utf-8")))
sites = {site["id"]: site for site in json.loads((data / "continent-discoveries.json").read_text(encoding="utf-8"))}
beacon = sites["ridge-beacon"]
shelter = sites["wind-shelter"]
stone = material("Windgap dark stone", (.20, .24, .25))
coping = material("Windgap snow coping", (.60, .70, .76))
oak = material("Windgap weathered oak", (.25, .15, .09))
sap = material("Windgap split sapwood", (.59, .39, .19))
canvas = material("Windgap vermilion canvas", (.59, .115, .034), .91)
ash = material("Windgap soot and ash", (.085, .089, .081))


def height(x, y):
    z = ground.sample(x, y)
    assert z is not None and z > ground.water, (x, y)
    return z


wall, ledges, rack, logs, stakes, pennants, cinders = [], [], [], [], [], [], []
x, y = beacon["x"], beacon["z"] + 4.6
for column in range(11):
    angle = pi * (column + 2) / 14
    px, py = x + cos(angle) * 6.3, y + sin(angle) * 5.0
    z = height(px, py)
    course = rng.uniform(.29, .40)
    for row in range(4):
        block = box("Laid windbreak schist", stone,
                    (px + .14 * (row % 2), py - .28 + .065 * row, z + course * (row + .37)),
                    (rng.uniform(.92, 1.27), rng.uniform(.56, .76), course), .06)
        block.rotation_euler.z = -angle * .56 + .85 + rng.uniform(-.17, .17)
        wall.append(block)
    if column % 3 != 1:
        top = box("Cornice of drifted snow", coping, (px, py, z + course * 4.04),
                  (1.04, .70, rng.uniform(.09, .16)), .04)
        top.rotation_euler.z = wall[-1].rotation_euler.z
        ledges.append(top)

# Stack cut wood beside the braziers, and at the entrance where the route narrative finds it.
for px, py in ((shelter["x"] - 1.35, shelter["z"] + 3.8), (x + 4.65, y - .8)):
    z = height(px, py)
    for edge in (-1, 1):
        rack.append(box("Raised dry-wood skid", oak, (px + edge * .51, py, z + .14), (.15, 1.28, .26)))
    for row, count in enumerate((5, 4, 3)):
        for i in range(count):
            offset = (i - (count - 1) * .5) * .21
            log_y = py + offset
            log_z = z + .30 + row * .17
            front = px + rng.uniform(.44, .69)
            radius = rng.uniform(.095, .126)
            rack.append(limb("Split kindling bark", oak, (px - .68, log_y + .25, log_z), (front, log_y - .25, log_z), radius, radius, 5))
            logs.append(limb("Split kindling end grain", sap, (front, log_y - .25, log_z),
                             (front + .006, log_y - .252, log_z), radius * .86, radius * .86, 5))

# The old burn and fallen charcoal are on the downslope apron, away from the approach centerline.
for i in range(17):
    angle = rng.uniform(0, 2 * pi)
    radius = rng.uniform(0, 1.10)
    dx, dy = cos(angle) * radius, sin(angle) * radius
    px, py = x - 2.45 + dx, y + .40 + dy
    z = height(px, py)
    cinders.append(box("Scattered clinker and cold ashes", ash, (px, py, z + .038),
                       (rng.uniform(.11, .33), rng.uniform(.11, .28), rng.uniform(.038, .075)), .010))

route = beacon["trail"]
flag_sites = [(x + 3.8, y - 2.2)]
for i, ((ax, ay), (bx, by)) in enumerate(zip(route, route[1:])):
    span = hypot(bx - ax, by - ay)
    fraction = .74 if i % 2 else .8
    flag_sites.append((ax + (bx - ax) * fraction - (by - ay) * 3.3 / span,
                       ay + (by - ay) * fraction + (bx - ax) * 3.3 / span))
for px, py in flag_sites:
    z = height(px, py)
    stakes.append(limb("Wind flag post", oak, (px, py, z - .18), (px, py, z + 2.48), .092, .056, 6))
    points = []
    for i in range(6):
        t = i / 5
        for sign in (-1, 1):
            points.append((px + t * 1.18, py + t * .68 + .10 * sin(t * 8),
                           z + 2.22 + .27 * (1 - .73 * t) * sign - .15 * t + .11 * sin(t * 7)))
    faces = [(i, i+2, i+3, i+1) for i in range(0, 10, 2)]
    pennants.append(mesh("Tethered wind pennant", points, faces, [canvas]))

for name, objects in (("Windgap stacked wall", wall), ("Windgap drifted coping", ledges),
                      ("Windgap timber rack and stakes", rack + stakes), ("Windgap split end grain", logs),
                      ("Windgap direction flags", pennants), ("Windgap swept cold cinders", cinders)):
    batch(name, objects)

destination = ROOT / "assets_raw/world/harbor/pilot/frostspine-beacon-props"
assert bpy.ops.wm.save_as_mainfile(filepath=str(destination.with_suffix(".blend")), compress=True) == {"FINISHED"}
assert bpy.ops.export_scene.gltf(filepath=str(destination.with_suffix(".glb")), export_format="GLB",
                                export_texcoords=False) == {"FINISHED"}
