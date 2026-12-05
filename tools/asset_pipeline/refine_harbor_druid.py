"""Refine the approved Druid candidate's face, leaf mantle and bark cuffs."""

import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, inspect_druid_grip, verify


SOURCES = (
    "e08bb8f2d9b281aac9c5ea65acfc663b8dbdf8543c78ac74981882bdcb197143",
    "a29bcbc479013e07d34ead4ebed31c593b4f7af0565c70baa0a095e3bf6447c1",
)


def smooth(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def window(value, bounds):
    return smooth(value, *bounds[:2]) * (1 - smooth(value, *bounds[2:]))


def pixels(image):
    width, height = image.size
    buffer = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(buffer)
    return buffer.reshape(height, width, 4)


def mantle(x, y, z):
    return smooth(x, .185, .29) * window(z, (1.16, 1.255, 1.465, 1.519)) * smooth(y, .006, .102)


def leaf_color(rgb):
    r, g, b = rgb.T
    return smooth(g - b, .045, .12) * (1 - smooth(r - g, .085, .22))


def refine_geometry(mesh, uv, original):
    vertex_colors = np.zeros((len(mesh.vertices), 3))
    counts = np.zeros(len(mesh.vertices))
    height, width = original.shape[:2]
    chart = np.array([tuple(loop.uv) for loop in uv])
    indices = [loop.vertex_index for loop in mesh.loops]
    cols, rows = np.clip((chart * [width, height]).astype(int), 0, [width - 1, height - 1]).T
    np.add.at(vertex_colors, indices, original[rows, cols, :3])
    np.add.at(counts, indices, 1)
    vertex_colors /= np.maximum(1, counts[:, None])
    for vertex in mesh.vertices:
        x, y, z = vertex.co
        if z > 1.525:
            vertex.co.y += .018 * smooth(y, .025, .115) * window(z, (1.532, 1.59, 1.731, 1.78))
            r, g, _ = vertex_colors[vertex.index]
            hair = smooth(r - g, .10, .20) * (1 - smooth(g / max(r, .02), .61, .77))
            lock = window(x, (-.108, -.075, -.014, .018)) * window(z, (1.635, 1.661, 1.70, 1.737))
            lock *= smooth(-y, .038, .080) * hair
            vertex.co.x -= .019 * lock
            vertex.co.y += .013 * lock
        elif x > .16 and 1.16 < z < 1.519:
            leaf = mantle(x, y, z)
            vertex.co.y += .033 * leaf
            vertex.co.x += .009 * leaf
    mesh.update()


def reference_color(reference, x, y):
    height, width = reference.shape[:2]
    column = np.clip(np.rint(x * width / 1400).astype(int), 0, width - 1)
    row = np.clip(np.rint(y * width / 1400).astype(int), 0, height - 1)
    return reference[height - row - 1, column, :3]


def paint(body, reference):
    mesh = body.data
    shading = next(node for node in body.active_material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    base = shading.inputs["Base Color"].links[0].from_node.image
    pbr = shading.inputs["Roughness"].links[0].from_node.inputs[0].links[0].from_node.image
    normals = shading.inputs["Normal"].links[0].from_node.inputs["Color"].links[0].from_node.image
    color, surface, normal = (pixels(image) for image in (base, pbr, normals))
    assert color.shape == surface.shape == normal.shape, "The Tripo atlas layers must align"
    height, width = color.shape[:2]
    vertices = np.array([tuple(vertex.co) for vertex in mesh.vertices])
    uv = mesh.uv_layers.active.data
    coverage = np.zeros(3, dtype=int)
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        point = vertices[list(tri.vertices)]
        if point[:, 2].max() < .25 or (.38 < point[:, 2].min() and point[:, 2].max() < 1.15):
            continue
        chart = np.array([tuple(uv[index].uv) for index in tri.loops]) * (width, height)
        start = np.maximum(np.floor(chart.min(axis=0)).astype(int), 0)
        stop = np.minimum(np.ceil(chart.max(axis=0)).astype(int), (width, height))
        a, b, c = chart
        basis = np.array([b - a, c - a]).T
        if abs(np.linalg.det(basis)) < .001 or np.any(stop <= start):
            continue
        s, t = np.meshgrid(np.arange(start[0], stop[0]) + .5, np.arange(start[1], stop[1]) + .5)
        u, v = np.linalg.solve(basis, np.array([s.ravel() - a[0], t.ravel() - a[1]]))
        bary = np.vstack((1 - u - v, u, v))
        inside = np.min(bary, axis=0) >= 0
        rows, cols = t.ravel()[inside].astype(int), s.ravel()[inside].astype(int)
        x, y, z = point.T @ bary[:, inside]
        rgb = color[rows, cols, :3]

        face_source = reference_color(reference, 275 + (x - .028) / .00252, 73 + (1.692 - z) / .00251)
        face = smooth(-y, .048, .090) * window(x, (-.060, -.037, .086, .112))
        face *= window(z, (1.515, 1.542, 1.716, 1.750)) * (1 - smooth(face_source.mean(axis=1), .78, .90))
        rgb = rgb * (1 - .71 * face[:, None]) + face_source * (.71 * face[:, None])

        foliage = leaf_color(rgb) * smooth(x, .13, .225) * window(z, (1.15, 1.235, 1.477, 1.519))
        rib = np.zeros_like(x)
        for cy, cz, slope in ((-.043, 1.402, .65), (.03, 1.426, .75), (.11, 1.398, 1.18),
                              (-.087, 1.324, -.39), (-.036, 1.338, .65), (.027, 1.335, .95),
                              (.092, 1.322, .78), (.151, 1.289, 1.15), (.035, 1.258, .48)):
            side = y - cy - slope * (cz - z)
            near = np.exp(-((z - cz) / .047) ** 4)
            midrib = np.exp(-(side / .0025) ** 2)
            tendrils = np.exp(-(np.sin((z - cz) * 188 - abs(side) * 89) / .25) ** 2)
            tendrils *= np.exp(-(side / .018) ** 4)
            rib = np.maximum(rib, near * np.maximum(midrib, .43 * tendrils))
        rgb += foliage[:, None] * (rib[:, None] * [.100, .108, .034] + [.004, .021, -.017])

        cuff = window(z, (.259, .275, .358, .377)) * smooth(abs(x), .075, .102)
        cuff *= smooth(rgb[:, 0] - rgb[:, 1], .052, .135)
        around = np.arctan2(y - .049, abs(x) - .162)
        grain = 12 * around + .42 * np.sin(44 * z + 3 * around) + .21 * np.sin(95 * z - 4 * around)
        seam = np.exp(-(np.sin(grain * .5) / .235) ** 2)
        ridge = .40 * np.sin(grain + .55) + .24 * np.sin(3 * grain - 18 * z) - .79 * seam
        rgb += (cuff * ridge)[:, None] * [.16, .106, .061]
        color[rows, cols, :3] = rgb
        matte = np.maximum.reduce((face, foliage, cuff))
        surface[rows, cols, 1] += matte * np.maximum(0, .82 - surface[rows, cols, 1])
        normal[rows, cols, :3] = normal[rows, cols, :3] * (1 - .58 * face[:, None]) + [.5, .5, 1] * (.58 * face[:, None])
        coverage += [np.count_nonzero(mask > .45) for mask in (face, foliage, cuff)]
    assert np.min(coverage) > 265, ("The three Druid paint regions must be present", coverage)
    refine_geometry(mesh, uv, color)
    for image, buffer in ((base, color), (pbr, surface), (normals, normal)):
        image.pixels.foreach_set(np.clip(buffer, 0, 1).ravel())
        image.update()
        image.pack()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline_blend", type=Path)
    parser.add_argument("turnaround", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source, reference = (path.resolve(strict=True) for path in (args.baseline_blend, args.turnaround))
    if tuple(hashlib.sha256(path.read_bytes()).hexdigest() for path in (source, reference)) != SOURCES:
        raise ValueError("Use the Druid 290e02c9 source blend and approved turnaround from b3c40a8")
    output = args.output.resolve()
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Use a candidate directory outside the tracked asset trees")
    output.mkdir(parents=True)

    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects["Tripo_Body"]
    guide = bpy.data.images.load(str(reference), check_existing=False)
    paint(body, pixels(guide))
    bpy.data.images.remove(guide)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "druid.blend"))

    tracks = body.parent.animation_data.nla_tracks
    for mesh in bpy.data.objects["Gear_alternate"].children:
        mesh.hide_set(False)
    for track in tracks:
        track.mute = False
    glb = output / "druid.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)
    for track in tracks:
        track.mute = True
    report = {"bones": len(body.parent.data.bones), "weighted_vertices": len(body.data.vertices),
              "clip_floor_extents_m": inspect_deformation(body, tracks), "druid_grip": inspect_druid_grip(body, tracks)}
    (output / "rig-check.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
