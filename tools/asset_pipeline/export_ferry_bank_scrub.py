"""Keep the original low shrubs when substituting the three instanced ferry ashes."""

from pathlib import Path
import sys

import bmesh
import bpy

SOURCE, OUTPUT = map(Path, sys.argv[sys.argv.index("--") + 1:])
bpy.ops.wm.open_mainfile(filepath=str(SOURCE.resolve()))
scrub = bpy.data.objects["Lookdev_Riparian_Ash"]
world = scrub.matrix_world.copy()
draft = bmesh.new()
draft.from_mesh(scrub.data)

detached = set(draft.verts)
discard = []
kept = 0
while detached:
    component = [detached.pop()]
    for vertex in component:
        for edge in vertex.link_edges:
            neighbor = edge.other_vert(vertex)
            if neighbor in detached:
                detached.remove(neighbor)
                component.append(neighbor)
    heights = [(world @ vertex.co).z for vertex in component]
    wood = any("bark" in scrub.data.materials[face.material_index].name for vertex in component for face in vertex.link_faces)
    if wood or min(heights) > 1.45:
        discard.extend(component)
    else:
        assert max(heights) < 1.27, "Unexpected crown mixed into the bank shrubs"
        kept += 1

assert kept == 18, f"Expected 18 shrub lobes from the ferry source, found {kept}"
bmesh.ops.delete(draft, geom=discard, context="VERTS")
draft.to_mesh(scrub.data)
draft.free()
scrub.name = "Ferry_Bank_Scrub"
scrub.parent = None
scrub.matrix_world = world
bpy.context.view_layer.update()
scrub.data.transform(scrub.matrix_world)
scrub.matrix_world.identity()
minimum = min(vertex.co.z for vertex in scrub.data.vertices)
for vertex in scrub.data.vertices:
    vertex.co.z -= minimum

bpy.ops.object.select_all(action="DESELECT")
scrub.select_set(True)
bpy.context.view_layer.objects.active = scrub
assert bpy.ops.export_scene.gltf(filepath=str(OUTPUT.resolve()), use_selection=True, export_format="GLB",
                                export_yup=True, export_animations=False, export_apply=True) == {"FINISHED"}
print(f"Kept {kept} legacy shoreline shrub lobes; Babylon mount Y={minimum:.7f}, yaw=pi")
