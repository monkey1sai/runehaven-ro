"""Original deterministic terrain sample. Run with Blender 5.2, not system Python.

Outputs only assets_raw/terrain-study/forest-edge-20261022/generated.
Source atlas is an original imagegen asset; no Lineage code or artwork is copied.
"""
import bpy
import bmesh
import json
import math
import random
import hashlib
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
ASSET = ROOT / 'assets_raw/terrain-study/forest-edge-20261022'
OUT = ASSET / 'generated'
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'fbx').mkdir(exist_ok=True)
RNG = random.Random(20261022)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0  # Only this isolated process; no preferences save.
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.threads_mode = 'FIXED'
scene.render.threads = 4
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.render.image_settings.file_format = 'PNG'
scene.world = bpy.data.worlds.new('World_SoftDaylight')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.48, 0.58, 0.71, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.45

COLS = {}
for name in ['Ground', 'Decor', 'Objects', 'Collision', 'Reference', 'Lighting', 'Modules']:
    col = bpy.data.collections.new('COL_' + name)
    scene.collection.children.link(col)
    COLS[name] = col

atlas = bpy.data.images.load(str(ASSET / 'textures/T_ForestAtlas.png'))
atlas.name = 'T_ForestAtlas'
atlas.colorspace_settings.name = 'sRGB'

def material(name, color, texture=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = 0.92
    if texture:
        tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = atlas
        mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat

MATS = [material('M_Atlas_GrassDirtStoneLeaf', (0.2, 0.28, 0.12), True),
        material('M_Bark', (0.115, 0.083, 0.048)),
        material('M_PathShoulder', (0.19, 0.19, 0.085)),
        material('M_GrassBlade_Dark', (0.12, 0.19, 0.055)),
        material('M_GrassBlade_Light', (0.23, 0.28, 0.09)),
        material('M_ScaleReference', (0.56, 0.12, 0.055)),
        material('M_CollisionQA', (0.85, 0.13, 0.04))]
QUADS = {'grass': (0.01, 0.51), 'dirt': (0.51, 0.51),
         'stone': (0.01, 0.01), 'leaf': (0.51, 0.01)}

class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.uv, self.mi = [], [], [], []

    def face(self, points, mat=0, tile='grass', uv=None):
        start = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(start, start + len(points))))
        if uv is None:
            uv = [(0, 0), (1, 0), (1, 1), (0, 1)][:len(points)]
        ox, oy = QUADS[tile]
        self.uv.append([(ox + .48*u, oy + .48*v) for u, v in uv])
        self.mi.append(mat)

    def object(self, name, collection):
        data = bpy.data.meshes.new(name + '_Mesh')
        data.from_pydata(self.vertices, [], self.faces)
        data.update()
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        for mat in MATS:
            data.materials.append(mat)
        layer = data.uv_layers.new(name='UV0')
        for poly, uv, mi in zip(data.polygons, self.uv, self.mi):
            poly.material_index = mi
            for loop, coordinate in zip(poly.loop_indices, uv):
                layer.data[loop].uv = coordinate
        # Weld coincident vertices while preserving UV loop seams.
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00001)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
        for p in data.polygons:
            p.use_smooth = True
        return obj

    def sphere(self, center, radius, tile='leaf', rings=7, sides=12, rough=.06):
        # Latitude UVs stay within the padded atlas quadrant.
        grid = []
        for j in range(rings + 1):
            row = []
            theta = math.pi*j/rings
            for i in range(sides):
                phi = 2*math.pi*i/sides
                noise = 1 + rough*math.sin(phi*3 + theta*5)*math.sin(theta)
                row.append((center[0]+radius[0]*math.sin(theta)*math.cos(phi)*noise,
                            center[1]+radius[1]*math.sin(theta)*math.sin(phi)*noise,
                            center[2]+radius[2]*math.cos(theta)*noise))
            grid.append(row)
        for j in range(rings):
            for i in range(sides):
                n = (i+1) % sides
                pts = [grid[j][i], grid[j+1][i], grid[j+1][n], grid[j][n]]
                uv = [(i/sides, j/rings), (i/sides, (j+1)/rings),
                      ((i+1)/sides, (j+1)/rings), ((i+1)/sides, j/rings)]
                if j == 0:
                    pts, uv = pts[1:], uv[1:]
                elif j == rings-1:
                    pts, uv = [pts[0], pts[1], pts[3]], [uv[0], uv[1], uv[3]]
                self.face(pts, tile=tile, uv=uv)

    def cylinder(self, a, b, radius, tip, mat=1, sides=10):
        axis = (Vector(b)-Vector(a)).normalized()
        cross = axis.cross(Vector((0, 1, 0))).normalized()
        other = axis.cross(cross).normalized()
        ends = []
        for center, r in [(a, radius), (b, tip)]:
            ends.append([tuple(Vector(center) + r*(math.cos(2*math.pi*i/sides)*cross
                         + math.sin(2*math.pi*i/sides)*other)) for i in range(sides)])
        for i in range(sides):
            n = (i+1) % sides
            self.face([ends[0][i], ends[0][n], ends[1][n], ends[1][i]], mat)
        # Triangle fans avoid arbitrary n-gon UV lengths and provide closed solids.
        for end, center in zip(ends, [a, b]):
            for i in range(sides):
                self.face([center, end[i], end[(i+1) % sides]], mat)

def cube(name, dimensions, center, collection, mi=6):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection.objects.link(obj)
    obj.data.materials.append(MATS[mi])
    # Bake location into mesh; all module pivots stay at world/local zero.
    offset = obj.location.copy()
    for vertex in obj.data.vertices:
        vertex.co += offset
    obj.location = (0, 0, 0)
    return obj

MODULES = {}
COLLIDERS = {}
def register(obj, collision=None):
    MODULES[obj.name] = obj
    COLLIDERS[obj.name] = [] if collision is None else [collision]
    obj.hide_render = True
    if collision:
        collision.hide_render = True
        collision.display_type = 'WIRE'
    return obj

# Flat traversal surface is intentional: the first sample isolates appearance and LOS.
ground = Mesh()
for iy in range(16):
    for ix in range(16):
        x, y = -16 + ix*2, -16 + iy*2
        ground.face([(x, y, 0), (x+2, y, 0), (x+2, y+2, 0), (x, y+2, 0)])
register(ground.object('SM_Ground', COLS['Modules']),
         cube('UCX_SM_Ground_00', (32, 32, .2), (0, 0, -.1), COLS['Collision']))

def path_x(y):
    return 2.25*math.sin(y*.16) - .8

road = Mesh()
for j in range(128):
    y0, y1 = -16+j*.25, -16+(j+1)*.25
    # Four strips give an irregular edge without obscuring the broad playable road.
    for i in range(4):
        def point(y, k):
            edge = .12*math.sin(y*3.1)+.07*math.cos(y*5.7)
            return (path_x(y) + (-2+k)*(1+edge*.15), y, .012)
        road.face([point(y0, i), point(y0, i+1), point(y1, i+1), point(y1, i)],
                  tile='dirt', uv=[(i/4, (j%8)/8), ((i+1)/4, (j%8)/8),
                                  ((i+1)/4, (j%8+1)/8), (i/4, (j%8+1)/8)])
register(road.object('SM_DirtPath', COLS['Modules']))

for variant in range(3):
    rng = random.Random(1200+variant)
    mesh = Mesh()
    h = [5.2, 6.0, 4.7][variant]
    mesh.cylinder((0, 0, 0), (.09, -.05, h*.70), .29, .11)
    for i in range(5):
        a = i*2*math.pi/5 + variant
        mesh.cylinder((.0, .0, .06), (.65*math.cos(a), .65*math.sin(a), .015), .16, .035)
    for i in range(9):
        a = 2*math.pi*i/9 + rng.uniform(-.2, .2)
        rad = rng.uniform(.65, 1.55)
        z = h*.68 + rng.uniform(-.6, .65)
        pos = (rad*math.cos(a), rad*math.sin(a), z)
        mesh.cylinder((0, 0, h*.45), pos, .11, .035, sides=7)
        mesh.sphere(pos, (rng.uniform(.85, 1.25), rng.uniform(.8, 1.2), rng.uniform(.65, 1.0)))
    mesh.sphere((0, 0, h-.65), (1.35, 1.2, 1.0))
    obj = mesh.object(f'SM_Oak_{variant+1:02}', COLS['Modules'])
    collision = Mesh()
    collision.cylinder((0, 0, 0), (0, 0, h*.63), .46, .46, sides=12)
    register(obj, collision.object('UCX_'+obj.name+'_00', COLS['Collision']))

for variant in range(2):
    rock = Mesh()
    rock.sphere((0, 0, .43), (1.0+variant*.2, .75, .65), 'stone', rings=5, sides=9, rough=.16)
    obj = rock.object(f'SM_Rock_{variant+1:02}', COLS['Modules'])
    collision = cube('UCX_'+obj.name+'_00', (2.4 if variant else 2.0, 1.6, 1.15),
                     (0, 0, .48), COLS['Collision'])
    register(obj, collision)

grass = Mesh()
for i in range(20):
    a = RNG.random()*2*math.pi
    r = RNG.random()*.35
    x, y = r*math.cos(a), r*math.sin(a)
    h = RNG.uniform(.15, .43)
    w = RNG.uniform(.018, .035)
    grass.face([(x-w, y, 0), (x+w, y, 0), (x+.06*math.cos(a), y+.06*math.sin(a), h)], 3+i%2)
    grass.face([(x, y-w, 0), (x, y+w, 0), (x+.06*math.cos(a), y+.06*math.sin(a), h)], 3+i%2)
register(grass.object('SM_GrassClump', COLS['Modules']))
register(cube('SM_ScaleCube_1m', (1, 1, 1), (0, 0, .5), COLS['Modules'], mi=5))

placements, blockers = [], []
def instance(module, pos, angle=0, scale=1, category='Objects', collision=True):
    source = MODULES[module]
    obj = bpy.data.objects.new(f'{module}_Instance_{len(placements):03}', source.data)
    COLS[category].objects.link(obj)
    obj.location, obj.rotation_euler[2], obj.scale = pos, angle, (scale,)*3
    placements.append({'id': obj.name, 'module': module, 'position_m': list(pos),
                       'rotation_z_rad': angle, 'uniform_scale': scale, 'collection': category})
    if collision and COLLIDERS[module]:
        for source_c in COLLIDERS[module]:
            c = bpy.data.objects.new('QA_'+obj.name, source_c.data)
            COLS['Collision'].objects.link(c)
            c.location, c.rotation_euler[2], c.scale = pos, angle, (scale,)*3
            c.display_type = 'WIRE'
            c.hide_render = True
        if module.startswith('SM_Oak'):
            radius = .46*scale
        elif module.startswith('SM_Rock'):
            radius = math.hypot(1.2 if module.endswith('02') else 1, .8)*scale
        else:
            return obj
        # Conservative circumscribed footprint encloses the exact transformed collider.
        blockers.append({'id': obj.name, 'center_m': list(pos[:2]), 'radius_m': radius})
    return obj

instance('SM_Ground', (0, 0, 0), category='Ground')
instance('SM_DirtPath', (0, 0, 0), category='Ground')
tree_positions = [(-13,-13),(-8,-13),(-3,-14),(3,-14),(9,-13),
                  (-14,-7),(-10,-8),(-6,-8),(7,-9),(12,-8),
                  (-14,-1),(-10,-1),(-6,0),(9,-2),(13,-2),
                  (-13,6),(-8,7),(10,6),(14,6),(-13,12),(-7,13),(11,13)]
for i, (x,y) in enumerate(tree_positions):
    if abs(x-path_x(y)) < 4.2:
        continue
    instance(f'SM_Oak_{i%3+1:02}', (x+RNG.uniform(-.5,.5), y+RNG.uniform(-.5,.5), 0),
             RNG.random()*math.tau, RNG.uniform(.78,1.12))
for i, (x,y) in enumerate([(-7,-4),(7,-6),(-8,4),(8,10),(-11,10),(11,2),(-6.5,-12),(-10,-11)]):
    instance(f'SM_Rock_{i%2+1:02}', (x,y,0), RNG.random()*math.tau, RNG.uniform(.5,.95))
for i in range(180):
    x, y = RNG.uniform(-15.5,15.5), RNG.uniform(-15.5,15.5)
    if abs(x-path_x(y)) < 2.3:
        continue
    instance('SM_GrassClump', (x,y,.015), RNG.random()*math.tau, RNG.uniform(.7,1.3), 'Decor', False)

# Unambiguous adult-height proxy, deliberately marked QA and excluded from FBX scene instances.
ref = Mesh()
ref.cylinder((0,0,0), (0,0,1.45), .21, .21, mat=5)
ref.sphere((0,0,1.61), (.19,.19,.19), rings=5, sides=10)
ref_obj = ref.object('QA_CharacterHeight_1p8m', COLS['Reference'])
for poly in ref_obj.data.polygons:
    poly.material_index = 5
ref_obj.location = (path_x(1.5),1.5,0)
reference_bounds = [min(v.co.z for v in ref_obj.data.vertices), max(v.co.z for v in ref_obj.data.vertices)]
assert abs(reference_bounds[0]) < .00001 and abs(reference_bounds[1]-1.8) < .00001

def camera(name, location, target, ortho):
    data = bpy.data.cameras.new(name)
    obj = bpy.data.objects.new(name, data)
    COLS['Lighting'].objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z', 'Y').to_euler()
    data.type, data.ortho_scale = 'ORTHO', ortho
    data.lens = 50
    data.dof.use_dof = False
    return obj

distance = 40
cam = camera('CAM_Fixed_55deg', (distance/math.sqrt(2),distance/math.sqrt(2),
             distance*math.tan(math.radians(55))+1), (0,0,1), 32)
scene.camera = cam
sun_data = bpy.data.lights.new('SoftSun', 'SUN')
sun_data.energy, sun_data.angle = 2.2, math.radians(15)
sun = bpy.data.objects.new('SoftSun', sun_data)
COLS['Lighting'].objects.link(sun)
sun.rotation_euler = (math.radians(27), math.radians(-22), math.radians(-28))

def write_json(name, data):
    (OUT/name).write_text(json.dumps(data, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')

# The pure data contract is authoritative; Unreal handedness/import is explicitly pending.
write_json('placement.json', {
    'schema': 'runehaven.original-terrain-placement.v1', 'seed': 20261022,
    'units': 'meters', 'coordinates': 'Blender right-handed, +Z up, +X/+Y planar',
    'origin': 'center of 32m square at ground level',
    'transforms': 'p_world = translation + Rz(rotation_z_rad) * (uniform_scale * p_local)',
    'module_pivots': 'all at local (0,0,0); tree/grass foot, rock foot region, ground center',
    'unreal_import_status': 'NOT_RUN; verify FBX axis conversion before deriving engine transforms',
    'unreal_units': '100 cm per meter; do not blindly reuse radians as Unreal degrees',
    'camera': {'position_m': list(cam.location), 'rotation_xyz_rad': list(cam.rotation_euler),
               'projection':'ORTHO', 'horizontal_width_m':32, 'pitch_down_degrees':55,
               'position_azimuth_degrees':45, 'target_m':[0,0,1]},
    'instances': placements})

# Continuous centerline margin against conservative exact-collider bounds, sampled with
# a Lipschitz safety margin: |dx/dy| <= .36, steps .05m => <.054m between samples.
samples = []
for j in range(641):
    y = -16+j*.05
    x = path_x(y)
    clear = min(math.hypot(x-b['center_m'][0], y-b['center_m'][1])-b['radius_m'] for b in blockers)
    samples.append(clear)
min_clear = min(samples) - .054
assert min_clear >= 1.5, ('Road corridor narrower than 3m', min_clear)
cells = []
for iy in range(32):
    row = []
    for ix in range(32):
        x, y = -15.5+ix, -15.5+iy
        # Entire cell clearance with 0.4m actor radius, not just cell-center occupancy.
        row.append(int(all(math.hypot(x-b['center_m'][0],y-b['center_m'][1])
                           > b['radius_m'] + math.sqrt(.5) + .4 for b in blockers)))
    cells.append(row)
write_json('navigation.json', {'schema':'runehaven.original-terrain-navigation.v1',
    'source':'original geometry; not classic bit flags or official Lineage navigation',
    'origin_m':[-16,-16], 'cell_size_m':1, 'row_axis':'+Y', 'column_axis':'+X',
    'actor_radius_m':.4, 'cells':cells, 'blockers':blockers,
    'road_centerline':{'formula':'x = 2.25*sin(0.16*y)-0.8; y in [-16,16]',
                        'sample_step_m':.05, 'inter_sample_safety_m':.054,
                        'guaranteed_obstacle_clearance_radius_m':min_clear,
                        'required_clearance_radius_m':1.5},
    'boundary':'bounded art sample; entry/exit at y=-16/+16 are open, no world-wrap'})

module_stats = {}
for name, obj in MODULES.items():
    obj.data.calc_loop_triangles()
    bounds = [[min(v.co[i] for v in obj.data.vertices), max(v.co[i] for v in obj.data.vertices)] for i in range(3)]
    assert all(math.isfinite(c) for v in obj.data.vertices for c in v.co)
    assert obj.data.uv_layers.active is not None
    assert all(0 <= c <= 1 for uv in obj.data.uv_layers.active.data for c in uv.uv)
    module_stats[name] = {'triangles':len(obj.data.loop_triangles), 'bounds_m':bounds,
                          'collision':[c.name for c in COLLIDERS[name]]}
total = sum(module_stats[p['module']]['triangles'] for p in placements)
assert total < 100000, total
for name, shapes in COLLIDERS.items():
    for shape in shapes:
        bm = bmesh.new()
        bm.from_mesh(shape.data)
        assert all(e.is_manifold for e in bm.edges), shape.name
        # An explicit convexity test for every face plane, allowing numerical tolerance.
        for face in bm.faces:
            origin = face.verts[0].co
            assert max((v.co-origin).dot(face.normal) for v in bm.verts) < .0001, shape.name
        bm.free()
write_json('geometry-checks.json', {'status':'PASS', 'blender_version':bpy.app.version_string,
    'render_triangles_instanced':total, 'triangle_budget':100000,
    'modules':module_stats, 'instances':len(placements), 'texture_dimensions':list(atlas.size),
    'character_reference_z_bounds_m':reference_bounds,
    'atlas_sha256':hashlib.sha256((ASSET/'textures/T_ForestAtlas.png').read_bytes()).hexdigest(),
    'checks':['finite coordinates','UV0 in [0,1]','closed convex UCX', '3m obstacle-free road corridor',
              'render triangle budget'], 'unreal_runtime':'NOT_RUN'})

# One render module plus its UCX per FBX avoids the multi-mesh collision import ambiguity.
for name, obj in MODULES.items():
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    for shape in COLLIDERS[name]:
        shape.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.fbx(filepath=str(OUT/'fbx'/f'{name}.fbx'), use_selection=True,
        object_types={'MESH'}, global_scale=1.0, apply_unit_scale=True,
        apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Y', axis_up='Z',
        use_mesh_modifiers=True, use_triangles=True, mesh_smooth_type='FACE',
        bake_anim=False, path_mode='COPY', embed_textures=True)

# Hide source templates in viewport without hiding scene instances sharing their mesh.
COLS['Modules'].hide_viewport = True
COLS['Collision'].hide_viewport = True
atlas.pack()
scene.render.filepath = str(OUT/'forest-edge-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ForestEdge_Original.blend'))
bpy.ops.render.render(write_still=True)
print('TERRAIN_SAMPLE_PASS ' + json.dumps({'triangles':total, 'instances':len(placements),
      'min_road_radius_m':min_clear,'output':str(OUT)}))
