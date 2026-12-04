"""Refine the original Runehaven dummy in place after loading its Blender file."""

from math import cos, copysign, pi, sin, tau

import bpy
from mathutils import Vector


def finish_mesh(obj, vertices, faces, materials, uv_coords=None):
    data = obj.data if not obj.data.vertices else bpy.data.meshes.new(obj.name)
    data.from_pydata(vertices, [], faces)
    data.update()
    for material in materials:
        data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = True
    if uv_coords is not None:
        uv = data.uv_layers.new(name="UV_Atlas")
        for loop in data.loops:
            uv.data[loop.index].uv = uv_coords[loop.vertex_index]
    obj.data = data
    return data


def detail(name, parent):
    obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    parent.users_collection[0].objects.link(obj)
    obj.parent = parent
    return obj


def pigment(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = 0.83
    return mat


def soften_timber(obj, width):
    bevel = obj.modifiers.new("Hand-rounded edges", "BEVEL")
    bevel.width = width
    bevel.segments = 3
    bevel.angle_limit = 0.30
    bevel.harden_normals = True
    for face in obj.data.polygons:
        face.use_smooth = True
    normal = obj.modifiers.new("Broad timber faces", "WEIGHTED_NORMAL")
    normal.weight = 25 if obj.name == "SM_Post" else 50


def rounded_square(angle):
    return tuple(copysign(abs(value) ** 0.64, value) for value in (cos(angle), sin(angle)))


def cushion(obj, profile, mats):
    segments = 48
    vertices = []
    for depth, radius, _ in profile:
        for step in range(segments):
            angle = tau * step / segments
            x, z = rounded_square(angle)
            vertices.append((radius * x, depth + 0.0015 * sin(5 * angle), radius * z))
    faces = [tuple(reversed(range(segments)))]
    for row in range(len(profile) - 1):
        start = segments * row
        for step in range(segments):
            a = start + step
            b = start + (step + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    faces.append(tuple(range(len(vertices) - segments, len(vertices))))
    # The print stays centered on the pillow as the cloth curves into its welt.
    texcoords = [(0.75 + 1.15 * x, 0.75 + 1.15 * z) for x, _, z in vertices]
    if obj.name == "SM_Target_Backboard":
        texcoords = [(0.24 + x, 0.18 + 1.6 * (z + 0.20)) for x, _, z in vertices]
    mesh = finish_mesh(obj, vertices, faces, mats, texcoords)
    for face in mesh.polygons[1:-1]:
        face.material_index = profile[(face.index - 1) // segments][2]
    mesh.polygons[0].material_index = profile[0][2]
    mesh.polygons[-1].material_index = profile[-1][2]


def tubes(obj, paths, axis, mat, sides):
    vertices, faces, uv = [], [], []
    axis = Vector(axis)
    for path in paths:
        start = len(vertices)
        for i, (point, width) in enumerate(path):
            point = Vector(point)
            tangent = Vector(path[min(i + 1, len(path) - 1)][0]) - Vector(path[max(i - 1, 0)][0])
            outward = tangent.cross(axis).normalized()
            up = tangent.normalized().cross(outward)
            for side in range(sides):
                theta = tau * side / sides
                vertices.append(point + width * (cos(theta) * outward + sin(theta) * up))
                uv.append((0.53 + 0.42 * side / sides, 0.03 + 0.44 * i / (len(path) - 1)))
                if i:
                    a = start + (i - 1) * sides + side
                    b = start + (i - 1) * sides + (side + 1) % sides
                    faces.append((a, b, b + sides, a + sides))
        faces.append(tuple(reversed(range(start, start + sides))))
        faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    finish_mesh(obj, vertices, faces, [mat], uv)


def wrap_rope(obj, atlas, horizontal, radius, start_angle):
    path = []
    for step in range(97):
        t = step / 96
        theta = start_angle + 2.75 * tau * t
        along = 0.068 * (t - 0.5) + 0.002 * sin(theta)
        ring = radius + 0.002 * cos(theta + 0.8) + 0.002 * sin(pi * t)
        u, v = rounded_square(theta) if horizontal else (cos(theta), sin(theta))
        point = (along, ring * u, ring * v) if horizontal else (ring * u, ring * v, along)
        width = 0.011 * (0.55 + 0.45 * min(1, 16 * t, 16 * (1 - t)))
        path.append((point, width))
    tubes(obj, [path], (1, 0, 0) if horizontal else (0, 0, 1), atlas, 8)


def refine_dummy(collection):
    objects = collection.all_objects
    atlas = bpy.data.materials["MAT_RunehavenAtlas"]
    welt = pigment("Saddle-brown target binding", (0.21, 0.118, 0.062))
    thread = pigment("Flax stitching", (0.62, 0.42, 0.22))
    end_grain = pigment("Weathered oak dowels", (0.135, 0.074, 0.034))
    for name, width in (("SM_Base_Crossfoot", 0.017), ("SM_Crossbar", 0.019),
                        ("SM_Post", 0.008), ("SM_Brace_L", 0.010), ("SM_Brace_R", 0.010)):
        soften_timber(objects[name], width)
    for name, horizontal, radius, phase in (
        ("SM_Rope_Arm_L", True, 0.077, 0.6), ("SM_Rope_Arm_R", True, 0.077, 1.6),
        ("SM_Rope_Post_0", False, 0.089, 0.5), ("SM_Rope_Post_1", False, 0.081, 2.4),
    ):
        wrap_rope(objects[name], atlas, horizontal, radius, phase)

    arm_pegs = [[((x, y, z), radius) for y, radius in ((-0.068, 0.017), (-0.074, 0.017),
                 (-0.078, 0.013), (-0.080, 0.006))] for x, z in ((-0.37, 0.013), (0.37, -0.009))]
    tubes(detail("SM_Crossbar_Dowels", objects["SM_Crossbar"]), arm_pegs, (0, 0, 1), end_grain, 10)
    foot_pegs = [[((x, y, z), radius) for z, radius in ((0.119, 0.018), (0.123, 0.018),
                  (0.126, 0.012), (0.127, 0.006))] for x, y in ((-0.29, 0.0), (0.29, 0.0), (0.0, -0.218))]
    tubes(detail("SM_Crossfoot_Dowels", objects["SM_Base_Crossfoot"]), foot_pegs, (0, 1, 0), end_grain, 10)

    target = objects["SM_Cloth_Target"]
    board = detail("SM_Target_Backboard", target)
    cushion(board, ((0.080, 0.160, 0), (0.064, 0.187, 0), (0.043, 0.203, 0),
                    (-0.019, 0.204, 0), (-0.035, 0.194, 0), (-0.036, 0.156, 0)), [atlas])
    cushion(target, ((-0.025, 0.182, 1), (-0.040, 0.195, 1), (-0.054, 0.195, 1),
                     (-0.062, 0.182, 0), (-0.072, 0.155, 0), (-0.080, 0.094, 0),
                     (-0.082, 0.040, 0)), [atlas, welt])

    stitches = []
    for i in range(36):
        path = []
        for shift in (0.0, 0.24, 0.48):
            theta = tau * (i + shift) / 36
            x, z = rounded_square(theta)
            depth = -0.060 + 0.0015 * sin(5 * theta)
            path.append(((0.189 * x, depth, 0.189 * z), 0.0018 if shift == 0.24 else 0.00135))
        stitches.append(path)
    tubes(detail("SM_Target_Hem_Stitches", target), stitches, (0, 1, 0), thread, 5)
