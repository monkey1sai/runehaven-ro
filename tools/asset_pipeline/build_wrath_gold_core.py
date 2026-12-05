"""Export a gold-core Wrath candidate without changing the leaves, thorn or event roots."""

from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_shore_quality_candidates import open_master, options, principled, select

PILOT = Path(__file__).resolve().parents[2] / "assets_raw/world/harbor/pilot/shore-quality"
OUT = PILOT / "wrath-gold-core"


def paint(material, color, strength, roughness):
    inputs = principled(material).inputs
    inputs["Base Color"].default_value = (*color, 1)
    inputs["Emission Color"].default_value = (*color, 1)
    inputs["Emission Strength"].default_value = strength
    inputs["Roughness"].default_value = roughness
    material.diffuse_color = (*color, 1)


def main():
    open_master(PILOT / "skill-materials.blend")
    root = bpy.data.objects["FX_Wrath"]
    retained = [root, *root.children_recursive]
    assert {obj.name for obj in retained[1:]} == {"Wrath_Seed", "Wrath_Thorn", "Wrath_Leaf_L", "Wrath_Leaf_R"}
    for obj in list(bpy.context.scene.objects):
        if obj not in retained:
            bpy.data.objects.remove(obj, do_unlink=True)
    root.location = (0, 0, 0)

    seed = bpy.data.objects["Wrath_Seed"]
    seed.data = seed.data.copy()
    amber = seed.data.materials[0].copy()
    amber.name = "Wrath amber seed edge"
    paint(amber, (.92, .378, .032), .48, .52)
    gold = amber.copy()
    gold.name = "Wrath honeygold seed center"
    paint(gold, (1, .79, .34), .94, .41)
    seed.data.materials[0] = amber
    seed.data.materials.append(gold)
    for vertex in seed.data.vertices:
        vertex.co.x *= 1.43
        vertex.co.z *= 1.55
    seed.data.update()
    for face in seed.data.polygons:
        face.material_index = int(face.center.z > -.044 and face.center.y < .105)
    assert {face.material_index for face in seed.data.polygons} == {0, 1}

    OUT.mkdir(exist_ok=True)
    select(retained)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "wrath.blend"), compress=True)
    assert bpy.ops.export_scene.gltf(filepath=str(OUT / "wrath.glb"), use_selection=True,
                                    export_animations=False, export_cameras=False, export_lights=False,
                                    **options) == {"FINISHED"}


if __name__ == "__main__":
    main()
