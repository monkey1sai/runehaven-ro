"""Refine the Harbor Tripo assassin's existing rig, using its approved turnaround."""

import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import inspect_deformation, verify


BASE_BLEND = "05d7e8e261f946c3d85801c642a550cb74aad29000b630c7098d8c24beaac0a5"
TURNAROUND = "819279b2d844c7679064e09c6640ec198fc51e07a6b147c6b05bc3815f500c5a"


def smooth(value, low, high):
    step = np.clip((value - low) / (high - low), 0, 1)
    return step * step * (3 - 2 * step)


def refine_profile(mesh):
    for vertex in mesh.vertices:
        x, y, z = vertex.co
        if z > 1.43:
            if y > 0:
                # Restore the cloth volume behind the head, feathering toward the collar.
                vertex.co.y += .022 * smooth(y, .012, .105) * smooth(z, 1.43, 1.59)
            elif abs(x) < .04 and 1.54 < z < 1.644:
                front = smooth(-y, .04, .074) * (1 - smooth(abs(x), .013, .040))
                false_bridge = max(0., 1 - ((z - 1.613) / .032) ** 2) ** 2
                nose = max(0., 1 - ((z - 1.580) / .025) ** 2) ** 2
                vertex.co.y += front * (.026 * false_bridge - .021 * nose)
        if z < .14 and abs(x) > .10 and y < -.037:
            # Keep the toe inside the already skinned G15 overlay, whose front is at 159 mm.
            vertex.co.y -= .010 * smooth(-y, .037, .136) * (1 - smooth(z, .072, .14))
    mesh.update()


def pixels(image):
    width, height = image.size
    result = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(result)
    return result.reshape(height, width, 4)


def sample(reference, x, y):
    # Art coordinates were selected on a 1400 px wide copy of the approved turnaround.
    height, width = reference.shape[:2]
    column = np.clip(np.rint(x * width / 1400), 0, width - 1).astype(int)
    row = np.clip(np.rint(y * width / 1400), 0, height - 1).astype(int)
    return reference[height - row - 1, column, :3]


def repaint(body, reference):
    mesh = body.data
    shader = next(node for node in body.active_material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    albedo = shader.inputs["Base Color"].links[0].from_node.image
    packed = shader.inputs["Roughness"].links[0].from_node.inputs[0].links[0].from_node.image
    normals = shader.inputs["Normal"].links[0].from_node.inputs["Color"].links[0].from_node.image
    color, surface, normal = (pixels(image) for image in (albedo, packed, normals))
    height, width = color.shape[:2]
    assert color.shape == surface.shape == normal.shape, "The Tripo atlas layers must align"
    geometry = np.array([tuple(vertex.co) for vertex in mesh.vertices])
    uv = mesh.uv_layers.active.data
    painted = np.zeros((height, width), dtype=np.float32)
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        xyz = geometry[list(tri.vertices)]
        if (xyz[:, 2].max() < .705 or (.91 < xyz[:, 2].min() and xyz[:, 2].max() < 1.45)):
            continue
        coordinates = np.array([tuple(uv[i].uv) for i in tri.loops]) * (width, height)
        lo = np.maximum(0, np.floor(coordinates.min(axis=0)).astype(int))
        hi = np.minimum((width, height), np.ceil(coordinates.max(axis=0)).astype(int))
        a, b, c = coordinates
        edges = np.array([b - a, c - a]).T
        if abs(np.linalg.det(edges)) < .001 or np.any(hi <= lo):
            continue
        s, t = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5)
        u, v = np.linalg.inv(edges) @ np.array([s.ravel() - a[0], t.ravel() - a[1]])
        weight = np.vstack((1 - u - v, u, v))
        inside = np.min(weight, axis=0) >= 0
        rows, cols = t.ravel()[inside].astype(int), s.ravel()[inside].astype(int)
        x, y, z = (xyz.T @ weight[:, inside])
        old = color[rows, cols, :3]

        # Project the painted eyes and warm face colour inside the opening, preserving the
        # Tripo seam and the colour of the surrounding cloth where the projection fades.
        face_color = sample(reference, 299 + x / .00258, 64 + (1.617 - z) / .00295)
        face = smooth(-y, .025, .065) * (1 - smooth(abs(x), .052, .076))
        face *= smooth(z, 1.47, 1.50) * (1 - smooth(z, 1.641, 1.664))
        face *= 1 - smooth((face_color[:, 0] + face_color[:, 1] + face_color[:, 2]) / 3, .77, .90)
        color[rows, cols, :3] = old * (1 - .86 * face[:, None]) + face_color * (.86 * face[:, None])

        # Register the back-panel embroidery against the angled hem and the rear split.
        reach = np.clip(abs(x) / .218, 0, 1)
        hem = .717 + .017 * reach ** 1.8
        ref_y = 456 - 17 * reach - (z - hem) / .00235
        thread = sample(reference, 1098 - x / .00227, ref_y)
        silver = smooth(thread.mean(axis=1), .304, .418) * (1 - smooth(thread.mean(axis=1), .55, .72))
        coat = smooth(y, .062, .116) * smooth(abs(x), .010, .026) * (1 - smooth(abs(x), .198, .220))
        coat *= smooth(z, hem - .002, hem + .009) * (1 - smooth(z, .847, .898))
        embroidery = silver * coat
        rgb = color[rows, cols, :3]
        silver_rgb = np.maximum(thread * [.96, 1.02, 1.10], [.40, .43, .48])
        color[rows, cols, :3] = rgb * (1 - .90 * embroidery[:, None]) + silver_rgb * (.90 * embroidery[:, None])

        hood = smooth(z, 1.44, 1.49) * (1 - face)
        fabric = np.maximum(hood, coat)
        surface[rows, cols, 1] += fabric * np.maximum(0, .81 - surface[rows, cols, 1])
        normal[rows, cols, :3] = normal[rows, cols, :3] * (1 - .38 * face[:, None]) + [.5, .5, 1] * (.38 * face[:, None])
        painted[rows, cols] = np.maximum(face, embroidery)
    assert np.count_nonzero(painted > .4) >= 900, "Assassin UV paint made insufficient contact"
    for image, data in ((albedo, color), (packed, surface), (normals, normal)):
        image.pixels.foreach_set(np.clip(data, 0, 1).ravel())
        image.update()
        image.pack()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline_blend", type=Path)
    parser.add_argument("turnaround", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source = args.baseline_blend.resolve(strict=True)
    reference = args.turnaround.resolve(strict=True)
    output = args.output.resolve()
    if hashlib.sha256(source.read_bytes()).hexdigest() != BASE_BLEND:
        raise ValueError("Use the original editable assassin candidate from 6f61961")
    if hashlib.sha256(reference.read_bytes()).hexdigest() != TURNAROUND:
        raise ValueError("Use the approved assassin turnaround from 6f61961")
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Use a fresh candidate directory outside the tracked asset trees")
    output.mkdir(parents=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    body = bpy.data.objects["Tripo_Body"]
    rig = body.parent
    guide = bpy.data.images.load(str(reference), check_existing=False)
    repaint(body, pixels(guide))
    bpy.data.images.remove(guide)
    refine_profile(body.data)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "assassin.blend"))

    tracks = rig.animation_data.nla_tracks
    for obj in bpy.data.objects["Gear_alternate"].children:
        obj.hide_set(False)
    for track in tracks:
        track.mute = False
    target = output / "assassin.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(target, expected_offhand=True)
    for track in tracks:
        track.mute = True
    floor = inspect_deformation(body, tracks)
    (output / "rig-check.json").write_text(json.dumps({"bones": len(rig.data.bones),
        "weighted_vertices": len(body.data.vertices), "clip_floor_extents_m": floor}, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
