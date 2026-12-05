"""Playable landscapes built around the existing continent discovery routes."""

from math import ceil, cos, hypot, pi, sin, tau
from random import Random

from continent_environment import Details


class Landscape:
    def __init__(self, surface, distance, material):
        self.surface = surface
        self.distance = distance
        self.details = Details(tile_width=154)
        self.solids = Details(tile_width=154)
        self.footprints = []
        self.rng = Random(810465)
        self.wood = material("Mature woodland heartwood", (.30, .17, .082))
        self.cut = material("Fresh timber and pale sapwood", (.54, .36, .19))
        self.soil = material("Dark loam and wheel ruts", (.17, .15, .10))
        self.moss = material("Moss saturated with river spray", (.13, .29, .14))
        self.ore = material("Echo mine blue shale", (.12, .20, .24))
        self.slate = material("Oxidized quarry wall", (.225, .21, .175))
        self.iron = material("Polished edges on worn mine rails", (.33, .37, .42))
        self.snow = material("Soft blue shadows in snow", (.62, .74, .83))
        self.stone = material("Sanctuary stone with violet stains", (.30, .24, .32))
        self.trim = material("Weathered pale runestone", (.43, .37, .43))
        self.rune = material("Fragments of pale violet mineral", (.49, .30, .65))
        self.water = material("Shallow water turning the irrigation bends", (.101, .339, .43))
        self.foam = material("Runoff glints and splashes", (.43, .64, .68))

    def add(self, name, a, material, points, faces, solid=False):
        if solid:
            x, y, _ = a
            self.footprints.append([round(x + min(u for u, _, _ in points), 4),
                                    round(y + min(v for _, v, _ in points), 4),
                                    round(x + max(u for u, _, _ in points), 4),
                                    round(y + max(v for _, v, _ in points), 4)])
        batch = self.solids if solid else self.details
        batch.add(name, a, material, points, faces)

    def beam(self, name, a, b, width, height, material, solid=False):
        dx, dy, dz = (right - left for left, right in zip(a, b))
        length = hypot(dx, dy)
        if length < .02:
            return
        wx, wy = -dy / length * width / 2, dx / length * width / 2
        points = ((wx, wy, 0), (-wx, -wy, 0), (dx - wx, dy - wy, dz), (dx + wx, dy + wy, dz))
        points += tuple((x, y, z + height) for x, y, z in points)
        faces = ((3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7))
        self.add(name, a, material, points, faces, solid)

    def rock(self, name, x, y, form, material, solid=True):
        width, depth, height = form
        z = self.surface.sample(x, y)
        if z is None or z < self.surface.water + .12:
            return False
        angle = self.rng.uniform(0, tau)
        angles = [angle + index * tau / 6 for index in range(6)]
        points = [(cos(a) * width * taper + sin(a) * lean, sin(a) * depth * taper,
                   level + self.rng.uniform(-.15, .15) * height)
                  for taper, level, lean in ((1, -.24 * height, 0), (.79, .40 * height, .14 * width),
                                             (.47, height, .35 * width)) for a in angles]
        faces = [(i + band, (i + 1) % 6 + band, (i + 1) % 6 + band + 6, i + band + 6)
                 for band in (0, 6) for i in range(6)]
        faces.append(tuple(range(12, 18)))
        self.add(name, (x, y, z), material, points, faces, solid)
        return True

    def strip(self, name, route, offset, width, mat, lift=.04, fat=0):
        for (ax, ay), (bx, by) in zip(route, route[1:]):
            dx, dy = bx - ax, by - ay
            length = hypot(dx, dy)
            if length < .05:
                continue
            nx, ny = -dy / length, dx / length
            count = ceil(length / 1.7)
            points = []
            faces = []
            previous = None
            for index in range(count + 1):
                x, y = ax + dx * index / count + nx * offset, ay + dy * index / count + ny * offset
                pair = []
                for sign in (-1, 1):
                    px, py = x + sign * nx * width * .5, y + sign * ny * width * .5
                    level = self.surface.sample(px, py)
                    if level is None or level <= self.surface.water + .06:
                        break
                    pair.append((px - ax, py - ay, level + lift))
                if len(pair) != 2:
                    previous = None
                    continue
                current = len(points)
                if previous is not None:
                    faces.append((previous, current, current + 1, previous + 1))
                    if fat:
                        faces.extend(((previous, previous + 2, current + 2, current),
                                      (previous + 1, current + 1, current + 3, previous + 3)))
                previous = current
                points.extend(pair)
                if fat:
                    points.extend((px, py, value - fat) for px, py, value in pair)
            if faces:
                self.add(name, (ax, ay, 0), mat, points, faces)

    def shoulders(self, route, stride, offset):
        for (ax, ay), (bx, by) in zip(route, route[1:]):
            dx, dy = bx - ax, by - ay
            length = hypot(dx, dy)
            if length < 1:
                continue
            nx, ny = -dy / length, dx / length
            for step in range(1, ceil(length / stride)):
                k = step * stride / length
                yield ax + dx * k + nx * offset, ay + dy * k + ny * offset, nx, ny

    def stump(self, x, y, height, radius):
        z = self.surface.sample(x, y)
        if z is None or z <= self.surface.water + .16:
            return
        angle = self.rng.uniform(0, tau)
        angles = [angle + i * tau / 7 for i in range(7)]
        points = [(cos(a) * radius * scale, sin(a) * radius * scale, level + .05 * sin(a * 5))
                  for scale, level in ((1, -.17), (.74, height)) for a in angles]
        sides = [(i, (i + 1) % 7, (i + 1) % 7 + 7, i + 7) for i in range(7)]
        self.add("Logging works", (x, y, z), self.wood, points, sides + [tuple(range(7, 14))], height >= .56)
        self.add("Logging works", (x, y, z), self.cut,
                 [(a * .94, b * .94, c + .008) for a, b, c in points[7:]], [tuple(range(7))])

    def woodworks(self, route):
        self.strip("Sled tracks", route, -1.6, .23, self.soil, lift=.07)
        self.strip("Sled tracks", route, 1.6, .23, self.soil, lift=.07)
        for x, y, nx, ny in self.shoulders(route, 9, 5.8):
            if self.distance(x, y) > 2:
                self.stump(x, y, self.rng.uniform(.42, .83), self.rng.uniform(.22, .48))
            for sign in (-1, 1):
                px, py = x + nx * 2.6 * sign, y + ny * 2.6 * sign
                h = self.surface.sample(px, py)
                if h is None or h < self.surface.water + .1:
                    continue
                for index in range(8):
                    angle = index * tau / 8
                    rise = self.rng.uniform(.22, .52)
                    tx, ty = cos(angle) * rise, sin(angle) * rise
                    points = ((0, 0, .02), (tx * .58 - ty * .24, ty * .58 + tx * .24, rise * .57),
                              (tx, ty, rise), (tx * .59 + ty * .24, ty * .59 - tx * .24, rise * .59))
                    self.add("Fern banks", (px, py, h), self.moss, points, ((0, 1, 2, 3),))
        for x, y in ((-740, 772), (-715, 771), (-739, 753), (-730, 782), (-708, 780), (-718, 736)):
            self.stump(x, y, self.rng.uniform(.48, .88), self.rng.uniform(.34, .50))
        # Downhill skids face east, back toward the navigable river beside the first forest landmark.
        for side in (-1, 1):
            self.strip("Timber loading skids", [(-726, 765), (-721, 779), (-711, 793)],
                       side * .56, .28, self.cut, lift=.19, fat=.15)
        self.strip("River landing approach", [(-431, 830), (-408, 837), (-389, 847), (-381, 862)],
                   0, 2.85, self.soil)
        for x, y, _, _ in self.shoulders([(-431, 830), (-408, 837), (-389, 847), (-381, 862)], 4, 2.55):
            if self.distance(x, y) > 1.7:
                self.stump(x, y, .58, .19)

    def mineworks(self, route):
        for side in (-1, 1):
            self.strip("Continuous mine track", route, side * .64, .078, self.iron, lift=.17, fat=.10)
        self.strip("Ballast embankment", route, 0, 2.65, self.slate, lift=.085)
        for x, y, nx, ny in self.shoulders(route, 2, 0):
            ends = []
            for side in (-1, 1):
                px, py = x + nx * 1.07 * side, y + ny * 1.07 * side
                z = self.surface.sample(px, py)
                if z is not None and z > self.surface.water + .1:
                    ends.append((px, py, z + .08))
            if len(ends) == 2:
                self.beam("Railroad ties", ends[0], ends[1], .21, .08, self.wood)
        for sign in (-1, 1):
            for x, y, _, _ in self.shoulders(route, 7, 6.2 * sign):
                if self.distance(x, y) > 2:
                    self.rock("Quarry spoils", x, y, (1.05, .89, self.rng.uniform(.40, .88)),
                              self.ore if sign > 0 else self.slate)
        for index in range(17):
            x = 939 + index * 1.7 + self.rng.uniform(-.9, .9)
            y = 836 + self.rng.uniform(0, 5)
            self.rock("Benched workface", x, y, (2.2, 1.9, self.rng.uniform(1.8, 4.4)),
                      self.ore if index % 4 == 0 else self.slate)
        for index in range(14):
            self.rock("Unsorted ore heap", 957 + self.rng.uniform(-1, 8), 826 + self.rng.uniform(-2, 7),
                      (.55, .51, self.rng.uniform(.40, 1.2)), self.ore if index % 3 == 0 else self.slate)
        x, y = 950, 825.5
        z = self.surface.sample(x, y)
        if z is not None:
            for side in (-1, 1):
                px = x + side * 3.2
                for dy in (-2, 2.6):
                    self.beam("Sorting shed oak posts", (px - .13, y + dy, z - .55),
                              (px + .13, y + dy, z - .55), .29, 3.9, self.wood, solid=True)
                for plank in range(8):
                    a = plank / 8
                    b = (plank + 1) / 8
                    self.beam("Sorting shed plank roof", (x + side * 3.65 * a, y + .05, z + 4.65 - a * 1.6),
                              (x + side * 3.65 * b, y + .05, z + 4.65 - b * 1.6),
                              5.29, .10, self.slate if plank % 3 else self.ore)

    def irrigation(self, route):
        for index, (a, b) in enumerate(zip(route, route[1:])):
            if index == 1:
                continue
            channel = [a, b]
            if index == 0:
                channel[-1] = [-308, 351]
            self.strip("Shallow flowing farm channel", channel, 3.4, .96, self.water, lift=.097)
            for side in (-1, 1):
                self.strip("Stone channel edging", channel, 3.4 + side * .63, .31, self.slate,
                           lift=.13, fat=.12)
            for x, y, nx, ny in self.shoulders(channel, 8, 3.4):
                z = self.surface.sample(x, y)
                if z is not None and z > self.surface.water:
                    self.beam("Shallow water glints", (x - nx * .36, y - ny * .36, z + .133),
                              (x + nx * .36 + ny * .15, y + ny * .36 - nx * .15, z + .133),
                              .062, .008, self.foam)
            for x, y, nx, ny in self.shoulders(channel, 27, 3.4):
                for step in range(-3, 4):
                    offset = step * .22
                    points = []
                    for side in (-1, 1):
                        px, py = x + nx * side * .89 + ny * offset, y + ny * side * .89 - nx * offset
                        z = self.surface.sample(px, py)
                        if z is not None and z > self.surface.water:
                            points.append((px, py, z + .134))
                    if len(points) == 2:
                        self.beam("Irrigation access boards", points[0], points[1], .19, .068, self.cut)

    def mountain(self, route):
        for side in (-1, 1):
            for x, y, _, _ in self.shoulders(route, 12, 4.9 * side):
                if self.distance(x, y) > 2:
                    self.rock("Snow road cairns and exposed gneiss", x, y, (.56, .53, .65 + self.rng.random()),
                              self.ore if side > 0 else self.slate)
        for center in ((-42, 1566), (-26, 1563), (-68, 1569), (-5, 1571), (-54, 1514), (24, 1508),
                       (-20, 1336), (-32, 1341), (1, 1347), (30, 1365)):
            for index in range(9):
                x, y = (center[0] + self.rng.uniform(-4, 4), center[1] + self.rng.uniform(-4, 4))
                width = self.rng.uniform(.65, 1.8)
                self.rock("Wind-scoured rock outcrops", x, y, (width, width * .8, width * .81),
                          self.ore if index % 3 else self.slate)
                if index % 2:
                    self.rock("Lee-side snow pillows", x - width * .33, y + width, (width * 1.2, width, .28),
                              self.snow, solid=False)
        for index in range(10):
            angle = pi * (index + 2) / 13
            x, y = -35 + cos(angle) * 6.3, 1554.6 + sin(angle) * 5.4
            self.rock("Stacked beacon windbreak", x, y, (.84, .73, self.rng.uniform(.9, 1.8)), self.slate)

    def arch(self, x, y, nx, ny):
        # Leave the whole arch center open: only its two piers are in navigation collision.
        ends = []
        for side in (-1, 1):
            px, py = x + nx * 3.5 * side, y + ny * 3.5 * side
            pz = self.surface.sample(px, py)
            if pz is None or pz < self.surface.water + .18 or self.distance(px, py) < 2.6:
                return
            ends.append((px, py, pz))
        top = max(p[2] for p in ends) + 3.8
        base = min(p[2] for p in ends) - .45
        for px, py, pz in ends:
            for dx, dy, width, lift in ((-.56, -.30, 1.37, .84), (-.39, -.26, 1.06, top - base)):
                self.beam("Ancient arcade piers", (px + dx, py + dy, base), (px - dx, py - dy, base),
                          width, lift, self.trim if width > 1.2 else self.stone, solid=True)
            self.beam("Arcade rune panel", (px - .35, py - .61, pz + 1.30), (px + .35, py - .61, pz + 1.30),
                      .10, .28, self.rune)
        for index in range(12):
            a = pi * (index / 12 + .012)
            b = pi * ((index + 1) / 12 - .012)
            left = (x + nx * cos(a) * 3.43, y + ny * cos(a) * 3.43, top + sin(a) * 2.8)
            right = (x + nx * cos(b) * 3.43, y + ny * cos(b) * 3.43, top + sin(b) * 2.8)
            self.beam("Ancient arcade voussoirs", left, right, .88, .72, self.trim if index % 3 == 0 else self.stone)

    def shrine(self, route):
        for side in (-1, 1):
            self.strip("Recessed rune conduit lip", route, 2.6 + .51 * side, .29, self.stone, lift=.16, fat=.13)
        self.strip("Mineral sediment in the twin-tower channel", route, 2.6, .66, self.rune, lift=.052)
        for twin in ([(498, 231), (514, 246), (558, 251), (588, 219)],
                     [(551, 230), (566, 246), (579, 245), (588, 219)]):
            self.strip("Twin tower outlet channel", twin, 0, 1.33, self.stone, lift=.12, fat=.10)
            self.strip("Twin tower spectral mineral", twin, 0, .20, self.rune, lift=.129)
        for x, y, nx, ny in ((598, 242, 1, 0), (585.7, 285, 1, 0), (620, 432, 0, 1),
                             (845, 255, .72, .69), (857, 240, .78, .62), (876, 242, .62, .78)):
            self.arch(x, y, nx, ny)
        for x, y, _, _ in self.shoulders(route, 8, 5.9):
            if self.distance(x, y) > 2:
                self.rock("Broken masonry from the arcade", x, y, (.69, .60, self.rng.uniform(.52, 1.12)),
                          self.trim if self.rng.random() < .35 else self.stone)


def regional_landscapes(surface, discoveries, distance, mesh, material):
    landscape = Landscape(surface, distance, material)
    routes = {site["region"]: site["trail"] for site in discoveries if "trail" in site}
    landscape.irrigation(routes["grassland"])
    landscape.woodworks(routes["forest"])
    landscape.mineworks(routes["mine"])
    landscape.mountain(routes["mountain"])
    landscape.shrine(routes["sanctuary"])
    landscape.details.write(mesh)
    landscape.solids.write(mesh, prefix="DecorationWorld_")
    return landscape.footprints
