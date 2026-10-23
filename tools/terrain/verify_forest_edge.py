"""Read source blend, validate actual geometry and FBX round-trip in a fresh Blender.

Writes only QA JSON and FBX embedded-texture extraction in the sample output folder.
No Unreal runtime claims. Invoke with --background --python-exit-code 1 --python.
"""
import bpy
import json
import math
from collections import deque
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets_raw/terrain-study/forest-edge-20261022/generated'
QA = ROOT / 'docs/qa/terrain-study-20261022'
stats = json.loads((OUT/'geometry-checks.json').read_text(encoding='utf-8'))
placement = json.loads((OUT/'placement.json').read_text(encoding='utf-8'))
nav = json.loads((OUT/'navigation.json').read_text(encoding='utf-8'))
bpy.ops.wm.open_mainfile(filepath=str(OUT/'ForestEdge_Original.blend'))
# Hidden collections are excluded from dependency-graph transform evaluation.
# Unhide only this throwaway validation process; do not save the source scene.
for collection in bpy.data.collections:
    collection.hide_viewport = False
bpy.context.view_layer.update()
assert bpy.context.scene.unit_settings.scale_length == 1
assert bpy.context.scene.camera.data.type == 'ORTHO'
assert not bpy.context.scene.camera.data.dof.use_dof
assert bpy.context.scene.render.resolution_x == 1920
reference = bpy.data.objects['QA_CharacterHeight_1p8m']
reference_bounds = [min(v.co.z for v in reference.data.vertices), max(v.co.z for v in reference.data.vertices)]
assert abs(reference_bounds[0]) < .00001 and abs(reference_bounds[1]-1.8) < .00001

actual_triangles = 0
for item in placement['instances']:
    obj = bpy.data.objects[item['id']]
    obj.data.calc_loop_triangles()
    actual_triangles += len(obj.data.loop_triangles)
assert actual_triangles == stats['render_triangles_instanced'] < 100000
assert len(placement['instances']) == stats['instances']

# Actual collision vertices in the saved blend must be enclosed by the navigation bounds.
for blocker in nav['blockers']:
    obj = bpy.data.objects['QA_'+blocker['id']]
    center = Vector((*blocker['center_m'], 0))
    distances = []
    for vertex in obj.data.vertices:
        p = obj.matrix_world @ vertex.co
        distances.append(math.hypot(p.x-center.x,p.y-center.y))
    assert max(distances) <= blocker['radius_m'] + .00001, blocker['id']

# All walkable cells leave room for the whole square and a 0.4m radius actor.
cells = nav['cells']
assert len(cells) == 32 and all(len(r) == 32 for r in cells)
for y, row in enumerate(cells):
    for x, value in enumerate(row):
        assert value in (0,1)
        if value:
            for b in nav['blockers']:
                assert math.hypot(-15.5+x-b['center_m'][0],-15.5+y-b['center_m'][1]) > b['radius_m']+math.sqrt(.5)+.4
starts = [(x,0) for x,v in enumerate(cells[0]) if v and abs((-15.5+x)-(2.25*math.sin(-15.5*.16)-.8)) < 1.5]
queue = deque(starts)
seen = set(starts)
reached = False
while queue:
    x,y = queue.popleft()
    if y == 31 and abs((-15.5+x)-(2.25*math.sin(15.5*.16)-.8)) < 1.5:
        reached = True
        break
    for nx,ny in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
        if 0 <= nx < 32 and 0 <= ny < 32 and cells[ny][nx] and (nx,ny) not in seen:
            seen.add((nx,ny))
            queue.append((nx,ny))
assert reached, 'No 4-neighbor south/north traversal for 0.4m actor'

# Resample independently at 0.01m and retain a conservative Lipschitz margin.
min_clear = math.inf
for j in range(3201):
    y = -16+j*.01
    x = 2.25*math.sin(.16*y)-.8
    for b in nav['blockers']:
        min_clear = min(min_clear, math.hypot(x-b['center_m'][0],y-b['center_m'][1])-b['radius_m'])
assert min_clear-.011 >= 1.5

roundtrip = {}
for name, expected in stats['modules'].items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene.unit_settings.scale_length = 1.0
    bpy.ops.import_scene.fbx(filepath=str(OUT/'fbx'/f'{name}.fbx'))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    assert {o.name for o in meshes} == {name, *expected['collision']}, (name,[o.name for o in meshes])
    obj = bpy.data.objects[name]
    obj.data.calc_loop_triangles()
    assert len(obj.data.loop_triangles) == expected['triangles'], name
    coordinates = [obj.matrix_world @ v.co for v in obj.data.vertices]
    bounds = [[min(v[i] for v in coordinates),max(v[i] for v in coordinates)] for i in range(3)]
    error = max(abs(a-b) for actual, wanted in zip(bounds,expected['bounds_m']) for a,b in zip(actual,wanted))
    assert error < .0001, (name,error,bounds,expected['bounds_m'])
    assert obj.data.uv_layers.active is not None
    used_slots = {p.material_index for p in obj.data.polygons}
    texture_used = False
    for slot in used_slots:
        material = obj.data.materials[slot]
        assert material is not None
        if material.node_tree:
            for node in material.node_tree.nodes:
                if node.type == 'TEX_IMAGE' and node.image:
                    assert node.image.has_data and node.image.size[0] > 0, (name,'missing texture')
                    texture_used = True
    if name not in ('SM_GrassClump','SM_ScaleCube_1m'):
        assert texture_used, (name,'texture connection missing')
    roundtrip[name] = {'status':'PASS','bound_error_m':error,'triangles':len(obj.data.loop_triangles),
                       'objects':[o.name for o in meshes], 'texture_connected':texture_used}

report = {'status':'PASS','blender_version':bpy.app.version_string,
    'checks':{'saved_scene_triangles':actual_triangles,'collision_footprints_enclosed':True,
              'character_reference_z_bounds_m':reference_bounds,
              'navigation_4_neighbor_path_for_0p4m_actor':True,'road_clearance_radius_m':min_clear-.011,
              'fixed_orthographic_camera':True,'fbx_roundtrip_modules':len(roundtrip)},
    'modules':roundtrip,'unreal_runtime':'NOT_RUN; Blender round-trip does not prove Unreal import',
    'render_visual_review':'separate from this deterministic report'}
(QA/'validation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print('TERRAIN_VALIDATION_PASS '+json.dumps(report['checks']))
