"""Repaint the existing mill meshes in a local landmark material study."""

from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from random import Random
from struct import Struct, pack
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor import RUNTIME, SOURCE, material
from validate_glb_asset import COMPONENTS, local_matrix, read_glb

ROOT = SOURCE / "pilot" / "mill-material-study"
PIGMENT = "Mill painted pigment"
VARY = Random(76113)
WOOD_DARK = "Tarred oak framing"
WOOD_LIGHT = "Honey cedar"
SHAKES = ("Verdigris-blue shakes", "Deep green shakes")
TARGETS = ("Mill_HalfTimber", "Mill_Shakes", "Mill_Paddles")


def landmark_signature():
    """Check the pivot, source geometry, hierarchy and object transforms without material data."""
    digest = sha256()
    for obj in sorted(bpy.context.scene.objects, key=lambda entry: entry.name):
        digest.update((obj.name + '\0' + (obj.parent.name if obj.parent else '')).encode())
        for row in obj.matrix_local:
            digest.update(pack('<4f', *row))
        if obj.type == 'MESH':
            for vert in obj.data.vertices:
                digest.update(pack('<3f', *vert.co))
            for face in obj.data.polygons:
                digest.update(pack('<I', len(face.vertices)))
                digest.update(pack('<' + 'I' * len(face.vertices), *face.vertices))
    return digest.hexdigest()


def inspect_export(path):
    """Compare indexed triangle surfaces independently of UV/material vertex duplication."""
    raw = path.read_bytes()
    doc, binary = read_glb(raw)

    def values(index, length):
        info = doc['accessors'][index]
        view = doc['bufferViews'][info['bufferView']]
        component = Struct('<' + COMPONENTS[info['componentType']] * length)
        base = view.get('byteOffset', 0) + info.get('byteOffset', 0)
        stride = view.get('byteStride', component.size)
        return [component.unpack_from(binary, base + stride * i) for i in range(info['count'])]

    surfaces = {}
    counts = {}
    hierarchy = {}
    for node in doc['nodes']:
        name = node['name']
        hierarchy[name] = (tuple(round(n, 6) for n in local_matrix(node)),
                           tuple(sorted(doc['nodes'][i]['name'] for i in node.get('children', []))))
        if 'mesh' not in node:
            continue
        triangles = []
        for primitive in doc['meshes'][node['mesh']]['primitives']:
            p = [tuple(round(v, 6) for v in q) for q in values(primitive['attributes']['POSITION'], 3)]
            vertices = [p[i] for i, in values(primitive['indices'], 1)]
            triangles.extend(tuple(sorted(vertices[i:i+3])) for i in range(0, len(vertices), 3))
        surfaces[name] = tuple(sorted(triangles))
        counts[name] = len(triangles)
    for image in doc.get('images', []):
        assert 'bufferView' in image and 'uri' not in image, image.get('name')
    return surfaces, hierarchy, counts, sha256(raw).hexdigest()


def period_noise(seed, horizontal, vertical):
    size = 256
    fx = np.fft.fftfreq(size) * size / horizontal
    fy = np.fft.fftfreq(size) * size / vertical
    spectrum = np.fft.fft2(np.random.default_rng(seed).normal(size=(size, size)))
    field = np.fft.ifft2(spectrum * np.exp(-.5 * (fx[None, :]**2 + fy[:, None]**2))).real
    return np.tanh((field - field.mean()) / field.std())


def painted_texture(name, color, roughness, wood):
    if wood:
        # Broad elongated color patches with a faint, interrupted grain painted in albedo.
        broad = period_noise(65, 3.1, 1.2)
        strokes = period_noise(79, 8.5, 2.9)
        narrow = period_noise(132, 22, 7)
        value = 1 + .109 * broad + .072 * strokes + .023 * narrow
        warmth = broad * .037 + strokes * .017
    else:
        broad = period_noise(144, 2.5, 3.5)
        strokes = period_noise(159, 7, 9)
        value = 1 + .075 * broad + .021 * strokes
        warmth = .022 * strokes
    image = bpy.data.images.new(name + ' | painted albedo', width=256, height=256, alpha=False)
    pixels = np.ones((256, 256, 4), dtype=np.float32)
    for channel, base in enumerate(color):
        linear = np.clip(base * (value + (1, .13, -.86)[channel] * warmth), 0, 1)
        pixels[:, :, channel] = np.where(linear <= .0031308, linear * 12.92, 1.055 * linear**(1/2.4) - .055)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    out = material(name, color, roughness)
    nodes, links = out.node_tree.nodes, out.node_tree.links
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    vertex = nodes.new('ShaderNodeVertexColor')
    vertex.layer_name = PIGMENT
    mix = nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.clamp_result = False
    mix.inputs[0].default_value = 1
    links.new(tex.outputs['Color'], mix.inputs[6])
    links.new(vertex.outputs['Color'], mix.inputs[7])
    links.new(mix.outputs[2], nodes.get('Principled BSDF').inputs['Base Color'])
    tex.location = (-630, 270)
    vertex.location = (-630, 60)
    mix.location = (-325, 270)
    return out


def ingredients(mesh):
    """Recover independent authored timber, shake and wheel pieces from the joined source mesh."""
    graph = defaultdict(list)
    for a, b in (edge.vertices for edge in mesh.edges):
        graph[a].append(b)
        graph[b].append(a)
    component = {}
    for start in range(len(mesh.vertices)):
        if start in component:
            continue
        component[start] = start
        pending = [start]
        while pending:
            for neighbor in graph[pending.pop()]:
                if neighbor not in component:
                    component[neighbor] = start
                    pending.append(neighbor)
    faces = defaultdict(list)
    for face in mesh.polygons:
        faces[component[face.vertices[0]]].append(face)
    return faces.values()


def paint_mesh(obj, replacements):
    data = obj.data
    uv = data.uv_layers.active
    pigment = data.color_attributes.new(name=PIGMENT, type='FLOAT_COLOR', domain='CORNER')
    data.color_attributes.active_color = pigment
    for entry in pigment.data:
        entry.color = (1, 1, 1, 1)
    slots = {i: mat.name for i, mat in enumerate(data.materials) if mat.name in replacements}
    for part in ingredients(data):
        if part[0].material_index not in slots:
            continue
        assert all(face.material_index == part[0].material_index for face in part)
        key = slots[part[0].material_index]
        coords = np.array([tuple(data.vertices[i].co) for i in sorted({i for face in part for i in face.vertices})])
        center = coords.mean(axis=0)
        centered = coords - center
        _, axes = np.linalg.eigh(centered.T @ centered)
        along = Vector(axes[:, -1])
        across = Vector(axes[:, -2])
        phase_u, phase_v = VARY.random(), VARY.random()
        grade = VARY.uniform(0.73, 1)
        warm = VARY.uniform(-0.065, .064)
        long_size = max(.63, np.ptp(centered @ axes[:, -1]) * 1.05)
        wide_size = max(.23, np.ptp(centered @ axes[:, -2]) * 1.19)
        for face in part:
            cross = face.normal.cross(along)
            if cross.length < .33:
                cross = across
            cross.normalize()
            # Gently brighten the actual bevels; keep unlit faces softly mottled.
            edge_pigment = .065 if len(face.vertices) <= 4 and face.area < .015 else 0
            for loop in face.loop_indices:
                pos = data.vertices[data.loops[loop].vertex_index].co - Vector(center)
                uv.data[loop].uv = (phase_u + pos.dot(cross) / wide_size, phase_v + pos.dot(along) / long_size)
                value = grade + edge_pigment
                pigment.data[loop].color = (min(1, value + warm), min(1, value), min(1, value - .53 * warm), 1)
    for index, original in slots.items():
        data.materials[index] = replacements[original]


def main():
    sample = 'wood-sample' in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else False
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE / 'route-landmarks.blend'))
    before = landmark_signature()
    dark = painted_texture('Mill | tarred oak', (.185, .098, .053), .81, True)
    colors = {WOOD_DARK: dark}
    if not sample:
        colors[WOOD_LIGHT] = painted_texture('Mill | weathered cedar', (.45, .265, .125), .70, True)
        colors[SHAKES[0]] = painted_texture('Mill | blue-green shakes', (.079, .202, .213), .85, False)
        colors[SHAKES[1]] = painted_texture('Mill | mottled dark shakes', (.071, .170, .178), .88, False)
    for name in TARGETS:
        paint_mesh(bpy.data.objects[name], colors)
    assert landmark_signature() == before
    print(f'UNCHANGED landmark geometry, pivots and hierarchy {before}')
    if sample:
        output = Path(__file__).resolve().parents[2] / 'tmp'
        name = 'mill-wood-sample'
    else:
        output = ROOT
        name = 'mill-material-study'
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    if not sample:
        assert bpy.ops.wm.save_as_mainfile(filepath=str(output / (name + '.blend')), compress=True) == {'FINISHED'}
    bpy.ops.object.select_all(action='SELECT')
    exported = output / (name + '.glb')
    assert bpy.ops.export_scene.gltf(filepath=str(exported), export_format='GLB', use_selection=True,
                                    export_yup=True, export_apply=True, export_cameras=False, export_lights=False) == {'FINISHED'}
    original_surfaces, original_hierarchy, counts, reference_digest = inspect_export(RUNTIME / 'route-landmarks.glb')
    surfaces, hierarchy, _, digest = inspect_export(exported)
    assert hierarchy == original_hierarchy, 'runtime landmark hierarchy or transforms changed'
    assert surfaces == original_surfaces, 'runtime triangle surfaces changed'
    info = {'source_blend_geometry': before, 'reference_sha256': reference_digest, 'candidate_sha256': digest,
            'same_triangles_and_transforms': True, 'triangles_by_node': counts, 'total_triangles': sum(counts.values())}
    print(json.dumps(info))
    if not sample:
        (output / 'geometry-comparison.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
