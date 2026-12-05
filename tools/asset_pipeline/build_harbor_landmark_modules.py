"""Export placeable harbor modules, reducing only concealed mill roof surfaces."""

from collections import Counter
import json
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import SOURCE
from build_harbor_mill_material_study import inspect_export, ingredients

REFERENCE = SOURCE / 'pilot' / 'mill-material-study'
OUTPUT = SOURCE / 'pilot' / 'landmark-modules'
MODULES = (
    ('city-gate', 'Route_CityGate', (0, 6)),
    ('watermill', 'Route_Mill', (3.01, 38)),
    ('ferry-landing', 'Route_Ferry', (6.14, 64.63)),
)


def remove_hidden_shake_faces(roof):
    geometry = roof.data
    to_remove = []
    trimmed_shakes = 0
    material_slots = {i for i, mat in enumerate(geometry.materials) if 'shakes' in mat.name}
    for part in ingredients(geometry):
        if part[0].material_index not in material_slots:
            continue
        corners = [roof.matrix_world @ geometry.vertices[i].co for i in {i for face in part for i in face.vertices}]
        # Keep all end/eave overhangs and the entire row bordering the outside of the mill.
        if any(not (.67 <= p.x <= 5.35 and 35.34 <= p.y <= 40.66) for p in corners):
            continue
        coords = np.array([tuple(p) for p in corners])
        centered = coords - coords.mean(axis=0)
        _, axes = np.linalg.eigh(centered.T @ centered)
        upward = Vector(axes[:, 0])
        if upward.z < 0:
            upward.negate()
        # Only the lower cap and bottom-facing bevels of each concealed shake can be ignored.
        lower_faces = [face.index for face in part if (roof.matrix_world.to_3x3() @ face.normal).dot(upward) < -.18]
        to_remove.extend(lower_faces)
        trimmed_shakes += bool(lower_faces)
    assert to_remove and trimmed_shakes
    editable = bmesh.new()
    try:
        editable.from_mesh(geometry)
        editable.faces.ensure_lookup_table()
        bmesh.ops.delete(editable, geom=[editable.faces[n] for n in to_remove], context='FACES')
        editable.to_mesh(geometry)
    finally:
        editable.free()
    geometry.update()
    return trimmed_shakes, len(to_remove)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(REFERENCE / 'mill-material-study.blend'))
    bpy.context.view_layer.update()
    trimmed, removed = remove_hidden_shake_faces(bpy.data.objects['Mill_Shakes'])
    reference, hierarchy, counts, digest = inspect_export(REFERENCE / 'mill-material-study.glb')
    records = []
    for filename, object_name, (x, y) in MODULES:
        root = bpy.data.objects[object_name]
        original = root.location.copy()
        nodes = [root, *root.children_recursive]
        lowest = min((obj.matrix_world @ v.co).z for obj in nodes if obj.type == 'MESH' for v in obj.data.vertices)
        anchor = Vector((x, y, lowest))
        root.location -= anchor
        bpy.context.view_layer.update()
        path = OUTPUT / (filename + '.glb')
        bpy.ops.object.select_all(action='DESELECT')
        for obj in nodes:
            obj.select_set(True)
        assert bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_apply=True,
                                        export_yup=True, export_cameras=False, export_lights=False) == {'FINISHED'}
        root.location = original
        bpy.context.view_layer.update()
        actual_meshes, actual_hierarchy, actual_counts, asset_digest = inspect_export(path)
        assert set(actual_hierarchy) == {obj.name for obj in nodes}
        for name, key in actual_hierarchy.items():
            if name != object_name:
                assert key == hierarchy[name], f'local transform changed for {name}'
        for name, triangles in actual_meshes.items():
            if name == 'Mill_Shakes':
                difference = Counter(triangles) - Counter(reference[name])
                assert not difference and len(triangles) < counts[name], 'roof has added or moved triangles'
            else:
                assert triangles == reference[name], f'shape changed for {name}'
        record = {'asset': path.name, 'root': object_name, 'babylon_world_anchor': [x, lowest, y],
                  'babylon_wrapper_yaw': 'PI (same as the shipped route-landmarks import)', 'sha256': asset_digest,
                  'geometry_checks': 'Every non-roof triangle and child transform matches the material study GLB.',
                  'triangles_by_mesh': actual_counts, 'size_bytes': path.stat().st_size}
        records.append(record)
    wheel = bpy.data.objects['Mill_Wheel']
    assert (wheel.matrix_world.translation - Vector((6.38, 37.35, 1.62))).length < .0001
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    assert bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / 'harbor-landmark-modules.blend'), compress=True) == {'FINISHED'}
    manifest = {'material_study_sha256': digest, 'concealed_shakes_pruned': trimmed,
                'concealed_polygons_removed': removed, 'modules': records}
    (OUTPUT / 'landmark-modules.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(manifest))


if __name__ == '__main__':
    main()
