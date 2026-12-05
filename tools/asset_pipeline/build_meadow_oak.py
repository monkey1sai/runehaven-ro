"""Build the forked roadside oak for Meadow Village."""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_continent_ecology import OUTPUT, make_mesh, material


def build_oak():
    rng = Random(3916)
    vertices, polygons, pigments = [], [], []

    def vertex(point, color):
        vertices.append(tuple(point))
        pigments.append(color)

    def branch(path):
        start = len(vertices)
        sides = 5
        for i, (x, y, z, radius) in enumerate(path):
            position = Vector((x, y, z))
            a = Vector(path[max(0, i - 1)][:3])
            b = Vector(path[min(i + 1, len(path) - 1)][:3])
            direction = (b - a).normalized()
            across = direction.cross(Vector((1, 0, 0) if abs(direction.x) < .92 else (0, 1, 0))).normalized()
            normal = direction.cross(across)
            for n in range(sides):
                angle = n * tau / sides
                grain = (1.04, .80, 1.16, .71, .95)[n]
                offset = (across * cos(angle) + normal * sin(angle)) * (radius * rng.uniform(.88, 1.11))
                vertex(position + offset, tuple(c * grain * (1 + i * .09) for c in (.165, .075, .031)))
        for i in range(len(path) - 1):
            row = start + i * sides
            for n in range(sides):
                next_side = (n + 1) % sides
                polygons.append((row + n, row + next_side, row + next_side + sides, row + n + sides))
        polygons.append(tuple(start + (len(path) - 1) * sides + n for n in range(sides)))

    branch(((0, 0, -.13, .43), (-.06, -.04, .30, .32), (-.16, .03, 1.24, .245),
            (-.07, .11, 2.15, .18), (.15, .20, 2.87, .115), (.13, .27, 3.74, .04)))
    branch(((-.15, .05, 1.16, .22), (-.64, -.16, 1.88, .155), (-1.13, -.25, 2.47, .095),
            (-1.69, -.38, 2.98, .047)))
    branch(((-.06, .14, 1.84, .165), (.55, .32, 2.17, .135), (.93, .37, 2.70, .082),
            (1.45, .48, 3.14, .039)))
    branch(((.06, .18, 2.29, .135), (.22, -.35, 2.63, .088), (.66, -.87, 3.07, .046)))
    branch(((-.28, .13, 1.97, .130), (-.34, .70, 2.43, .078), (-.65, 1.1, 3.04, .037)))
    for x, y in ((-.62, -.24), (.56, -.29), (.05, .53)):
        branch(((x, y, -.07, .03), (x * .39, y * .46, .12, .13), (-.05, 0, .41, .15)))

    # Broad irregular crowns overlap; darker undersides read as shade between exposed forks.
    crowns = ((-.2, .12, 3.85, 1.02, .67), (-1.37, -.30, 3.15, .87, .51),
              (-.64, -.73, 3.39, .86, .43), (1.20, .40, 3.34, .94, .53),
              (.61, -.91, 3.24, .75, .46), (-.66, .98, 3.40, .89, .53),
              (.25, 1, 3.59, .76, .46), (.69, .02, 3.72, .77, .55))
    for i, (x, y, z, width, height) in enumerate(crowns):
        start = len(vertices)
        count = 9
        phase = i * 1.13
        for layer, (level, spread) in enumerate(((-.62, .54), (-.08, 1), (.68, .41))):
            for n in range(count):
                angle = phase + n * tau / count + layer * .16
                radius = spread * width * rng.uniform(.72, 1.29)
                shade = (.51, .87, 1.21)[layer] * rng.uniform(.79, 1.14)
                vertex((x + cos(angle) * radius, y + sin(angle) * radius * .88,
                        z + (level + rng.uniform(-.14, .14)) * height),
                       (.104 * shade, .24 * shade, .049 * shade))
        for layer in range(2):
            row = start + layer * count
            for n in range(count):
                nxt = (n + 1) % count
                polygons.extend(((row + n, row + nxt, row + n + count),
                                 (row + nxt, row + nxt + count, row + n + count)))
        polygons.extend((tuple(start + n for n in reversed(range(count))),
                         tuple(start + 2 * count + n for n in range(count))))
        for n in range(4):
            angle = phase + n * tau / 4 + rng.uniform(-.2, .2)
            dx, dy = cos(angle), sin(angle)
            px, py = x + dx * width * .73, y + dy * width * .61
            pz = z + rng.uniform(-.19, .27) * height
            length = width * rng.uniform(.26, .43)
            color = ((.096, .222, .044), (.135, .300, .054), (.179, .363, .076))[rng.randrange(3)]
            tip = len(vertices)
            for along, across, up in ((0, 0, 0), (.33, -.31, .14), (.71, -.24, .04),
                                      (1, 0, -.16), (.69, .23, -.02), (.34, .28, .11), (.44, 0, .23)):
                vertex((px + length * (dx * along - dy * across), py + length * (dy * along + dx * across),
                        pz + length * up), tuple(c * (.84 + .36 * along + up) for c in color))
            polygons.extend((tip + j, tip + (j + 1) % 6, tip + 6) for j in range(6))
    return make_mesh("Meadow_Hero_Oak", vertices, polygons, material("Painted oak and foliage", (1, 1, 1), True), pigments)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    build_oak()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "meadow-hero-oak.blend"))
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "meadow-hero-oak.glb"), export_format="GLB",
                              export_vertex_color="ACTIVE", export_cameras=False, export_lights=False)
