"""Match the Blender foreshore to the playable harbor's existing tidal contour."""

import json
from math import cos, hypot, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_continent_field_art import Layers, OUTPUT, WORLD, closer_roads, colors_material, face
from continent_environment import Surface, clamp, mix


def edge(surface, tide, fixed, low, high, east_west, dry_sign):
    def point(value):
        return (value, fixed) if east_west else (fixed, value)

    wet = lambda value: surface.sample(*point(value)) < tide
    dry, flooded = (high, low) if dry_sign > 0 else (low, high)
    if not wet(flooded):
        return None
    if not wet(dry):
        for _ in range(13):
            middle = (dry + flooded) / 2
            if wet(middle):
                flooded = middle
            else:
                dry = middle
    return point(dry)


def weathered_rock(layer, x, y, z, radius, rng):
    count = rng.randint(6, 9)
    angle = rng.uniform(0, tau)
    aspect = rng.uniform(.42, .86)
    height = radius * rng.uniform(.32, .65)
    shape = [rng.uniform(.70, 1.26) for _ in range(count)]
    vertices, colors = [], []
    for ring, (size, level, shade) in enumerate(((.81, -.18, .57), (1, .15, .80), (.61, .73, 1.15))):
        for i, outline in enumerate(shape):
            theta = tau * i / count
            u, v = cos(theta) * radius * size * outline, sin(theta) * radius * size * outline * aspect
            silt = shade * (1 + .23 * sin(theta * 2.7 + angle) + rng.uniform(-.08, .10))
            pigment = mix((.27, .24, .18), (.39, .40, .29), rng.random())
            vertices.append((x + u * cos(angle) - v * sin(angle) + ring * radius * .07,
                             y + u * sin(angle) + v * cos(angle), z + height * (level + rng.uniform(-.15, .11))))
            colors.append((*tuple(a * silt for a in pigment), 1))
    polygons = [triangle for ring in range(2) for i in range(count) for triangle in
                face(ring * count + i, ring * count + (i + 1) % count,
                     (ring + 1) * count + (i + 1) % count, (ring + 1) * count + i)]
    polygons.append(tuple(range(2 * count, 3 * count)))
    layer.add(vertices, polygons, colors)


def reed(layer, x, y, z, height, angle, rng):
    width = height * rng.uniform(.035, .073)
    bx, by = cos(angle) * width, sin(angle) * width
    lx, ly = -by * rng.uniform(4, 11), bx * rng.uniform(4, 11)
    points = ((x - bx, y - by, z), (x + bx, y + by, z),
              (x + bx * .70 + lx * .36, y + by * .70 + ly * .36, z + height * .64),
              (x - bx * .70 + lx * .36, y - by * .70 + ly * .36, z + height * .64),
              (x + lx, y + ly, z + height))
    green = mix((.17, .27, .08), (.37, .39, .15), rng.random())
    shades = (.51, .67, 1.10, .83, 1.25)
    layer.add(points, ((0, 1, 2, 3), (3, 2, 4)), [(*tuple(v * shade for v in green), 1) for shade in shades])


def banks(layout, surface, tide, soil, cobbles, plants):
    radius = closer_roads(layout)
    rng = Random(173911)
    # Each scan follows the true wet-to-dry contour. End fades and irregular
    # width avoid hard seams where these five embankments meet.
    runs = (
        (True, 11, 29, -18, -5, -1, .87),
        (True, 32, 78, -18, 1, -1, .93),
        (True, 11, 29.5, 10, 20, 1, 1.12),
        (False, 7.7, 19.9, 25, 31, 1, 1.30),
        (False, -.9, 8.6, 74, 80, 1, .73),
    )
    for east_west, start, end, low, high, direction, skirt in runs:
        count = round((end - start) * 3)
        nx, ny = (direction, 0) if east_west else (0, direction)
        previous = False
        for step in range(count + 1):
            sample = start + (end - start) * step / count
            match = edge(surface, tide, sample, low, high, east_west, direction)
            if match is None or radius(*match) < .74:
                previous = False
                continue
            x, y = match
            fade = clamp(min(step, count - step) / 6)
            bulge = .46 * sin(sample * 1.34 + start) + .32 * sin(sample * .53)
            width = skirt * (1 + .45 * sin(sample * .77 + end))
            band = ((-width * .91 + bulge * .65, 0, (.153, .178, .106)),
                    (-width * .49 + bulge * .57, .43, (.238, .232, .144)),
                    (.07 + bulge * .36, .92, (.287, .253, .139)),
                    (width * .69, .72, (.324, .298, .163)),
                    (width * 1.76, 0, (.283, .380, .129)))
            vertices, colors = [], []
            for offset, alpha, color in band:
                u, v = x + nx * offset, y + ny * offset
                h = surface.sample(u, v)
                h = max(tide + .019, h + .038)
                alpha *= fade * clamp((radius(u, v) - .44) / .62)
                drift = 1 + .16 * sin(u * 1.41 + v * .53)
                vertices.append((u, v, h))
                colors.append((*tuple(value * drift for value in color), alpha))
            strip = tuple(t for i in range(4) for t in face(i - 5, i, i + 1, i + 1 - 5)) if previous else ()
            soil.add(vertices, strip, colors)
            previous = True
            if fade < .55 or step % 3 != 0 or rng.random() > .60 + .22 * sin(sample * .77):
                continue
            if rng.random() < .54:
                for _ in range(rng.choice((1, 2, 4))):
                    cross, along = rng.uniform(-.44, .84), rng.uniform(-.85, .85)
                    u, v = x + nx * cross - ny * along, y + ny * cross + nx * along
                    h = surface.sample(u, v)
                    if radius(u, v) > 1.1 and h > tide - .28:
                        weathered_rock(cobbles, u, v, h + .025, rng.uniform(.14, .57) * skirt, rng)
            else:
                for _ in range(rng.randint(12, 33)):
                    cross, along = rng.uniform(.06, .99), rng.uniform(-.83, .83)
                    u, v = x + nx * cross - ny * along, y + ny * cross + nx * along
                    h = surface.sample(u, v)
                    if radius(u, v) > 1.0 and h > tide - .11:
                        reed(plants, u, v, max(h, tide - .035), rng.uniform(.31, 1.04), rng.uniform(0, tau), rng)


def main():
    data = json.loads((WORLD / "continent-surface.json").read_text(encoding="utf-8"))
    layout = json.loads((WORLD / "world-blockout.json").read_text(encoding="utf-8"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.preferences.filepaths.save_version = 0
    soil = Layers(colors_material("Flood stain and packed silt", opacity=True))
    cobbles = Layers(colors_material("Weathered stones with wet lower faces"))
    reed_material = colors_material("Brackish grass, green stalks and dry tips")
    plants = Layers(reed_material)
    banks(layout, Surface(data), data["harborTide"]["level"], soil, cobbles, plants)
    assert all(layer.faces for layer in (soil, cobbles, plants))
    reed_material.use_backface_culling = False
    soil.mesh("TidalBank_SiltAndGravel", textured=True)
    cobbles.mesh("TidalBank_WeatheredShale")
    plants.mesh("TidalBank_ReedColonies")
    folder = OUTPUT.parent / "tidal-banks"
    folder.mkdir(parents=True, exist_ok=True)
    assert bpy.ops.wm.save_as_mainfile(filepath=str(folder / "continent-tidal-banks.blend"), compress=True) == {"FINISHED"}
    assert bpy.ops.export_scene.gltf(filepath=str(folder / "continent-tidal-banks.glb"), export_format="GLB",
                                    export_yup=True, export_vertex_color="MATERIAL", export_cameras=False,
                                    export_lights=False) == {"FINISHED"}


if __name__ == "__main__":
    main()
