"""Rebuild the Ember Cleaver in place on the proven Barbarian axes rig."""

from argparse import ArgumentParser
from hashlib import sha256
from math import cos, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify


SOURCE_SHA = "fa9b41f3161516ebfe8de9643bbd22dc14894752cc0e8f0808d92b94fc3379bc"
# The leftmost cutting sample is the old baked edge, on the camera-side lip.
CUT = (-0.29399996995925903, -0.01900000125169754, 0.4649999737739563)

# X/Z profile of the approved side view. Each row gives silhouette and inner
# bevel line. The recurve, upper spine spur and blunt red poll stay asymmetric.
PROFILE = (
    ((-.018, .660), (-.045, .608)),
    ((-.138, .601), (-.108, .575)),
    ((-.152, .570), (-.128, .545)),
    ((-.209, .567), (-.185, .534)),
    ((-.265, .519), (-.224, .502)),
    ((CUT[0], CUT[2]), (-.238, .461)),
    ((-.276, .383), (-.226, .399)),
    ((-.250, .310), (-.209, .338)),
    ((-.207, .265), (-.186, .302)),
    ((-.161, .236), (-.152, .284)),
    ((-.151, .287), (-.124, .319)),
    ((-.125, .330), (-.104, .355)),
    ((-.092, .347), (-.086, .374)),
    ((-.061, .347), (-.063, .375)),
    ((.087, .389), (.085, .415)),
    ((.158, .368), (.142, .398)),
    ((.175, .468), (.145, .466)),
    ((.157, .556), (.131, .531)),
    ((.112, .567), (.109, .538)),
    ((.088, .540), (.078, .516)),
    ((.044, .535), (.039, .508)),
    ((-.004, .548), (-.003, .520)),
    ((-.027, .580), (-.045, .552)),
)


def rebuild(axe):
    old = axe.data
    material, = old.materials
    color = old.color_attributes.active_color
    assert color.name == "ForgeColor" and color.domain == "CORNER"
    vertices, faces, paint = [], [], []

    def face(indices, swatch):
        faces.append(tuple(indices))
        paint.append(tuple(swatch))

    # Preserve the original palm wrap and its baked paint exactly.
    copied = {}
    for poly in old.polygons:
        points = [old.vertices[i].co for i in poly.vertices]
        if all(-.073001 <= pt.z <= .071001 for pt in points):
            for index, point in zip(poly.vertices, points, strict=True):
                if index not in copied:
                    copied[index] = len(vertices)
                    vertices.append(tuple(point))
            face((copied[i] for i in poly.vertices),
                 (tuple(color.data[i].color) for i in poly.loop_indices))
    assert copied

    def tone(rgb, gain=1):
        return tuple(min(1, channel * gain) for channel in rgb) + (1,)

    def band(profile, rgb, twist=0):
        start, sides = len(vertices), 10
        for z, width, depth in profile:
            for i in range(sides):
                angle = tau * i / sides
                vertices.append((cos(angle) * width, sin(angle) * depth,
                                 z + sin(angle) * twist))
        for row in range(len(profile) - 1):
            for i in range(sides):
                a = start + row * sides + i
                b = start + row * sides + (i + 1) % sides
                gain = (.81, 1.03, .92, .73, 1.02, .84, .67, .86, .98, 1.13)[i]
                edge = 1.09 if row in (0, len(profile) - 2) else 1
                face((a, b, b + sides, a + sides), (tone(rgb, gain * edge),) * 4)
        end = start + (len(profile) - 1) * sides
        face(range(start + sides - 1, start - 1, -1), (tone(rgb, .70),) * sides)
        face(range(end, end + sides), (tone(rgb, 1.05),) * sides)

    # Ash shaft shares the original origin and palm radius. The copper ferrule
    # swells around the blade eye. Diagonal leather bands sit below the palm.
    band(((-.365, .022, .025), (-.342, .029, .028), (-.272, .026, .025),
          (-.129, .019, .020), (.070, .0208, .022), (.256, .024, .027),
          (.374, .025, .027), (.449, .020, .022)), (.28, .126, .051))
    band(((.259, .027, .029), (.272, .034, .033), (.306, .033, .032),
          (.328, .038, .034), (.351, .037, .034), (.368, .028, .028)), (.59, .31, .15))
    for offset, slope in ((-.305, .020), (-.245, -.018), (-.237, .016)):
        radius = .030 if offset < -.28 else .027
        band(((offset-.009, radius-.003, radius-.004), (offset-.006, radius, radius-.001),
              (offset+.006, radius, radius-.001), (offset+.009, radius-.003, radius-.004)),
             (.060, .030, .014), slope)

    def edge_color(i):
        if i in (4, 5, 6, 7, 8, 9):
            return ((.98, .37, .065), (1, .51, .12), (.97, .32, .046))[i % 3]
        if i in (14, 15, 16, 17, 18, 19):
            return (.42, .085, .038)
        return (.40, .29, .21)

    def oxide(i):
        if i in (3, 4, 5, 6, 7, 8, 9, 10):
            return (.48, .077, .035)
        if 13 <= i <= 20:
            return (.30, .047, .025)
        return (.129, .083, .058)

    count = len(PROFILE)
    rims = []
    for side in (-1, 1):
        rings = []
        for row in range(3):
            ring = []
            for i, (outer, inner) in enumerate(PROFILE):
                mix = (0, .61, 1)[row]
                x = outer[0] + (inner[0] - outer[0]) * mix
                z = outer[1] + (inner[1] - outer[1]) * mix
                depth = ((.019 if 3 <= i <= 10 else .022), .033, .041)[row]
                if row == 0 and i == 5:
                    x += .00016 if side > 0 else 0
                    depth = -CUT[1]
                ring.append(len(vertices))
                vertices.append((x, side * depth, z))
            rings.append(ring)
        rims.append(rings[0])
        for row, (outer, inner) in enumerate(zip(rings, rings[1:])):
            for i in range(count):
                j = (i + 1) % count
                ids = (outer[i], outer[j], inner[j], inner[i])
                if row == 0:
                    hues = (tone(edge_color(i)), tone(edge_color(j)),
                            tone(oxide(j), 1.34), tone(oxide(i), 1.34))
                else:
                    hues = (tone(oxide(i), 1.34), tone(oxide(j), 1.34),
                            tone(oxide(j), .89), tone(oxide(i), .89))
                face(ids if side < 0 else ids[::-1], hues if side < 0 else hues[::-1])

        plate = rings[-1]
        vectors = [Vector(vertices[index]) for index in plate]
        for tri in tessellate_polygon([vectors]):
            ids = tuple(plate[i] for i in tri)
            hues = tuple(tone((.205, .176, .146), (.84, 1.17, .91, 1.04)[i % 4])
                         for i in tri)
            face(ids if side < 0 else ids[::-1], hues if side < 0 else hues[::-1])
    for i in range(count):
        j = (i + 1) % count
        face((rims[0][j], rims[0][i], rims[1][i], rims[1][j]),
             (tone(edge_color(j), .79), tone(edge_color(i), .79),
              tone(edge_color(i), .79), tone(edge_color(j), .79)))

    mesh = bpy.data.meshes.new("Ember Cleaver forged plate and ash")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    pigment = mesh.color_attributes.new(name=color.name, type="BYTE_COLOR", domain="CORNER")
    for poly, colors in zip(mesh.polygons, paint, strict=True):
        for loop, swatch in zip(poly.loop_indices, colors, strict=True):
            pigment.data[loop].color = swatch
    mesh.color_attributes.active_color = pigment
    axe.data = mesh
    bpy.data.meshes.remove(old)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    source, output = args.source.resolve(strict=True), args.output.resolve()
    if sha256(source.read_bytes()).hexdigest() != SOURCE_SHA:
        parser.error("Use the b1bae34 Barbarian axes mother file")
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    rig = bpy.data.objects["Harbor_Humanoid"]
    alternate = bpy.data.objects["Gear_alternate"]
    axe, = alternate.children
    assert alternate.parent == rig and alternate.parent_bone == "Grip_R"
    rebuild(axe)
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "barbarian.blend"))
    axe.hide_set(False)
    for node in (rig, alternate, bpy.data.objects["Gear_primary"]):
        for track in node.animation_data.nla_tracks:
            track.mute = False
    glb = output / "barbarian.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                             export_frame_range=False, export_cameras=False, export_lights=False,
                             export_optimize_animation_keep_anim_object=True,
                             export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)


if __name__ == "__main__":
    main()
