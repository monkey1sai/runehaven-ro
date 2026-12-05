"""Build grounded landmarks for the long continental routes in Blender."""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_continent_ecology import make_mesh, material

OUTPUT = Path(__file__).resolve().parents[2] / "assets_raw/world/harbor/pilot/continent-ecology"


class Artwork:
    def __init__(self, seed):
        self.points, self.faces, self.colors = [], [], []
        self.random = Random(seed)

    def section(self, points, color):
        start = len(self.points)
        self.points.extend(points)
        for i, _ in enumerate(points):
            variation = self.random.uniform(.8, 1.16) * (.83 if i % 3 == 1 else 1)
            self.colors.append(tuple(component * variation for component in color))
        return start

    def loft(self, rings, pigment, cap=None):
        starts = [self.section(points, tint) for points, tint in zip(rings, pigment, strict=True)]
        sides = len(rings[0])
        for a, b in zip(starts, starts[1:]):
            for i in range(sides):
                j = (i + 1) % sides
                self.faces.append((a + i, a + j, b + j, b + i))
        self.faces.append(tuple(starts[0] + i for i in reversed(range(sides))))
        if cap:
            self.colors[starts[-1]:starts[-1] + sides] = [cap] * sides
        self.faces.append(tuple(starts[-1] + i for i in range(sides)))

    def beam(self, a, b, width_a, width_b, tint, sides=6, cap=None):
        a, b = Vector(a), Vector(b)
        u = (b - a).normalized()
        v = u.cross(Vector((0, 0, 1) if abs(u.z) < .95 else (1, 0, 0)))
        v.normalize()
        n = u.cross(v)
        rot = self.random.random() * tau
        angles = [rot + tau * index / sides for index in range(sides)]
        rings = [[point + (v * cos(theta) + n * sin(theta)) * radius for theta in angles]
                 for point, radius in ((a, width_a), (b, width_b))]
        self.loft(rings, (tint, tint), cap)

    def slab(self, x, y, length, breadth, height, tint, seed, frost=False):
        rng = Random(seed)
        angles = [tau * index / 6 + rng.uniform(-.21, .2) for index in range(6)]
        slant = rng.uniform(-.65, .65) * length
        rings = [[(x + spread * length * cos(a) + lift * slant, y + spread * breadth * sin(a),
                   lift * height + rng.uniform(-.13, .13) * height) for a in angles]
                 for lift, spread in ((-.17, .94), (.24, 1), (.67, .77), (1, .58))]
        pigments = [tuple(component * wash for component in tint) for wash in (.78, .98, .85, 1.16)]
        if frost:
            pigments[-1] = (.58, .65, .68)
        self.loft(rings, pigments)

    def save(self, name, shared):
        make_mesh(name, self.points, self.faces, shared, self.colors)


def windfall(shared):
    art = Artwork(74)
    bark, tear = (.19, .097, .04), (.53, .35, .13)
    art.beam((-3.9, -.5, .24), (1.95, .13, .86), .37, .71, bark, 10, tear)
    art.beam((1.94, .12, .82), (2.54, .04, 1.07), .71, .48, tear, 10)
    for a, b, c in [
        ((2.28,.18,.88), (2.68,.19,1.94), (2.2,.45,2.91)),
        ((2.18,.69,.92), (2.43,1.55,1.77), (2.98,1.97,2.31)),
        ((2.52,-.12,1.17), (2.7,-.78,2.05), (2.63,-1.26,2.68)),
        ((2.2,-.45,.99), (2.8,-1.46,1.49), (3.3,-1.48,1.85)),
        ((2.33,.68,.63), (2.71,1.41,.20), (3.44,1.87,.03)),
        ((2.44,-.17,.57), (2.92,-.82,.22), (3.46,-1.32,.03)),
    ]:
        art.beam(a, b, .25, .19, bark, cap=tear)
        art.beam(b, c, .19, .035, bark, cap=tear)
    for a, b in [((-3,-.4,.5), (-3.96,-1.9,.64)), ((-1.3,-.2,.54), (-.63,-1.72,1.18)),
                 ((-.17,.02,.84), (-.63,1.67,1.16)), ((-2,-.3,.55), (-2.86,.54,1.45))]:
        art.beam(a, b, .12, .03, bark, cap=tear)
    art.slab(2.4,.16,.8,1.19,.46, (.17,.14,.076), 603)
    rng = Random(721)
    for i in range(20):
        x, y = rng.uniform(-3.3,3.3), rng.uniform(-.57,1.5)
        flip = .54 if i % 4 == 0 else .28
        green = (.20,.31,.079) if i % 3 == 0 else (.11,.20,.047)
        art.beam((x,y,.03), (x+.4,y+.09,flip+rng.random()*.54), .047, .006, green, 4)
    art.save("Valley_Windfall", shared)


def workings(shared):
    art = Artwork(680)
    wood, end = (.24,.14,.077), (.43,.27,.135)
    for x, z in [(-2.25,3.15),(.1,3.4),(2.05,2.82)]:
        art.beam((x-.55, .28, -.58), (x, .12, z), .23, .2, wood, 4, end)
        art.beam((x+.6, 2.1, -.48), (x, .68, z-.14), .19, .155, wood, 4, end)
        for level in (1.15, 2.53):
            art.beam((x-.15,.12,level), (x+.54,1.46,level-.51), .13,.12, wood, 4,end)
    art.beam((-2.8,.14,3.07), (2.4,.19,2.91), .22,.21, wood, 4,end)
    art.beam((-2.65,.18,1.08), (.22,.13,2.67), .15,.14, wood, 4,end)
    art.beam((-.11,.17,1.38), (2.28,.23,2.22), .15,.17, wood, 4,end)
    art.beam((-.98,-2.3,.02), (1.67,.21,.11), .075,.074, (.22,.24,.24), 4)
    art.beam((-.3,-2.61,.02), (2.45,.04,.11), .075,.074, (.22,.24,.24), 4)
    for i, (x,y,h) in enumerate(((2.5,.7,1.36),(3.25,.41,.85),(-2.1,.54,.56),(-2.9,-.42,.4),(3.35,-.6,.45))):
        art.slab(x,y,.62,.48,h,(.24,.27,.23),i*50+22)
    art.save("Mine_Spoil_Trestle", shared)


def outcrop(shared):
    art = Artwork(719)
    slate = (.24,.28,.34)
    for i, (x,y,w,d,h) in enumerate(((-2.4,.6,1.25,.65,2.68),(-.79,.44,1.24,.87,4.1),
                                     (.4,.57,.96,.7,5.2),(1.7,.13,.93,.66,3.6),
                                     (2.61,-.02,.89,.65,2.12),(-1.6,-.39,.71,.57,1.07),
                                     (1.15,-.54,.72,.62,.81))):
        art.slab(x,y,w,d,h,slate,622+i*93, i in (0,1,2,3,5))
    art.save("Ridge_Windcut", shared)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    shared = material("Weathered path landmark pigments", (1,1,1))
    for build in (windfall, workings, outcrop):
        build(shared)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "corridor-dressing.blend"))
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "corridor-dressing.glb"),
                              export_format="GLB", export_vertex_color="ACTIVE")
