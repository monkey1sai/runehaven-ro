"""Create only the ferry art-study overlay, leaving all shipped harbor sources intact."""

from math import cos, exp, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, batch, limb, material, mesh, oval, projected_uv, shape
from build_harbor_route_land import ash_lobes, bank_height, bank_span, edge, grid_faces, tinted, tree
from build_harbor_sky import mix, noise, smooth

OUTPUT = SOURCE / "pilot" / "shore-rescue"
rng = Random(7103)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.name = "Ferry shore look development"
bpy.context.scene.unit_settings.system = "METRIC"
with bpy.data.libraries.load(str(SOURCE / "route-land.blend")) as (library, destination):
    destination.materials = ["Coastal ash bark", "Ash crown shadow", "Ash crown sage",
                             "Ash crown sunlit", "Grass blade and reed", "Causeway limestone support",
                             "Worn mill track gravel"]
    destination.objects = ["Shore_DistantHills"]
bark, shade, sage, sunny, grass, stone, gravel = destination.materials
for mat in destination.materials:
    assert mat and mat.node_tree
hill, = destination.objects
hill_surface = BVHTree.FromPolygons([vertex.co for vertex in hill.data.vertices],
                                   [polygon.vertices for polygon in hill.data.polygons])
bpy.data.objects.remove(hill)


def shore(y, right=False):
    return edge(y, 1) if right else bank_span(y, -1)[1]


def ground(x, y, right=False):
    side = 1 if right else -1
    outer, inner = bank_span(y, side)
    t = min(1, max(0, (x - inner) / (outer - inner)))
    return bank_height(y, side, t)


def landing_edge(y):
    # The dry road stays at its authored width. The bevel continues it down to the water.
    taper = max(0, 1 - ((y - 62.5) / 7.5) ** 2)
    return edge(y, -1) - taper * (.38 + .23 * sin(.82 * y) + .12 * cos(2.1 * y))


def west_edge(y):
    # Blend three shallow gravel bars into the opposite bank. Leave the mooring inset open.
    bars = sum(width * max(0, 1 - ((y - center) / half_length) ** 2) ** 2
               for center, half_length, width in ((57.25, 2.8, .85), (61.8, 2.6, 1.12), (68.1, 1.8, .89)))
    return shore(y) + bars


def packed_paint(name, pixels):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=True)
    image.pixels.foreach_set(np.clip(pixels, 0, 1).astype(np.float32).ravel())
    image.pack()
    return image


def paint_material(name, image, *, color_alpha=False, foliage=False):
    mat = material(name, (1, 1, 1), .94)
    mat.surface_render_method = 'DITHERED' if foliage else 'BLENDED'
    mat.use_backface_culling = not foliage
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    opacity = texture.outputs['Alpha']
    if color_alpha:
        vertex = nodes.new('ShaderNodeVertexColor')
        vertex.layer_name = 'Paint opacity'
        tint = nodes.new('ShaderNodeMix')
        tint.data_type = 'RGBA'
        tint.blend_type = 'MULTIPLY'
        tint.inputs[0].default_value = 1
        links.new(texture.outputs['Color'], tint.inputs[6])
        links.new(vertex.outputs['Color'], tint.inputs[7])
        links.new(tint.outputs[2], shader.inputs['Base Color'])
        opacity = vertex.outputs['Alpha']
    elif foliage:
        cutout = nodes.new('ShaderNodeMath')
        cutout.operation = 'GREATER_THAN'
        cutout.inputs[1].default_value = .36
        links.new(opacity, cutout.inputs[0])
        opacity = cutout.outputs[0]
    links.new(opacity, shader.inputs['Alpha'])
    return mat


def paint_opacity(obj, values):
    colors = obj.data.color_attributes.new(name='Paint opacity', type='FLOAT_COLOR', domain='POINT')
    colors.data.foreach_set('color', [component for alpha in values for component in (1, 1, 1, alpha)])
    obj.data.color_attributes.active_color = colors


def paint_noise(size, seed, detail):
    frequency = np.fft.fftfreq(size) * size
    radius = frequency[:, None] ** 2 + frequency[None, :] ** 2
    spectral = np.fft.fft2(np.random.default_rng(seed).normal(size=(size, size)))
    field = np.fft.ifft2(spectral * np.exp(-radius / (2 * detail**2))).real
    return np.tanh(field / field.std())


def warm_track():
    grain = np.random.default_rng(414)
    mottled = .028 * paint_noise(256, 233, 4) + .020 * paint_noise(256, 460, 18)
    gravel_chip = np.maximum(0, paint_noise(256, 478, 27) - .75) * .39
    stipple = mottled + gravel_chip + grain.normal(0, .032, mottled.shape)
    pixels = np.stack((.67 + stipple, .42 + stipple*.92, .22 + stipple*.80, np.ones(mottled.shape)), axis=-1)
    warm = paint_material("Burnished ochre trail", packed_paint("Painted ochre and limestone flecks", pixels),
                          color_alpha=True)
    verts, opacity = [], []
    rows, cols = 18, 7
    for row in range(rows):
        py = 52.5 + row * (68.02 - 52.5) / (rows - 1)
        for col in range(cols):
            u = col / (cols - 1)
            px = edge(py, -1) * (1 - u) + edge(py, 1) * u
            verts.append((px, py, .008))
            rim = (.58 if col in (0, cols - 1) else .91) + .07 * sin(px * 1.7 + py)
            opacity.append(rim * min(1, row / 2.5, (rows + .2 - row) / 1.45))
    overlay = mesh("Lookdev_Warm_Ferry_Track", verts, grid_faces(rows, cols), [warm])
    projected_uv(overlay, (2.6, 3.1))
    paint_opacity(overlay, opacity)


def bank_surface(name, rows):
    verts, faces, colors = [], [], []
    for row in rows:
        if verts:
            start = len(verts) - 4
            faces.extend((i, i + 1, i + 5, i + 4) for i in range(start, start + 3))
        for x, y, height, tone in row:
            verts.append((x, y, height))
            colors.append(tone)
    bank = mesh(name, verts, faces, [gravel])
    for face in bank.data.polygons:
        face.use_smooth = True
    projected_uv(bank, (2.3, 2.7))
    tinted(bank, "Road pigment", colors)


def landing_bank():
    rows = []
    for row in range(33):
        y = 55 + row * 15 / 32
        outer, inner = landing_edge(y), edge(y, -1)
        rows.append(tuple((x, y, height, tone) for x, height, tone in (
            (outer - .11, -.433, (.62, .58, .37)),
            (outer, -.355, (.90, .72, .42)),
            ((inner + outer) / 2, -.17, (1.35, .99, .61)),
            (inner + .04, -.012, (1.46, 1.10, .72)),
        )))
    bank_surface("Lookdev_Worn_Landing_Bank", rows)

    rows = []
    for step in range(27):
        u = step / 26
        x = 8.54 + 7.34 * u
        y = 68 + 2.15 * sin(pi * u) ** .62 + .35 * sin(3 * pi * u) + .13 * sin(8 * pi * u)
        rows.append((
            (x, 67.96, -.003, (1.04, .96, .77)),
            (x - .48 * (1 - u) ** 2, 67.96 + (y - 67.96) * .48, -.15, (1.12, .95, .69)),
            (x - .83 * (1 - u) ** 2, y, -.353, (.83, .81, .53)),
            (x - .92 * (1 - u) ** 2, y + .23, -.445, (.62, .67, .44)),
        ))
    bank_surface("Lookdev_Rounded_Landing_End", reversed(rows))

    rows = []
    for step in range(47):
        y = 54.5 + .34 * step
        inner, outer = shore(y), west_edge(y)
        if outer == inner:
            outer += .035
        z = ground(inner - .31, y)
        rows.append((
            (inner - .31, y, z - .014, (.88, .79, .58)),
            (inner - .03 + .56 * (outer - inner), y, .36 * z - .128, (.94, .82, .59)),
            (outer, y, -.355, (.77, .76, .50)),
            (outer + .13, y, -.442, (.59, .63, .41)),
        ))
    bank_surface("Lookdev_West_Gravel_Bars", rows)


def ash_stands():
    parts = []
    for x, y, size in ((0.72, 62.8, .86), (17.98, 65.65, .68), (-1.22, 69, .70)):
        right = x > 14
        assert x < 2 or x > edge(y, 1) + 1.5
        parts.extend(tree(rng, x, y, ground(x, y, right) - .02, size, bark, (shade, sage, sunny)))
    for x, y, size in ((1.47, 57.9, .65), (2.07, 62.4, .54), (1.67, 67.9, .37),
                       (16.55, 61.6, .48), (16.12, 64.1, .36), (16.61, 66.65, .51)):
        z = ground(x, y, x > 14)
        for i in range(3):
            parts.append(ash_lobes(rng, (shade, sage, sunny)[i], (x + (i - 1) * size * .51, y + .16 * i,
                                  z + size * (0.41 + .06 * i)), (size * .66, size * .51, size * .55)))
    batch("Lookdev_Riparian_Ash", parts)
    projected_uv(parts[0], (1.4, 2.3))
    reduction = parts[0].modifiers.new("Shore crown WebGL budget", 'DECIMATE')
    reduction.ratio = .39


def foothill_copses():
    parts = []
    for side in (-1, 1):
        for i in range(10):
            y = 67.2 + i * .72
            x = shore(y, side > 0) + side * rng.uniform(3.8, 8.6)
            size = rng.uniform(.75, 1.36)
            pigment = (shade, sage, sunny)[i % 3]
            height = max(ground(x, y, side > 0) + size * .72, -.52 + size * .84)
            parts.append(oval("Broken hillside leaf mass", pigment, (x, y, height),
                              (size * 1.46, size * 1.06, size * .84)))
    batch("Lookdev_Foothill_Copses", parts)
    projected_uv(parts[0], (1.4, 2.3))
    reduction = parts[0].modifiers.new("Foothill silhouette budget", 'DECIMATE')
    reduction.ratio = .09

    # Project trunks onto the existing hills instead of placing crowns below the hill surface.
    parts = []
    # Place the groups on the forward faces visible from the ferry, above the footpath and props.
    for x, y, size in (
        (18.2, 67.4, .57), (20.1, 68.8, .53), (16.4, 70.7, .74), (17.4, 71.3, .72),
        (18.6, 71, .57), (19.7, 72.3, .62), (15.0, 73.6, .48), (16.7, 75.1, .64),
        (14.5, 78.4, .51), (15.5, 79.8, .67), (17.8, 76.4, .48), (14.3, 83.0, .50),
        (15.5, 85.5, .51), (16.4, 87.8, .47), (13.9, 88.7, .42), (18.8, 78.2, .45),
        (-8.0, 76.6, .53), (-4.0, 83.2, .58), (-4.6, 85.4, .66), (-5.4, 87.1, .54),
        (-7.8, 91.4, .56), (-9.0, 92.2, .47),
    ):
        hit, _, _, _ = hill_surface.ray_cast((x, y, 30), (0, 0, -1))
        if hit is None:
            continue
        z = max(hit.z, ground(x, y, x > 14)) - .10
        parts.append(limb("Hillside ash trunk", bark, (x, y, z), (x+.09, y, z+1.48*size), .13*size, .06*size, 5))
        for mat, radius, dx, dy, dz in (
            (shade, 1.04, -.32, -.17, 1.48),
            (sage, .84, .35, .08, 1.81),
            (sunny, .76, -.11, .15, 2.24),
        ):
            crown = shape("Hillside ash crown", bpy.ops.mesh.primitive_uv_sphere_add, mat,
                          (x + dx * size, y + dy * size, z + dz * size),
                          (radius * size, .92 * radius * size, .73 * radius * size), segments=6, ring_count=3)
            crown.rotation_euler.z = rng.uniform(-pi, pi)
            tones = []
            for vertex in crown.data.vertices:
                vertex.co *= rng.uniform(.83, 1.16)
                value = .89 + .25 * vertex.co.z / (radius * size)
                tones.append((value + .05, value, value - .04))
            tinted(crown, "Leaf pigment", tones)
            for polygon in crown.data.polygons:
                polygon.use_smooth = True
            parts.append(crown)
    batch("Lookdev_Mid_Hills_Ash", parts)
    projected_uv(parts[0], (1.4, 2.3))


def wet_meadow():
    reeds, faces, colors = [], [], []
    tassel = material("Golden seed heads", (.51, .26, .065), .88)
    heads, stones = [], []
    for y in (55.8, 57.3, 58.9, 60.1, 61.2, 62.8, 64, 66, 67.8, 69.1):
        for right in (False, True):
            x = shore(y, right) + (.39 if right else -.30)
            if not right and west_edge(y) - shore(y) > .46:
                x += (west_edge(y) - shore(y)) * .54
            z = ground(x, y, right)
            # The right-bank band stays beyond the road's edge; the ferry mouth and ladder stay clear.
            assert not right or x > edge(y, 1)
            for j in range(rng.randint(10, 16)):
                angle = rng.uniform(0, tau)
                ox, oy = x + rng.uniform(-.20, .24), y + rng.uniform(-.40, .39)
                h = rng.uniform(.18, .68)
                sway, wide = rng.uniform(.07, .19), rng.uniform(.022, .041)
                dx, dy = cos(angle), sin(angle)
                faces.append(tuple(range(len(reeds), len(reeds) + 5)))
                reeds.extend(((ox-wide*dx, oy-wide*dy, z-.02), (ox+wide*dx, oy+wide*dy, z-.02),
                              (ox+sway*.3*dy+wide*.9*dx, oy-sway*.3*dx+wide*.9*dy, z+h*.57),
                              (ox+sway*dy, oy-sway*dx, z+h),
                              (ox+sway*.3*dy-wide*.9*dx, oy-sway*.3*dx-wide*.9*dy, z+h*.57)))
                colors.extend(((.42, .56, .31), (.49, .63, .34), (.68, .83, .37), (1.12, 1.09, .54), (.72, .88, .39)))
                if j in (2, 9) and (right or y < 64):
                    heads.append(oval("Seed head", tassel, (ox+sway*dy, oy-sway*dx, z+h-.024), (.026, .023, .065)))
            if y in (57.3, 60.1, 64, 67.8):
                cobble = oval("Wet gravel edge", stone, (x + (.32 if right else -.38), y + .42, z+.041),
                              (rng.uniform(.25, .56), rng.uniform(.31, .66), rng.uniform(.17, .29)))
                cobble.rotation_euler.z = rng.uniform(-pi, pi)
                for vertex in cobble.data.vertices:
                    vertex.co *= rng.uniform(.94, 1.05)
                stones.append(cobble)
    blades = mesh("Lookdev_Sedge_and_Reeds", reeds, faces, [grass])
    grass.use_backface_culling = False
    tinted(blades, "Shore pigment", colors)
    projected_uv(blades, (1.3, 1.7))
    batch("Lookdev_Gold_Seedheads", heads)
    # Seed heads retain an elongated silhouette at the game camera without sphere tessellation.
    reduction = heads[0].modifiers.new("Seed head simplification", 'DECIMATE')
    reduction.ratio = .095
    batch("Lookdev_Half_Buried_Cobbles", stones)
    projected_uv(stones[0], (.78, .78))
    reduction = stones[0].modifiers.new("River stone WebGL budget", 'DECIMATE')
    reduction.ratio = .51


def wildflower_cards():
    y, x = np.mgrid[0:128, 0:128] / 127
    pixels = np.zeros((128, 128, 4))
    paint = Random(158)
    for i in range(14):
        root = paint.uniform(.13, .87)
        height = paint.uniform(.31, .90)
        sway = paint.uniform(-.23, .24)
        bend = root + sway * (y / height) ** 1.3
        palette = ((.25, .39, .12), (.34, .49, .15), (.48, .56, .19), (.53, .60, .20))
        color = palette[i % len(palette)]
        width = .013 + .03 * np.sin(pi * np.clip(y / height, 0, 1))
        stem = (abs(x-bend) < width * (1-y/height)) & (y < height)
        pixels[stem] = (*color, 1)
        if i % 2 != 0:
            continue
        radius = paint.uniform(.029, .047)
        center = root + sway
        petals = (.98, .92, .62) if i % 4 == 0 else (1, .72, .22)
        for petal in range(5):
            angle = petal / 5 * tau
            mark = (x-center-.66*radius*cos(angle))**2 + (y-height-.66*radius*sin(angle))**2 < radius**2
            pixels[mark] = (*petals, 1)
        pixels[(x-center)**2 + (y-height)**2 < (.48*radius)**2] = (.83, .44, .085, 1)
    stems = paint_material("Golden shore wildflowers", packed_paint("Painted meadow flower cards", pixels),
                           foliage=True)
    verts, faces = [], []
    for py in (55.5, 57.0, 58.5, 60.3, 62.6, 63.9, 65.8, 67.4, 69.2):
        for side in (-1, 1):
            for _ in range(4):
                oy = py + paint.uniform(-.61, .61)
                ox = shore(oy, side > 0) + side * paint.uniform(.39, 1.65)
                z = ground(ox, oy, side > 0) - .045
                if z < -.41:
                    continue
                height, width = paint.uniform(.24, .52), paint.uniform(.42, .92) / 2
                angle = paint.uniform(-.74, .74)
                for heading in (angle, angle + pi * .45):
                    dx, dy = width * cos(heading), width * sin(heading)
                    n = len(verts)
                    verts.extend(((ox-dx, oy-dy, z), (ox+dx, oy+dy, z),
                                  (ox+dx, oy+dy, z+height), (ox-dx, oy-dy, z+height)))
                    faces.append((n, n+1, n+2, n+3))
    plants = mesh("Lookdev_Shore_Wildflowers", verts, faces, [stems])
    uv = plants.data.uv_layers.new(name="Flowers")
    for face in plants.data.polygons:
        for index, coordinate in zip(face.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))):
            uv.data[index].uv = coordinate


def water():
    colors = (('Shallow jade edge', (.08, .28, .26)), ('Rim reflection', (.25, .48, .46)),
              ('Soft ripples', (.26, .51, .53)))
    depths = []
    for name, color in colors:
        mat = material(name, color, .61)
        mat.surface_render_method = 'BLENDED'
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        vertex = nodes.new('ShaderNodeVertexColor')
        vertex.layer_name = 'Shallow water tint'
        shader = nodes.get('Principled BSDF')
        links.new(vertex.outputs['Color'], shader.inputs['Base Color'])
        links.new(vertex.outputs['Alpha'], shader.inputs['Alpha'])
        depths.append(mat)
    verts, faces, materials, pigments = [], [], [], []

    def ribbon(samples, width, material_slot):
        start = len(verts)
        for x, y, z, alpha in samples:
            verts.append((x, y, z))
            pigments.append((*colors[material_slot][1], alpha))
        for k in range(start, len(verts) - width, width):
            for offset in range(width - 1):
                a = k + offset
                faces.append((a, a + width, a + width + 1, a + 1))
                materials.append(material_slot)

    for west in (True, False):
        sign = 1 if west else -1
        points = []
        for i in range(22):
            y = 54.8 + i * .68
            x = west_edge(y) if west else landing_edge(y)
            fade = sin(pi * i / 21)**.46
            band = fade * (.72 + .16 * sin(y * 2.2))
            points.extend((x + sign * (.11 + band * t), y, -.385, alpha * fade)
                          for t, alpha in ((0., .36), (.25, .27), (.58, .14), (1., 0.)))
        ribbon(points, 4, 0)
        for y in (56.7, 58.4, 59.66, 61.55, 64.83, 66.15, 68.10):
            samples = []
            for i in range(6):
                t = i / 5
                sy = y + .84 * t
                x = (west_edge(sy) if west else landing_edge(sy)) + sign * (.09 + .08 * sin(3 * t))
                alpha = .24 * sin(pi * t)
                samples.extend(((x, sy, -.381, alpha), (x + sign * (.003 + .022 * sin(pi * t)), sy, -.381, alpha)))
            ribbon(samples, 2, 1)
    for j in range(3):
        samples = []
        for i in range(23):
            t = i / 22
            angle = pi * (1.04 + .85 * t)
            radius = 1.22 + .19 * j + .075 * sin(8 * t)
            width = .032 * sin(pi * t)**2
            alpha = (.29 - .038*j) * sin(pi * t)
            samples.extend(((6.14 + r * cos(angle), 64.64 + r * 2.15 * sin(angle), -.380 + .001 * j, alpha)
                            for r in (radius, radius + width)))
        ribbon(samples, 2, 2)
    o = mesh("Lookdev_Shorewater", verts, faces, depths)
    attribute = o.data.color_attributes.new(name='Shallow water tint', type='FLOAT_COLOR', domain='POINT')
    for index, pigment in enumerate(pigments):
        attribute.data[index].color = pigment
    o.data.color_attributes.active_color = attribute
    for poly, slot in zip(o.data.polygons, materials):
        poly.material_index = slot


def water_pigment():
    y, x = np.mgrid[0:256, 0:256] / 256
    dist = y + .034 * paint_noise(256, 159, 3) + .010 * paint_noise(256, 274, 8)
    wave = np.maximum(0, np.sin(tau*(13*dist + x))) ** 11
    patches = np.maximum(0, .36 + paint_noise(256, 230, 6))**2
    light = wave * patches * .10
    clouds = .027 * paint_noise(256, 331, 5)
    pigment = np.stack((.075 + clouds + light*.8, .37 + clouds + light,
                        .49 + clouds + light, np.ones(x.shape)), axis=-1)
    mat = paint_material("Ferry current and broken glints", packed_paint("Painted tidal light", pigment),
                         color_alpha=True)
    verts, opacity = [], []
    samples = sorted({52 + 1.5*i for i in range(23)} | {67.8, 70.6, 87, 92, 101, 113, 129, 148, 163})
    columns = 5
    for py in samples:
        lo, hi = running_water_span(py)
        for col in range(columns):
            u = col / (columns - 1)
            verts.append((lo * (1-u) + hi * u, py, -.391))
            opacity.append((.69 if col in (0, columns - 1) else .95) * min(1, (163-py) / 47))
    o = mesh("Lookdev_Painted_River_Current", verts, grid_faces(len(samples), columns), [mat])
    projected_uv(o, (3.75, 4.3))
    paint_opacity(o, opacity)


def running_water_span(y):
    # Cover the quay water seam at y=72.1, then continue under the valley banks.
    blend = float(smooth(65.8, 77, y))
    return ((west_edge(y) + .03) * (1-blend) + (-8.2 + 2*sin(y*.083)) * blend,
            (landing_edge(y) - .07) * (1-blend) + (17.0 + 2.8*sin(y*.064)) * blend)


def east_valley_bank():
    mat = material("Bluegrass on the east valley bank", (.25, .36, .17))
    verts, colors = [], []
    for i in range(23):
        y = 69.4 + .78*i
        t = i / 22
        width = .75 + 1.65*sin(pi*t)**.7
        waterline = 15.36 - 3.1*sin(pi*t*.85) - .71*sin(3*pi*t)*sin(pi*t)
        for x, z, color in (
            (waterline-.24, -.465, (.67, .78, .58)),
            (waterline, -.36, (.94, .91, .63)),
            (waterline + .58*width, .25 + .16*sin(7*t), (.88, .96, .52)),
            (waterline + 2.25*width, .94 + .85*sin(pi*t), (.48, .64, .44)),
        ):
            verts.append((x, y, z))
            colors.append(color)
    o = mesh("Lookdev_Curved_East_Valley_Bank", verts, grid_faces(23, 4), [mat])
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    color = nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'East valley grass'
    links.new(color.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])
    tinted(o, "East valley grass", [tuple(a*b for a,b in zip(rgb, (.25,.36,.17))) for rgb in colors])
    for face in o.data.polygons:
        face.use_smooth = True


def hillside_pigment():
    soft = .059 * paint_noise(128, 402, 5) + .037 * paint_noise(128, 558, 19)
    sun = np.maximum(0, soft) * .66
    pixels = np.stack((.40 + soft + sun, .53 + .57*soft + sun*.62,
                       .255 + .67*soft, np.ones(soft.shape)), axis=-1)
    mat = paint_material("Golden meadow on the hillside", packed_paint("Hand-painted hillside dashes", pixels),
                         color_alpha=True)
    verts, faces, opacity = [], [], []
    for cx, cy, sx, sy in (
        (17, 68, 4.0, 2.55), (21, 69, 4.0, 2.8), (24, 72, 4.2, 2.7),
        (19, 74, 3.6, 2.3), (23, 76, 4.5, 2.8), (26, 80, 4.5, 2.7),
        (16, 81, 3.5, 2.2), (22, 85, 4.4, 2.3), (-7, 71, 3.4, 2.7),
        (-10, 76, 4.1, 2.3), (-15, 80, 4.8, 2.6), (-11, 85, 3.7, 2.7),
    ):
        start = len(verts)
        for row in range(5):
            oy = row / 2 - 1
            py = cy + oy * sy
            for col in range(5):
                ox = col / 2 - 1
                px = cx + ox * sx + oy * sx * .37
                hit, _, _, _ = hill_surface.ray_cast((px, py, 30), (0, 0, -1))
                z = max(hit.z if hit is not None else -.54, ground(px, py, cx > 0))
                verts.append((px, py, z + .042))
                opacity.append(max(0, 1-ox*ox-oy*oy) * .47)
        faces.extend(tuple(start + index for index in face) for face in grid_faces(5, 5))
    o = mesh("Lookdev_Hillside_Painted_Meadow", verts, faces, [mat])
    projected_uv(o, (3.5, 4.3))
    paint_opacity(o, opacity)


def baked_atmosphere(name, image=None):
    mat = material(name, (.035, .045, .055))
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    if image:
        texture = nodes.new('ShaderNodeTexImage')
        texture.image, texture.extension = image, 'EXTEND'
        links.new(texture.outputs['Color'], shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value = .91
    else:
        vertex = nodes.new('ShaderNodeVertexColor')
        vertex.layer_name = 'Valley paint'
        links.new(vertex.outputs['Color'], shader.inputs['Base Color'])
        shader.inputs['Emission Color'].default_value = (.15, .23, .30, 1)
        shader.inputs['Emission Strength'].default_value = .13
    return mat


def valley_ridges():
    tone = baked_atmosphere("Blue-green haze baked into valley ridges")
    for depth, height, base, crest, shift, gap in (
        (90, 6.1, (.24, .37, .35), (.09, .21, .18), -.21, 12.7),
        (109, 7.8, (.30, .46, .54), (.13, .27, .35), .35, 8.5),
        (132, 8.1, (.36, .50, .60), (.19, .34, .49), .12, 4.6),
    ):
        rows, colors = [], []
        for i in range(53):
            u = (i - 26) / 26
            shoulder = 1 - exp(-5.9 * (u-shift*.38)**2)
            ripple = .095*sin(12*u + shift*13) + .028*cos(28*u + shift*17) + .013*sin(57*u)
            profile = .055 + shoulder * (.79 + ripple) + .039*cos(u*7 + shift*7)
            x = 7.5 + u * 54
            y = depth + 9.5 * cos(1.8*u + shift) + 4.3*sin(u*3.5-shift)
            center = 4.8 + 2.4*sin(depth*.07)
            bank = float(smooth(gap, gap + 5.2, abs(x-center)))
            peak = profile * height
            rows.extend(tuple((x, y + offset, -.56 + bank * (rise + .56))
                              for offset, rise in ((-6, -.51), (-2.4, peak*.48), (2.5, peak), (7, peak*.43))))
            sweep = .13*sin(8.7*u+shift*11) + .085*cos(27*u)
            for elevation in (0, .43, .88, .45):
                weight = max(0, min(1, elevation + sweep))
                colors.append(tuple(a*(1-weight) + b*weight for a,b in zip(base, crest)))
        ridge = mesh(f"FerryAtmosphere_Valley_{depth}", rows, grid_faces(53, 4), [tone])
        tinted(ridge, "Valley paint", colors)
        for face in ridge.data.polygons:
            face.use_smooth = True


def valley_sky():
    y, x = np.mgrid[0:512, 0:1024]
    u, v = x/1023, y/511
    table = np.random.default_rng(384).random((129, 129))
    sky = mix(np.array((.62, .80, .89)), np.array((.23, .57, .85)), smooth(.28, .77, v))
    drift = noise(table, 12*u+47, 15*v+8) - .5
    folds = noise(table, 33*u+15, 28*v+36) - .5
    billow = np.zeros(u.shape)
    for cx, cy, width, height in (
        (.23, .54, .12, .11), (.33, .48, .12, .068), (.76, .56, .10, .13), (.64, .46, .11, .053),
        (.47, .36, .055, .10), (.51, .39, .057, .13), (.56, .36, .051, .076),
        (.42, .49, .11, .022), (.52, .68, .19, .022), (.06, .61, .16, .029), (.96, .68, .10, .027),
    ):
        cloud = 1 - ((u-cx+.040*drift)/width)**2 - ((v-cy+.071*drift+.027*folds)/height)**2
        billow = np.maximum(billow, smooth(-.15, .48, cloud))
    sunlight = smooth(.32, .61, v + .10*drift + .035*folds)
    cloud = mix(np.array((.63, .69, .80)), np.array((1., .86, .69)), sunlight)
    rgb = mix(sky, cloud, billow*.92)
    paint = packed_paint("Ferry blue sky and peach clouds", np.dstack((rgb, np.ones(u.shape))))
    width, depth, center = 83, 91, 8
    verts = []
    for angle in np.linspace(-1.06, 1.06, 33):
        px = center + width * sin(angle)
        py = 56 + depth * cos(angle)
        verts.extend(((px, py, -.54), (px, py, 19)))
    sky = mesh("FerryAtmosphere_Sky", verts, grid_faces(33, 2), [baked_atmosphere("Painted ferry skyline", paint)])
    uv = sky.data.uv_layers.new(name="Horizon")
    for face in sky.data.polygons:
        a, b = face.index / 32, (face.index + 1) / 32
        for loop, coordinate in zip(face.loop_indices, ((a, 0), (a, 1), (b, 1), (b, 0))):
            uv.data[loop].uv = coordinate


landing_bank()
warm_track()
ash_stands()
foothill_copses()
wet_meadow()
wildflower_cards()
water_pigment()
water()
hillside_pigment()
east_valley_bank()
valley_ridges()
valley_sky()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
assert bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "ferry-lookdev.blend"), compress=True) == {'FINISHED'}
# Match the offset in ferry-layout.json to restore the authored water datum when mounted.
for obj in bpy.context.scene.objects:
    obj.location.z += .64
assert bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "ferry-lookdev.glb"), export_format="GLB", use_selection=True,
                                export_yup=True, export_animations=False, export_apply=True) == {'FINISHED'}
