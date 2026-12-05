"""Refine the pilot millstone beetle's existing rigged Blender master."""

import argparse
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_creature import export


def fold_wings(root):
    for sign, suffix in ((-1, "L"), (1, "R")):
        mesh = bpy.data.objects[f"SM_{root.name}_wing_{suffix}"].data
        colors = mesh.color_attributes["DorsalTint"].data
        if len(mesh.vertices) != 84:
            raise ValueError(f"Unexpected membrane layout for {suffix}")
        for layer in range(2):
            start = layer * 42
            upper = layer == 0
            camber = (-.015, .010, .033, -.013, -.008) if upper else (-.016, .008, .025, -.010, -.007)
            base_rgb = np.array((.020, .133, .116) if upper else (.015, .084, .080))
            for row, amplitude in enumerate((0, .23, .79, 1, .91, .72)):
                for column, depth in enumerate(camber):
                    index = start + row * 5 + column
                    point = mesh.vertices[index].co
                    point.x += sign * amplitude * (-.033 if upper else .027)
                    point.y += amplitude * (-.067 if upper else .012)
                    point.z += amplitude * ((.037 if upper else -.028) + depth)
                    old_shade = colors[index].color[1] / .091
                    colors[index].color = (*(base_rgb * old_shade), 1)

            for branch, (row, edge) in enumerate(((1, 4), (2, 0))):
                for sample, (across, down, width) in enumerate(((0, 0, .004), (.54, .30, .0045), (.94, .92, .001))):
                    column = 2 + across * (edge - 2)
                    left = min(3, int(column))
                    portion = column - left
                    top, bottom = (start + (row + step) * 5 + left for step in (0, 1))
                    middle = mesh.vertices[top].co.lerp(mesh.vertices[top + 1].co, portion)
                    tip = mesh.vertices[bottom].co.lerp(mesh.vertices[bottom + 1].co, portion)
                    point = middle.lerp(tip, down)
                    for side in range(2):
                        i = start + 30 + branch * 6 + sample * 2 + side
                        mesh.vertices[i].co = (point.x, point.y + (side * 2 - 1) * width, point.z + .005)
                        shade = 1 - across * .37
                        colors[i].color = (.044 * shade, .262 * shade, .223 * shade, 1)
        mesh.update()


def atlas_positions(surfaces, size):
    """Sample rest-space positions only on faces sharing the Tripo atlas."""
    width, height = size
    points = np.full((height, width, 3), np.nan, np.float32)
    for mesh in surfaces:
        uvs = mesh.uv_layers.active.uv
        mesh.calc_loop_triangles()
        for triangle in mesh.loop_triangles:
            if triangle.material_index != 0:
                continue
            a, b, c = corners = np.array([tuple(uvs[i].vector) for i in triangle.loops]) * size
            lo = np.maximum(0, np.floor(corners.min(axis=0)).astype(int))
            hi = np.minimum(size, np.ceil(corners.max(axis=0)).astype(int))
            if np.any(lo >= hi):
                continue
            edges = np.array([b - a, c - a]).T
            if abs(np.linalg.det(edges)) < .001:
                continue
            x, y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5)
            u, v = np.linalg.inv(edges) @ np.array([x.ravel() - a[0], y.ravel() - a[1]])
            w = 1 - u - v
            inside = ((u >= 0) & (v >= 0) & (w >= 0)).reshape(x.shape)
            locations = np.array([tuple(mesh.vertices[i].co) for i in triangle.vertices])
            position = (np.array([w, u, v]).T @ locations).reshape((*x.shape, 3))
            points[lo[1]:hi[1], lo[0]:hi[0]][inside] = position[inside]
    return points


def rgba(image):
    width, height = image.size
    pixels = np.empty((height, width, 4), np.float32)
    image.pixels.foreach_get(pixels.ravel())
    return pixels


def repaint_shell_and_feet(root):
    body = bpy.data.objects["Tripo_Surface"].data
    surfaces = [body, *(bpy.data.objects[f"SM_{root.name}_shell_{side}"].data for side in ("L", "R"))]
    images = {node.image.name.split("_", 1)[0]: node.image
              for node in body.materials[0].node_tree.nodes if node.type == "TEX_IMAGE" and node.image}
    albedo, roughness = images["Color"], images["ORM"]
    color = rgba(albedo)
    rgb = color[..., :3]
    x, _, z = np.moveaxis(atlas_positions(surfaces, tuple(albedo.size)), -1, 0)

    def ramp(value, lo, hi):
        return np.nan_to_num(np.clip((value - lo) / (hi - lo), 0, 1), nan=0)

    r, g, b = np.moveaxis(rgb, -1, 0)
    dorsal = ramp(z, .42, .60)
    moss = dorsal * ramp(g - b, .065, .17) * (1 - ramp(r - g, .025, .12))
    stone = dorsal * (1 - ramp(r - b, .065, .21)) * (1 - moss)
    leg = ramp(abs(x), .27, .43) * (1 - ramp(z, .23, .39)) * np.isfinite(z)
    hoof = leg * (1 - ramp(z, .055, .135))
    shin = leg * ramp(z, .075, .20)
    rgb += moss[..., None] * np.array((-.025, .050, -.005), np.float32)
    rgb += stone[..., None] * np.array((-.028, -.004, .035), np.float32)
    rgb += hoof[..., None] * np.array((-.095, -.065, -.014), np.float32)
    rgb += shin[..., None] * np.array((.070, .092, .114), np.float32)
    np.clip(rgb, 0, 1, out=rgb)

    orm = rgba(roughness)
    y, x = np.ogrid[:orm.shape[0], :orm.shape[1]]
    y = ((y + .5) * color.shape[0] / orm.shape[0]).astype(int)
    x = ((x + .5) * color.shape[1] / orm.shape[1]).astype(int)
    orm[..., 1] -= .19 * stone[y, x] + .027 * moss[y, x]
    for image, pixels in ((albedo, color), (roughness, orm)):
        image.pixels.foreach_set(pixels.ravel())
        image.update()
        image.pack()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    root = bpy.data.objects["MillstoneBeetle"]
    fold_wings(root)
    repaint_shell_and_feet(root)
    export(root, output)


if __name__ == "__main__":
    main()
