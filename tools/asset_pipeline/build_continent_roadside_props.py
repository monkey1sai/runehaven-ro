"""Build editable roadside evidence and one game GLB with local origins."""

from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE, batch, box, limb, material, mesh


def ring(name, mat, center, radius, thickness, axis="Z", sides=12):
    vertices, faces = [], []
    for i in range(sides):
        a = tau * i / sides
        for j in range(6):
            b = tau * j / 6
            r = radius + thickness * cos(b)
            u, v, w = r * cos(a), r * sin(a), thickness * sin(b)
            local = (w, u, v) if axis == "X" else (u, v, w)
            vertices.append(tuple(c + d for c, d in zip(center, local)))
        for j in range(6):
            side = (i + 1) % sides
            next_j = (j + 1) % 6
            faces.append((i * 6 + j, side * 6 + j, side * 6 + next_j, i * 6 + next_j))
    return mesh(name, vertices, faces, [mat])


def feather_or_print(name, mat, x, y, width, length, angle=0):
    outline = [(0, -.55), (.37, -.27), (.46, .04), (.24, .38), (0, .55),
               (-.24, .38), (-.46, .04), (-.37, -.27)]
    vertices = [(x, y, .024)]
    for u, v in outline:
        u, v = u * width, v * length
        vertices.append((x + u * cos(angle) - v * sin(angle),
                         y + u * sin(angle) + v * cos(angle), .012))
    return mesh(name, vertices, [(0, i + 1, (i + 1) % 8 + 1) for i in range(8)], [mat])


def bird_prints(mat, count, shift=(0, 0), spacing=.47):
    prints = []
    for i in range(count):
        x = shift[0] + .16 * (-1) ** i
        y = shift[1] + i * spacing
        for toe in (-1, 0, 1):
            prints.append(feather_or_print("Long-beaked heron toe", mat, x + toe * .10,
                                           y, .075, .31, -toe * .42))
    return prints


def bent_box(name, mat, point, size, angle, axis=2, edge=.02):
    obj = box(name, mat, point, size, edge)
    obj.rotation_euler[axis] = angle
    return obj


def crate(m, at):
    x, y, z = at
    parts = [box("Tarred crate core", m["oak"], (x, y, z + .33), (.75, .63, .66))]
    for local in (-.23, 0, .23):
        parts.append(box("Cedar side plank", m["cedar"], (x, y - .32, z + local + .33),
                         (.69, .045, .18)))
        parts.append(box("Cedar lid plank", m["cedar"], (x, y + local, z + .66),
                         (.72, .18, .039)))
    parts.append(bent_box("Blue freight mark", m["blue"], (x, y - .35, z + .35),
                          (.33, .025, .085), -.31, axis=1, edge=.005))
    return parts


def ferry(m):
    return crate(m, (-.35, -.37, 0)) + bird_prints(m["silt"], 5, (.42, -.84)) + [
        bent_box("Sodden broken lid", m["oak"], (-.71, .64, .10), (.64, .36, .09),
                 -.32, axis=1),
        feather_or_print("Wet tideline", m["silt"], -.37, .69, .52, 1.02, -1.0),
    ]


def spill(m):
    origin = Vector((-.64, -.08, .44))
    tilt = Vector((.65, -.37, .53)).to_track_quat("Z", "Y")
    def basket_point(point):
        return tuple(origin + tilt @ Vector(point))

    parts = [limb("Basket base", m["oak"], basket_point((0, 0, -.32)),
                  basket_point((0, 0, -.28)), .29, .30, 12)]
    for i in range(12):
        angle = i * tau / 12
        parts.append(limb("Bent wicker stave", m["flax"],
                          basket_point((.27 * cos(angle), .27 * sin(angle), -.29)),
                          basket_point((.42 * cos(angle), .42 * sin(angle), .20)), .037, .034, 5))
    for height, radius in ((-.25, .29), (-.14, .33), (-.03, .36), (.08, .39), (.20, .42)):
        hoop = ring("Wicker weave", m["wicker"], (0, 0, 0), radius, .032)
        hoop.rotation_euler = tilt.to_euler()
        hoop.location = basket_point((0, 0, height))
        parts.append(hoop)
    rng = Random(358)
    for i in range(34):
        x, y = rng.uniform(-.25, 1.22), rng.uniform(-.67, .67)
        parts.append(feather_or_print("Scattered oat clusters", m["straw"], x, y, .077, .14,
                                     rng.uniform(0, tau)))
    return parts


def tracks(m):
    parts = []
    for i in range(5):
        x, y = .20 * (-1) ** i, i * .48 - .98
        for side in (-1, 1):
            parts.append(feather_or_print("Cloven briarback hoof", m["silt"],
                                          x + side * .085, y, .16, .37, side * -.18))
    return parts + [
        limb("Snapped core of field branch", m["cedar"], (-.45, -.53, .10),
             (-.94, .47, .14), .14, .060, 8),
        limb("Fork on snapped branch", m["oak"], (-.61, -.21, .12),
             (-.98, -.27, .44), .075, .035, 8),
        limb("Fresh splinter", m["flax"], (-.48, -.56, .09), (-.19, -.64, .15), .090, .011, 6),
    ]


def cargo(m):
    parts = []
    for i, (y, z) in enumerate(((-.32, .21), (.10, .22), (.50, .19), (-.15, .5), (.25, .48))):
        length = 1.1 + .10 * (i % 3)
        parts.append(limb("Peeled cedar timber", m["cedar" if i % 2 else "oak"],
                          (-length, y, z), (length, y, z), .192, .17))
        parts.append(limb("Cut end grain", m["flax"], (length, y, z),
                          (length + .014, y, z), .16, .16))
    for x in (-.58, .64):
        for offset in (-.045, .045):
            rope = ring("Rope binding", m["wicker"], (x + offset, .08, .28), .50, .038, "X")
            # Fit the bundle without lowering the rope into the ground.
            for vertex in rope.data.vertices:
                vertex.co.z = .28 + (vertex.co.z - .28) * .51
            parts.append(rope)
    parts.append(bent_box("Blue dispatch tag", m["blue"], (.61, -.20, .63),
                          (.36, .23, .035), .48))
    return parts


def watch(m):
    parts = []
    for x, y, height in ((-.47, -.13, 1.08), (.4, .46, .61)):
        parts.append(limb("Blazed larch waypost", m["oak"], (x, y, 0), (x, y, height), .18, .10, 7))
        for index in range(2):
            parts.append(bent_box("Lime survey slash", m["chalk"],
                                  (x, y - .118, height - .18 - .15 * index),
                                  (.22, .06, .071), .22, axis=1, edge=.009))
    for x, y in ((-.35, -.59), (.30, .60), (.56, .28)):
        parts.append(limb("Slate footing", m["slate"], (x, y, 0), (x + .07, y, .16), .21, .16, 5))
    return parts


def dock(m):
    parts = [limb("Cut tidal post", m["oak"], (-.54, .16, 0), (-.54, .16, 1.12), .19, .16)]
    for z in (.67, .74, .81):
        parts.append(ring("Coiled dock rope", m["flax"], (-.54, .16, z), .19, .036))
    for z in (.25, .39, .53):
        parts.append(box("Tide height nick", m["chalk"], (-.54, -.01, z), (.25, .045, .040), .006))
    buoy = [
        limb("Pine net buoy below waterline", m["cedar"], (.31, -.35, .23), (.68, -.45, .32), .17, .23),
        limb("Oxide-painted float band", m["red"], (.68, -.45, .32), (.88, -.51, .36), .23, .20),
        limb("Pine net buoy above waterline", m["cedar"], (.88, -.51, .36), (1.07, -.58, .40), .20, .065),
    ]
    return parts + buoy + [ring("Loose rope on ground", m["wicker"], (.49, .13, .041), .34, .042)]


def cart(m):
    parts = [box("Minecart underside", m["oak"], (0, 0, .32), (1.12, .94, .18))]
    for x in (-.56, .56):
        for z in (.53, .72):
            parts.append(box("Tarred cart side stave", m["cedar"], (x, 0, z), (.13, 1.02, .17)))
        parts.append(box("Iron rim", m["iron"], (x, 0, .84), (.18, 1.10, .061)))
        for y in (-.37, .37):
            parts.append(limb("Cast iron flanged wheel", m["iron"], (x, y, .24),
                              (x * 1.40, y, .24), .24, .19, 12))
    for y in (-.50, .50):
        parts.append(box("Cart end panel", m["oak"], (0, y, .64), (1.03, .13, .43)))
    parts.append(bent_box("Broken wheel brake", m["wicker"], (.83, -.34, .22),
                          (.24, .73, .12), .36, axis=1))
    for x, y in ((-.22, -.78), (.5, -.94), (.87, .66)):
        parts.append(limb("Cleft ore and beetle fragments", m["ore"], (x, y, 0),
                          (x + .1, y - .06, .2), .22, .09, 5))
    return parts


def snow(m):
    parts = [limb("Cold lantern post", m["oak"], (-.52, .17, 0), (-.52, .17, 1.10), .12, .075),
             box("Frosted blue glass", m["cold"], (-.52, .17, 1.04), (.32, .32, .35), .04),
             box("Iron lantern base", m["iron"], (-.52, .17, .84), (.40, .40, .064)),
             limb("Iron lantern cap", m["iron"], (-.52, .17, 1.24), (-.52, .17, 1.46), .30, .065, 4)]
    for dx in (-.17, .17):
        for dy in (-.17, .17):
            parts.append(limb("Frosted lantern frame", m["iron"], (-.52 + dx, .17 + dy, .86),
                              (-.52 + dx, .17 + dy, 1.25), .025, .026, 5))
    return parts + bird_prints(m["slate"], 4, (.49, -.97)) + [
        feather_or_print("Shed flight feather", m["blue"], .33, .31, .15, .41, -.52)
    ]


def sanctuary(m):
    parts = []
    for i, (x, y) in enumerate(((-.78, -.25), (-.34, -.40), (.01, .18), (.47, -.33), (.94, .43))):
        parts.append(limb("Broken dressed sanctuary stone", m["slate"], (x, y, .02),
                          (x + .13, y + .11, .28 + (i % 3) * .09), .26, .13, 5))
    parts.append(bent_box("Fractured violet capstone", m["violet"], (-.17, .66, .19),
                          (.76, .46, .32), .45, axis=1, edge=.035))
    parts.append(bent_box("Mineral seam stripe", m["ore"], (-.09, .66, .37),
                          (.61, .065, .027), .45, axis=1, edge=.005))
    parts.extend(feather_or_print("Returning beast tracks", m["silt"], .57 + i * .16,
                                  -.13 - i * .28, .27, .38, -.45) for i in range(3))
    return parts


def cargo_ribbon(m):
    return [
        limb("Low-slope ribbon post", m["oak"], (-.36, .07, 0), (-.32, .09, 1.37), .12, .07, 7),
        ring("Ribbon knot", m["red"], (-.33, .09, 1.08), .10, .035),
        mesh("Forked red cargo ribbon", [
            (-.33, .05, 1.16), (.01, .02, 1.15), (.43, .13, 1.02), (.30, .10, .93),
            (.36, .05, .82), (-.02, -.01, .94), (-.33, .04, .98),
        ], [(0, 1, 5, 6), (1, 2, 3, 5), (3, 4, 5)], [m["red"]]),
        limb("Recovered grain sack", m["flax"], (.48, .30, 0), (.55, .27, .43), .34, .17, 7),
        limb("Folded sack mouth", m["wicker"], (.55, .27, .41), (.58, .25, .49), .17, .13, 7),
        bent_box("Wicker freight splint", m["wicker"], (.46, -.10, .12),
                 (.62, .23, .13), -.22, axis=1),
    ]


def broken_axle(m):
    center = (-.58, .04, .46)
    result = [
        ring("Detached wooden wheel rim", m["oak"], center, .405, .059, axis="X"),
        ring("Iron tire", m["iron"], center, .46, .021, axis="X"),
        limb("Exposed half of split axle", m["cedar"], (-.69, .04, .46),
             (.07, -.05, .31), .12, .10, 7),
        limb("Bright fractured axle end", m["flax"], (.07, -.05, .31),
             (.21, -.08, .26), .096, .025, 6),
        limb("Broken axle half on ground", m["oak"], (.40, -.06, .12),
             (.94, -.36, .19), .10, .095, 7),
    ]
    for i in range(6):
        angle = tau * i / 6
        result.append(limb("Wheel spokes", m["cedar"], center,
                           (center[0], center[1] + .41 * cos(angle), center[2] + .41 * sin(angle)),
                           .040, .035, 5))
    for x in (.37, .70):
        result.append(feather_or_print("Wagon drag mark", m["silt"], x, .63, .19, .64, -.52))
    return result


def briarback_sign(m):
    parts = tracks(m)
    return parts + [
        limb("Sheared base of briarback quill", m["flax"], (.53, -.22, .06),
             (.45, -.18, .28), .14, .11, 6),
        limb("Shed briarback quill", m["slate"], (.45, -.18, .28),
             (.75, .47, .50), .11, .019, 6),
        limb("Uprooted turf", m["silt"], (.62, .26, -.008), (.72, .28, .12), .33, .23, 6),
    ]


def valley_warning(m):
    result = [
        limb("Weathered warning post left", m["oak"], (-.49, .03, 0),
             (-.49, .03, .99), .095, .073, 6),
        limb("Weathered warning post right", m["oak"], (.49, .03, 0),
             (.49, .03, .93), .095, .072, 6),
        box("Oxide hazard plank", m["red"], (0, 0, .76), (1.23, .15, .32)),
    ]
    for x in (-.32, 0, .32):
        for y in (-.078, .078):
            result.append(bent_box("Lime warning stripe", m["chalk"], (x, y, .76),
                                   (.105, .023, .29), .48, axis=1, edge=.004))
    return result


def mine_rescue_start(m):
    parts = [
        bent_box("Overturned cargo bed", m["oak"], (-.29, .20, .28),
                 (1.52, .95, .19), .46, axis=1),
        bent_box("Split wagon plank", m["cedar"], (-.63, .21, .50),
                 (1.18, .16, .13), .46, axis=1),
        ring("Derailed wheel", m["iron"], (-.80, -.35, .44), .36, .053, axis="X"),
        limb("Raised red distress pennant mast", m["cedar"], (.66, .27, 0),
             (.81, .28, 1.31), .071, .048, 6),
        mesh("Red rescue call triangle", [(.78, .27, 1.29), (1.45, .17, 1.05),
                                         (.75, .27, .93)], [(0, 1, 2)], [m["red"]]),
    ]
    for x, y in ((.33, -.35), (.56, -.52), (.32, .59)):
        parts.append(limb("Spilled rough ore", m["slate"], (x, y, 0),
                          (x + .04, y, .14), .15, .085, 5))
    return parts


def mine_rescue_worker(m):
    return [
        limb("Discarded pick shaft", m["cedar"], (-.45, -.57, .11),
             (-.82, .30, .14), .045, .06, 6),
        bent_box("Pick iron head", m["iron"], (-.82, .27, .14), (.55, .12, .09), -.22),
        limb("Rock next to waiting worker", m["slate"], (.48, .28, .002),
             (.54, .29, .40), .34, .22, 5),
        box("Red warning cloth on the rock", m["red"], (.53, .28, .39), (.30, .29, .08), .009),
    ]


def mine_rescue_waymark(m):
    return [
        limb("Rescue trail stake", m["oak"], (0, 0, 0), (0, 0, .75), .085, .051, 6),
        box("Safe-lane white painted board", m["chalk"], (0, -.06, .67), (.45, .105, .19), .017),
        mesh("Turquoise trail arrow",
             [(-.12, -.114, .636), (.08, -.114, .636), (.19, -.114, .673),
              (.08, -.114, .716), (-.12, -.114, .716)], [(0, 1, 2, 3, 4)], [m["ore"]]),
    ]


def mine_rescue_distress_trail(m):
    return [
        limb("Red ribbon trail stake", m["oak"], (0, 0, 0), (.08, .04, .93), .081, .057, 6),
        ring("Red cloth knot", m["red"], (.07, .04, .71), .085, .032, sides=8),
        mesh("Long red cloth tails", [(.04, .04, .79), (.53, .11, .70), (.44, .11, .61),
                                     (.53, .08, .50), (.19, .02, .53), (.04, .04, .61)],
             [(0, 1, 2, 5), (2, 3, 4, 5)], [m["red"]]),
    ]


def mine_rescue_shelter(m):
    parts = []
    for x in (-.86, .86):
        parts.append(limb("Strong braced shelter pole", m["oak"], (x, -.16, 0),
                          (x, -.16, 1.62), .09, .085, 6))
        parts.append(limb("Low rear shelter pole", m["oak"], (x, .70, 0),
                          (x, .70, 1.47), .07, .06, 6))
        parts.append(limb("Shelter side brace", m["cedar"], (x, .67, .07),
                          (x, -.16, 1.50), .065, .06, 6))
    parts.append(bent_box("Canvas lean-to roof", m["flax"], (0, .25, 1.51),
                          (2.02, 1.26, .10), -.14, axis=0))
    parts.extend((
        box("Iron cage of safe lantern", m["iron"], (.67, -.39, 1.06), (.33, .30, .40), .04),
        box("Turquoise safe lantern panels", m["cold"], (.67, -.42, 1.07), (.26, .29, .28), .025),
        box("White mine safety stripe", m["chalk"], (-.85, -.24, .84), (.17, .08, .27), .015),
        box("First aid crate", m["cedar"], (.57, .32, .21), (.50, .36, .42), .026),
    ))
    return parts


BUILDERS = {
    "ferry-reeds": ferry,
    "meadow-spill": spill,
    "valley-tracks": tracks,
    "forest-cargo": cargo,
    "lumber-watch": watch,
    "dock-hull": dock,
    "mine-cart": cart,
    "snow-lantern": snow,
    "sanctuary-rattle": sanctuary,
    "meadow-cargo-ribbon": cargo_ribbon,
    "meadow-broken-axle": broken_axle,
    "valley-briarback-sign": briarback_sign,
    "valley-warning": valley_warning,
    "mine-rescue-start": mine_rescue_start,
    "mine-rescue-worker": mine_rescue_worker,
    "mine-rescue-shelter": mine_rescue_shelter,
    "mine-rescue-ribbon": mine_rescue_distress_trail,
    "mine-rescue-waymark-near": mine_rescue_waymark,
    "mine-rescue-waymark-far": mine_rescue_waymark,
}


def build_props(directory):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    palette = {
        "oak": ("Weathered brown oak", (.17, .074, .030)),
        "cedar": ("Peeled warm cedar", (.49, .245, .102)),
        "flax": ("Cut end grain and flax", (.67, .42, .20)),
        "wicker": ("Wicker edge and twisted cord", (.37, .176, .063)),
        "straw": ("Shed golden oat seed", (.85, .61, .24)),
        "silt": ("Deep wet soil tracks", (.095, .069, .047)),
        "slate": ("Blue slate exposed edge", (.21, .25, .29)),
        "iron": ("Black iron", (.071, .079, .093)),
        "ore": ("Green mineral fragment", (.17, .48, .395)),
        "violet": ("Weathered sanctuary capstone", (.30, .245, .41)),
        "blue": ("Dyed Prussian blue", (.083, .43, .60)),
        "red": ("Oxide paint", (.63, .15, .07)),
        "chalk": ("White chalk", (.87, .83, .67)),
        "cold": ("Cold glass", (.30, .73, .83)),
    }
    mats = {key: material(name, rgb, .73, .30 if key == "iron" else 0)
            for key, (name, rgb) in palette.items()}
    roots = []
    parts = []
    for index, (key, builder) in enumerate(BUILDERS.items()):
        anchor = bpy.data.objects.new("Roadside_" + key, None)
        bpy.context.collection.objects.link(anchor)
        group = builder(mats)
        for obj in group:
            obj.parent = anchor
        anchor.location = ((index % 3) * 4, (index // 3) * 4, 0)
        roots.append(anchor)
        parts.append(group)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / "roadside-props.blend"), compress=True)
    for anchor, group in zip(roots, parts):
        anchor.location = (0, 0, 0)
        bpy.context.view_layer.update()
        batch(anchor.name + "_Mesh", group)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.export_scene.gltf(filepath=str(directory / "roadside-props.glb"),
                             export_format="GLB", export_yup=True, export_animations=False,
                             export_texcoords=False)


def build_rescue_worker(directory):
    source = SOURCE / "pilot/shore-wardrobe-candidates/akui/akui.blend"
    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects["Akui_Tripo_Body"]
    body.name = "MineRescueWorker"
    rig = body.parent
    tracks = rig.animation_data.nla_tracks
    tracks.remove(tracks["HoldLadder"])
    for image in bpy.data.images:
        if image.packed_file and max(image.size) > 512:
            image.scale(512, 512)
            image.pack()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / "mine-rescue-worker.blend"), compress=True)

    bpy.context.view_layer.objects.active = body
    reduce = body.modifiers.new("Mobile silhouette", "DECIMATE")
    reduce.ratio = .54
    bpy.ops.object.modifier_move_up(modifier=reduce.name)
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    bpy.ops.export_scene.gltf(filepath=str(directory / "mine-rescue-worker.glb"),
                             export_format="GLB", export_yup=True,
                             export_animation_mode="NLA_TRACKS",
                             export_image_format="JPEG", export_jpeg_quality=87)


if __name__ == "__main__":
    output = SOURCE / "roadside"
    output.mkdir(exist_ok=True)
    build_props(output)
    build_rescue_worker(output)
