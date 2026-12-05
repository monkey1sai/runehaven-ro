"""Paint the existing harbor bridge and keep its traversal geometry."""

from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import sys

import bpy
import numpy as np


BASE = "fe1a9a65cb737074c240ffcb50c35af71926cff4dd57d4781098affeffe4902c"
DECK_MATERIALS = {"Weathered gray cedar", "Replaced deck board"}
RAIL_MATERIAL = "Weathered bridge rail"
TILE_W, TILE_H = 128, 64
COLS, ROWS = 4, 8


def wood_atlas():
    rng = np.random.default_rng(241)
    width, height = COLS * TILE_W, ROWS * TILE_H
    atlas = np.ones((height, width, 4), dtype=np.float32)
    u, v = np.meshgrid(np.linspace(0, 1, TILE_W), np.linspace(0, 1, TILE_H))
    for index in range(COLS * ROWS):
        phase = rng.uniform(0, np.pi * 2)
        bend = .095 * np.sin(3.6 * u + phase) + .06 * np.sin(7.5 * u + 1.5 * phase)
        wash = .045 * np.sin(5 * u + 2 * v + phase) + .026 * np.cos(5 * v - 2.7 * u + phase)
        # Two or three broad brush marks follow the long axis of each timber.
        for start in rng.uniform(.12, .88, 3):
            taper = .53 + .47 * np.cos((u - rng.uniform(.2, .8)) * np.pi)
            stroke = np.exp(-((v - start - bend) / rng.uniform(.045, .095)) ** 2)
            wash -= rng.uniform(.035, .105) * stroke * taper
        if index % 5 == 2:
            center = rng.uniform(.25, .7)
            knot = ((u - center) / .09) ** 2 + ((v - .6 - bend) / .16) ** 2
            wash -= .055 * np.exp(-(knot - .8) ** 2)
        light = rng.uniform(.83, .98)
        temperature = rng.uniform(-.034, .042)
        y, x = index // COLS * TILE_H, index % COLS * TILE_W
        atlas[y:y+TILE_H, x:x+TILE_W, :3] = np.stack((
            light + temperature + wash, light + wash * 1.04,
            light - temperature * 1.2 + wash * 1.10,
        ), axis=-1).clip(0, 1)
    image = bpy.data.images.new("Harbor hand-painted cedar boards", width, height, alpha=False)
    image.pixels.foreach_set(atlas.ravel())
    image.pack()
    return image


def atlas_uv(tile, u, v):
    # Four texels inside each tile for filtering on the bridge approach.
    return ((tile % COLS * TILE_W + 4 + (TILE_W - 8) * u) / (COLS * TILE_W),
            (tile // COLS * TILE_H + 4 + (TILE_H - 8) * v) / (ROWS * TILE_H))


def paint_deck(deck):
    mesh = deck.data
    assert len(mesh.vertices) == 30 * 12 and len(mesh.polygons) == 30 * 5
    uv = mesh.uv_layers.active.uv
    colors = mesh.color_attributes["Road pigment"]
    assert colors.domain == "POINT"
    for row in range(30):
        corners = [mesh.vertices[i].co for i in range(row * 12, (row + 1) * 12)]
        start, end = corners[0].y, corners[-1].y
        for i in range(row * 12, (row + 1) * 12):
            # Preserve the existing chamfer. Keep painted shading softer than the joint itself.
            weight = .72 if mesh.vertices[i].co.z < -.003 else .95
            colors.data[i].color = (weight, weight, weight, 1)
        for face in mesh.polygons[row * 5:(row + 1) * 5]:
            for loop in face.loop_indices:
                i = mesh.loops[loop].vertex_index - row * 12
                assert 0 <= i < 12
                uv[loop].vector = atlas_uv(row, i % 2, (corners[i].y - start) / (end - start))


def paint_rails(obj):
    mesh = obj.data
    slots = {i for i, mat in enumerate(mesh.materials) if mat and mat.name == RAIL_MATERIAL}
    faces = [face for face in mesh.polygons if face.material_index in slots]
    # Joined posts, cap rails and under-deck stringers remain disconnected timber pieces.
    sets = {index: {index} for face in faces for index in face.vertices}
    for face in faces:
        pieces = [sets[i] for i in face.vertices]
        joined = set.union(*pieces)
        for i in joined:
            sets[i] = joined
    groups = sorted({tuple(sorted(piece)) for piece in sets.values()})
    tile_by_vertex, bounds = {}, {}
    positions = {i: obj.matrix_world @ mesh.vertices[i].co for i in sets}
    for index, group in enumerate(groups):
        lower = [min(positions[i][axis] for i in group) for axis in range(3)]
        spans = [max(positions[i][axis] for i in group) - lower[axis] for axis in range(3)]
        axis = max(range(3), key=spans.__getitem__)
        bounds[index] = lower, spans, axis
        for i in group:
            tile_by_vertex[i] = index
    uv = mesh.uv_layers.active.uv
    for face in faces:
        index = tile_by_vertex[face.vertices[0]]
        lower, spans, along = bounds[index]
        across = min((i for i in range(3) if i != along), key=lambda i: abs(face.normal[i]))
        for loop in face.loop_indices:
            point = positions[mesh.loops[loop].vertex_index]
            u = (point[along] - lower[along]) / spans[along]
            v = (point[across] - lower[across]) / spans[across]
            uv[loop].vector = atlas_uv((index * 7 + 2) % (COLS * ROWS), u, v)
    return len(groups)


def change_material(mat, atlas):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader, = (node for node in nodes if node.type == "BSDF_PRINCIPLED")
    normal_node = shader.inputs["Normal"].links[0].from_node
    relief = normal_node.inputs["Color"].links[0].from_node
    nodes.remove(normal_node)
    nodes.remove(relief)
    pigment, = (node for node in nodes if node.type == "TEX_IMAGE")
    pigment.image = atlas
    assert not shader.inputs["Normal"].is_linked


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source, output = args.source.resolve(strict=True), args.output.resolve()
    if sha256(source.read_bytes()).hexdigest() != BASE:
        parser.error("Use the reviewed route-land.blend mother file")
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    deck = bpy.data.objects["Road_CedarDeck"]
    assert {mat.name for mat in deck.data.materials} == DECK_MATERIALS
    paint_deck(deck)
    rails = paint_rails(bpy.data.objects["Rail_Causeway"])
    supports = paint_rails(bpy.data.objects["Causeway_Substructure"])
    assert rails == 18 and supports == 10, (rails, supports)
    atlas = wood_atlas()
    for name in sorted(DECK_MATERIALS | {RAIL_MATERIAL}):
        change_material(bpy.data.materials[name], atlas)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "route-land.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(output / "route-land.glb"), export_format="GLB",
                              use_selection=True, export_apply=True, export_yup=True,
                              export_cameras=False, export_lights=False)


if __name__ == "__main__":
    main()
