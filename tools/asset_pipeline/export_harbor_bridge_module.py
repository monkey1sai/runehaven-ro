"""Export the approved bridge parts as one grounded, placeable Blender module."""

from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector


SOURCE_SHA = "4bdadd69b374c5f3fbf3eefb2f155ed17b5e353f2e7fa4ec5945c8c8f131e406"
PARTS = ("Road_CedarDeck", "Rail_Causeway", "Causeway_Substructure")
ROOT = "Harbor_Bridge"


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source, output = args.source.resolve(strict=True), args.output.resolve()
    if sha256(source.read_bytes()).hexdigest() != SOURCE_SHA:
        parser.error("Use the painted bridge review mother file")
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    parts = [bpy.data.objects[name] for name in PARTS]
    bpy.context.view_layer.update()
    matrices = {part: part.matrix_world.copy() for part in parts}
    lowest = min((matrices[obj] @ vertex.co).z for obj in parts for vertex in obj.data.vertices)
    assert -.9 < lowest < -.2, lowest
    anchor = Vector((0, 13.5, lowest))
    shift = Matrix.Translation(-anchor)

    root = bpy.data.objects.new(ROOT, None)
    bpy.context.scene.collection.objects.link(root)
    for part in parts:
        part.parent = root
        part.matrix_world = shift @ matrices[part]
    for other in list(bpy.data.objects):
        if other != root and other not in parts:
            bpy.data.objects.remove(other, do_unlink=True)
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=False, do_recursive=True)
    bpy.context.view_layer.update()
    for part in parts:
        delta = Matrix.Translation(anchor) @ part.matrix_world - matrices[part]
        assert max(abs(element) for row in delta for element in row) < 1e-5

    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = root
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "bridge.blend"), compress=True)
    glb = output / "bridge.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_cameras=False,
                              export_lights=False)
    (output / "bridge-assembly.json").write_text(json.dumps({
        "source_sha256": SOURCE_SHA,
        "root": ROOT,
        "replaces": PARTS,
        "babylon_world_anchor": [anchor.x, anchor.z, anchor.y],
        "sha256": sha256(glb.read_bytes()).hexdigest(),
    }, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
