"""Generate the shared six-region terrain grid for Blender and Babylon.js."""

import argparse
import json
from math import cos, floor, hypot, sin, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "src/data/world/continent-surface.json"
LAYOUT = json.loads((ROOT / "src/data/world/world-blockout.json").read_text(encoding="utf-8"))
EDGES = [edge for section in LAYOUT["sections"].values() for edge in zip(section, section[1:])]
ORIGIN = (-1450, -230)
EAST, NORTH = 1460, 2000
STEP = 10
WATER_LEVEL = -2
HARBOR_TIDE = {"bounds": (-18, -4, 20, 80), "level": -0.41}

# Adjacent regions share their inland boundary stations. The coast lies
# inside the polygons, where the continuous terrain descends below the tide.
HARBOR_WEST, HARBOR_NORTH, HARBOR_EAST = (-310, -145), (-150, 168), (165, 91)
SOUTH_HARBOR = (95, -150)
WEST_FOREST, SOUTH_FOREST, EAST_FOREST = (-1170, 470), (45, 645), (150, 1235)
MINE_SOUTH, MINE_SHORE, MINE_NORTH = (290, 460), (1200, 490), (1230, 1210)
WEST_RIDGE = (-1050, 1215)
POLYGONS = [
    [HARBOR_WEST, HARBOR_NORTH, HARBOR_EAST, SOUTH_HARBOR],
    [HARBOR_WEST, (-640, -155), (-1000, -85), (-1305, 120), (-1380, 315),
     WEST_FOREST, SOUTH_FOREST, MINE_SOUTH, HARBOR_EAST, HARBOR_NORTH],
    [WEST_FOREST, (-1355, 740), (-1280, 1010), WEST_RIDGE, EAST_FOREST, SOUTH_FOREST],
    [EAST_FOREST, MINE_NORTH, (1410, 855), MINE_SHORE, MINE_SOUTH, SOUTH_FOREST],
    [WEST_RIDGE, (-1210, 1510), (-1010, 1770), (-710, 1900), (-345, 1960),
     (205, 1970), (745, 1855), (1100, 1730), (1305, 1460), MINE_NORTH, EAST_FOREST],
    [HARBOR_EAST, MINE_SOUTH, MINE_SHORE, (1380, 308), (1260, 85),
     (1010, -48), (705, -156), (320, -192), SOUTH_HARBOR],
]


def clamp(value):
    return min(1, max(0, value))


def smooth(value):
    value = clamp(value)
    return value * value * (3 - 2 * value)


def inside(x, z, polygon):
    interior = False
    for (a, b), (c, d) in zip(polygon, polygon[1:] + polygon[:1]):
        if (b > z) != (d > z) and x < a + (c - a) * (z - b) / (d - b):
            interior = not interior
    return interior


def project(x, z, edge):
    (ax, az, aw, ah), (bx, bz, bw, bh) = edge
    dx, dz = bx - ax, bz - az
    along = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))
    return (x - ax - along * dx) ** 2 + (z - az - along * dz) ** 2, aw + along * (bw - aw), ah + along * (bh - ah)


def relief(x, z):
    distance, width, road_height = min(project(x, z, edge) for edge in EDGES)
    coast = -25 + 43 * sin(x / 195) + 29 * sin(x / 76)
    foothills = smooth((z - 770) / 1050) * (60 + 29 * cos(x / 155 + z / 247))
    rolls = 7 * sin(x / 103 + z / 114) + 3.2 * cos(x / 37 - z / 54)
    base = 7 + foothills + rolls + max(0, z - 140) * 0.015
    for cx, cz, rx, rz, height in [
        (-765, 450, 395, 438, 31), (-875, 990, 488, 578, 37),
        (832, 758, 580, 430, 76), (865, 165, 535, 480, 108),
        (-590, 1518, 533, 612, 121), (140, 1540, 510, 515, 129),
        (610, 1748, 500, 485, 123), (1023, 1459, 293, 405, 86),
    ]:
        base += height * smooth(1 - hypot((x - cx) / rx, (z - cz) / rz))
    tide = smooth((z - coast + 45) / 92)
    base = base * tide - 14 * (1 - tide)
    river_center = -360 + 54 * sin(z / 130) + 40 * sin(z / 275)
    river_width = 18 + 36 * smooth(1 - abs(z - 985) / 250)
    river = smooth((river_width + 42 - abs(x - river_center)) / 42) * (1 - smooth((z - 1080) / 200))
    base = base * (1 - river) - 8 * river
    inlet = smooth((30 - abs(x - (49 - z * 0.13))) / 20) * (1 - smooth((z - 77) / 58))
    base -= 16 * inlet
    # Shelter the ridge beacon and the ruined court on benches below their approach slopes.
    for cx, cz, bench in [(-12, 1321, 170), (588, 219, 109)]:
        blend = 1 - smooth((hypot(x - cx, z - cz) - 15) / 60)
        base = base * (1 - blend) + bench * blend
    # Keep the original road surface clear, including along the curved bridge approaches.
    verge = clamp((sqrt(distance) - width - 14) / 44)
    ground = (road_height - 0.23) * (1 - verge) + base * verge
    # The gate's bridge and mill race sit above a continuous excavated tidal channel.
    if (z in (10, 20) and x in (-10, 0, 10)) or (z in (40, 50, 60, 70) and x == 0):
        ground = -2.6
    return round(ground, 2)


def road_intersections(start, end):
    """Break each road centerline where the rendered terrain plane changes."""
    ax, az, _, ah = start
    bx, bz, _, bh = end
    fractions = {0, 1}
    for a, b, origin in [(ax, bx, ORIGIN[0]), (az, bz, ORIGIN[1]), (ax - az, bx - bz, ORIGIN[0] - ORIGIN[1])]:
        if a == b:
            continue
        for index in range(floor((min(a, b) - origin) / STEP) + 1, floor((max(a, b) - origin) / STEP) + 1):
            fractions.add((origin + index * STEP - a) / (b - a))
    for along in sorted(fractions):
        yield ax + (bx - ax) * along, az + (bz - az) * along, ah + (bh - ah) * along


def clear_road_surface(heights, stride):
    for start, end in EDGES:
        for x, z, road_height in road_intersections(start, end):
            u, v = (x - ORIGIN[0]) / STEP, (z - ORIGIN[1]) / STEP
            col, row = floor(u), floor(v)
            u, v = u - col, v - row
            sw = row * stride + col
            if u >= v:
                triangle = [(sw, 1 - u), (sw + 1, u - v), (sw + stride + 1, v)]
            else:
                triangle = [(sw, 1 - v), (sw + stride, v - u), (sw + stride + 1, u)]
            above_clearance = sum(heights[index] * weight for index, weight in triangle) - road_height + 0.08
            if above_clearance > 0.0001:
                cut = (floor(above_clearance * 100) + 1) / 100
                for index, weight in triangle:
                    if weight > 1e-8:
                        heights[index] = round(heights[index] - cut, 2)


def generate():
    columns, rows = (EAST - ORIGIN[0]) // STEP, (NORTH - ORIGIN[1]) // STEP
    heights = [relief(ORIGIN[0] + col * STEP, ORIGIN[1] + row * STEP)
               for row in range(rows + 1) for col in range(columns + 1)]
    clear_road_surface(heights, columns + 1)
    cells = []
    for row in range(rows):
        z = ORIGIN[1] + STEP * (row + 0.5)
        chars = []
        for col in range(columns):
            x = ORIGIN[0] + STEP * (col + 0.5)
            region = next((str(index) for index, polygon in enumerate(POLYGONS, 1) if inside(x, z, polygon)), "0")
            chars.append(region)
        cells.append("".join(chars))
    return {
        "origin": ORIGIN, "step": STEP, "columns": columns, "rows": rows, "waterLevel": WATER_LEVEL,
        "harborTide": HARBOR_TIDE,
        "regions": [region["id"] for region in LAYOUT["regions"]],
        "regionPolygons": POLYGONS, "heights": heights, "cells": cells, "blockers": [],
    }


def serialize(data):
    # Keep the generated grid compact without a single 500 KB diff line.
    lines = ["{"]
    for key, value in data.items():
        if key == "heights":
            width = data["columns"] + 1
            height_rows = [json.dumps(value[start:start + width], separators=(",", ":"))[1:-1]
                           for start in range(0, len(value), width)]
            value = "[\n    " + ",\n    ".join(height_rows) + "\n  ]"
        elif key == "cells":
            value = "[\n    " + ",\n    ".join(json.dumps(row) for row in value) + "\n  ]"
        else:
            value = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        lines.append(f'  "{key}": {value},')
    lines[-1] = lines[-1].rstrip(",")
    lines.append("}")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify the tracked output without rewriting it")
    args = parser.parse_args()
    expected = serialize(generate())
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != expected:
            raise SystemExit(f"{OUTPUT} is stale")
    else:
        OUTPUT.write_text(expected, encoding="utf-8", newline="\n")
