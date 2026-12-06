"""Fit shore wardrobe candidates around an editable, skinned Tripo body."""
from argparse import ArgumentParser
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


PALETTE = {
    "cloth": (.21, .116, .043), "trim": (.50, .36, .18),
    "binding": (.32, .20, .09), "leather": (.27, .112, .043),
    "thread": (.075, .031, .014), "brass": (.55, .31, .085),
    "teal": (.044, .16, .15), "sole": (.058, .043, .032),
    "tread": (.15, .093, .058),
    "welt": (.35, .19, .092), "lining": (.12, .066, .035),
    "panel": (.31, .151, .053), "stitch": (.57, .38, .17),
}
FINISH = {
    "cloth": (.90, 0), "trim": (.87, 0), "binding": (.74, 0), "leather": (.65, 0),
    "thread": (.92, 0), "brass": (.28, .84), "teal": (.82, 0), "sole": (.86, 0),
    "tread": (.89, 0), "welt": (.66, 0), "lining": (.94, 0),
    "panel": (.83, 0), "stitch": (.91, 0),
}


class PaintMesh:
    def __init__(self):
        self.vertices, self.faces, self.tones = [], [], []

    def face(self, indices, tone):
        self.faces.append(indices)
        self.tones.append(tone)

    def loft(self, rings, tone, close=False):
        count = len(rings[0])
        first = len(self.vertices)
        self.vertices.extend(point for ring in rings for point in ring)
        for level in range(len(rings) - 1):
            finish = tone if isinstance(tone, str) else tone[level]
            for i in range(count):
                start = first + level * count
                end = (i + 1) % count
                self.face((start + i, start + end, start + count + end, start + count + i), finish)
        if close:
            self.face(tuple(reversed(range(first, first + count))), tone)
            end = first + (len(rings)-1)*count
            self.face(tuple(range(end, end + count)), tone)

    def stroke(self, coordinates, thickness, tone):
        points = [Vector(co) for co in coordinates]
        rings = []
        for i, position in enumerate(points):
            tangent = points[min(i+1,len(points)-1)] - points[max(i-1,0)]
            rot = Vector((0, 0, 1)).rotation_difference(tangent.normalized())
            circle = [rot @ Vector((sin(i*pi/2) * thickness, cos(i*pi/2) * thickness, 0))
                      for i in range(4)]
            rings.append([position + q for q in circle])
        self.loft(rings,tone,True)

    def ribbon(self, coordinates, half_width, tone):
        first = len(self.vertices)
        for point in coordinates:
            self.vertices.extend((point-half_width, point+half_width))
        for index in range(len(coordinates)-1):
            a = first+index*2
            self.face((a, a+1, a+3, a+2), tone)

    def object(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        mesh.materials.append(material)
        paint = mesh.color_attributes.new(name="WardrobePaint", type="BYTE_COLOR", domain="CORNER")
        mesh.color_attributes.active_color = paint
        finish_uv = mesh.uv_layers.new(name="WardrobeFinish")
        finish_slots = {tone: index for index, tone in enumerate(FINISH)}
        for i, (polygon, tone) in enumerate(zip(mesh.polygons, self.tones)):
            polygon.use_smooth = len(polygon.vertices) == 4
            base = PALETTE[tone]
            for loop in polygon.loop_indices:
                v = mesh.vertices[mesh.loops[loop].vertex_index].co
                grain = 1 + .10*sin(v.x*54+v.z*24) + .06*cos(v.y*37-v.x*57+i*0.4)
                if tone == "teal":
                    grain += .12 * sin((v.x+v.y)*117 + v.z*146) * cos((v.x-v.y)*112 - v.z*127)
                paint.data[loop].color = (*[min(1.0, c * grain) for c in base], 1)
                finish_uv.uv[loop].vector = ((finish_slots[tone]+.5)/16, .5)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def shell(x, y, z, width, depth, divisions=16, toe=False):
    def point(i):
        t = 2*pi*i/divisions
        lateral = cos(t)
        fore = sin(t)
        if toe:
            lateral = (1 if lateral >= 0 else -1) * abs(lateral)**.69
            fore = (1 if fore >= 0 else -1) * abs(fore)**.75
        return x + width*lateral, y + depth*fore, z
    return [point(i) for i in range(divisions)]


def fit_surface(vertices, z, span, height):
    """Measure the nearest torso cross section without borrowing distal arm points."""
    region = [v for v in vertices if abs(v.z-z) < height*.026 and abs(v.x) < span]
    assert region, "Body has no torso cross-section"
    front = min(v.y for v in region)
    back = max(v.y for v in region)
    return min(max(abs(v.x) for v in region), span)+.026, (front+back)/2, (back-front)/2+.030


def vest(body, rig, vertices, height, clear_shoulder_armor=False, trim_back_edge=False):
    shape = PaintMesh()
    shoulder = rig.data.bones["Shoulder_L"].head_local
    skin = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    divisions = 20
    rings = []
    for step in range(7):
        ring = []
        for index in range(divisions):
            angle = 2*pi*index/divisions
            outward = Vector((cos(angle), sin(angle), 0))
            lateral = abs(outward.x)
            # The front V opening and lower sides leave room for chest and arm motion.
            if outward.y < 0:
                top = shoulder.z + .06 - .20*lateral**4 - .17*max(0, 1-lateral/.60)
            else:
                top = shoulder.z + .04 - .20*lateral**3
            if clear_shoulder_armor:
                # The plate on the left shoulder extends into the upper armhole.
                # Keep the edge below it and reserve the fabric bridge for the neck side.
                top -= .052*max(0, (outward.x-.25)/.75)
            hem = height*.50
            z = hem + (top-hem)*step/6
            width, y, depth = fit_surface(vertices, z, shoulder.x*.85, height)
            center = Vector((0, y, z))
            radius = 1 / ((outward.x/width)**2 + (outward.y/depth)**2)**.5
            reach = min(.33, radius+.045)
            hit, _, _, _ = skin.ray_cast(center + outward*reach, -outward, reach)
            if hit is not None:
                radius = max(radius, (hit-center).dot(outward)+.040)
            point = center+outward*radius
            if trim_back_edge and step >= 5:
                # Trim the upper lip without changing how the middle back fits the torso.
                end_taper = max(0, outward.y)**3*(step-4)/2
                point += Vector((0, -.012, -.018))*end_taper
            ring.append(point)
        rings.append(ring)
    shape.loft(rings, "cloth")
    if clear_shoulder_armor:
        for level in range(len(rings)-1):
            for index in (11, 12, 13, 16, 17, 18):
                shape.tones[level*divisions+index] = "panel"
    for ring, tone in ((rings[0], "trim"), (rings[-1], "binding")):
        if clear_shoulder_armor:
            edge = [p+Vector((p.x, p.y, 0)).normalized()*.004 for p in ring]
            shape.ribbon(edge+[edge[0]], Vector((0, 0, .005)), tone)
        else:
            shape.stroke(ring + [ring[0]], .0045, tone)
    for side, start_index, end_index in ((1, 18, 2), (-1, 12, 8)):
        if clear_shoulder_armor:
            start_index -= side
            end_index += side
        start, end = rings[-1][start_index], rings[-1][end_index]
        clearance = .43 if clear_shoulder_armor else .61
        center = Vector((shoulder.x*clearance*side, shoulder.y, shoulder.z-.07))
        strap = [start]
        for index in range(1, 8):
            angle = pi*index/8
            outward = Vector((0, -cos(angle), sin(angle)))
            hit, _, _, _ = skin.ray_cast(center+outward*.33, -outward, .33)
            offset = .018 if clear_shoulder_armor else .024
            point = hit+outward*offset if hit is not None else start.lerp(end, index/8)
            point.z = min(point.z, shoulder.z+(.077 if clear_shoulder_armor else .10))
            strap.append(point)
        strap.append(end)
        first = len(shape.vertices)
        for index, point in enumerate(strap):
            if clear_shoulder_armor:
                width = .021 if index in (0, len(strap)-1) else .018
            else:
                width = .028 if index in (0, len(strap)-1) else .032
            shape.vertices.extend((point+Vector((-width, 0, .001)), point+Vector((width, 0, .001))))
        for index in range(len(strap)-1):
            start_vertex = first + index*2
            tone = "teal" if index == 6 and not clear_shoulder_armor else "trim"
            shape.face((start_vertex, start_vertex+1, start_vertex+3, start_vertex+2), tone)
        if clear_shoulder_armor:
            for edge in (-1, 1):
                shape.ribbon([p+Vector((edge*.014, 0, .004)) for p in strap], Vector((.002, 0, 0)), "stitch")
        side_index = 0 if side == 1 else 10
        for lower, upper in zip(rings[1:4], rings[2:5]):
            origin = lower[side_index] + Vector((.006*side, -.024, 0))
            target = upper[side_index] + Vector((.006*side, .024, 0))
            shape.stroke([origin, target], .004, "thread")
            if clear_shoulder_armor:
                other_origin = origin+Vector((0, .048, 0))
                other_target = target-Vector((0, .048, 0))
                shape.ribbon([other_origin, other_target], Vector((0, .0035, 0)), "leather")
        # Cross the rear seams over fitted ring points so stitching follows the fabric.
        back_indices = (2, 3, 4, 5, 6, 7, 8) if side == 1 else (8, 7, 6, 5, 4, 3, 2)
        crossed = [ring[index]+Vector((0, .005, 0)) for ring, index in zip(rings, back_indices)]
        shape.stroke(crossed, .0055, "binding")
    front = [ring[15]+Vector((0, -.004, 0)) for ring in rings]
    shape.stroke(front, .005, "thread")
    if clear_shoulder_armor:
        for center_index in (14, 16):
            seam = [ring[15].lerp(ring[center_index], .23)+Vector((0, -.006, 0)) for ring in rings]
            shape.ribbon(seam, Vector((.002, 0, 0)), "stitch")
    for point in front[1:6:2]:
        if clear_shoulder_armor:
            for z in (-.004, .004):
                shape.stroke([point+Vector((x, -.009, z)) for x in (-.032, .032)], .004, "brass")
            for x in (-.031, 0, .031):
                shape.stroke([point+Vector((x, -.012, z)) for z in (-.009, .009)], .004, "brass")
        else:
            shape.stroke([point+Vector((-.031, 0, 0)), point+Vector((0, -.006, -.005)),
                          point+Vector((.031, 0, 0))], .005, "brass")
    return shape

def boot(vertices, height, side, sew_cuff=False):
    shape = PaintMesh()
    shaft = []
    base = None
    for p in (.024, .041, .075, .115, .152, .176):
        z = height*p
        area = [v for v in vertices if v.x*side > .015 and abs(v.z-z) < height*.018]
        assert area
        xmin, xmax = min(v.x for v in area), max(v.x for v in area)
        ymin, ymax = min(v.y for v in area), max(v.y for v in area)
        x,y,dx,dy = (xmin+xmax)/2, (ymin+ymax)/2, (xmax-xmin)/2+.014, (ymax-ymin)/2+.017
        if p >= .075:
            dx += .003 + .003 * sin(p*91)
            dy += .003 * cos(p*104)
        if sew_cuff and p == .176:
            # The top sampling band can include loose knee armor. Keep its
            # forward flare proportional to the height of this shaft segment.
            previous = shaft[-1]
            rise = z - previous[0][2]
            front = max(y - dy, min(point[1] for point in previous) - .65 * rise)
            back = y + dy
            y, dy = (front + back) / 2, (back - front) / 2
        shaft.append(shell(x,y,z,dx,dy,12,toe=True))
        if base is None:
            base = x,y,dx,dy
    lip = shaft[-1]
    if sew_cuff:
        # Split the tapered upper shaft at the cloth edge. Adjacent finish
        # bands share vertices and therefore deform with the same skin weights.
        lower = shaft[-2]
        fraction = 1 - .037 / (lip[0][2] - lower[0][2])
        edge = [tuple(Vector(a).lerp(Vector(b), fraction)) for a, b in zip(lower, lip, strict=True)]
        shape.loft([*shaft[:-1], edge, lip], ["leather"] * (len(shaft) - 1) + ["teal"])
    else:
        shape.loft(shaft, "leather")
    x,y,dx,dy = base
    # The master shoe's toe reaches ground level. Keep the outsole below that
    # edge so the original toe does not peek under the black sole mid-stride.
    sole_bottom = min(v.z for v in vertices if v.x*side > .015)-.0025
    shape.loft([shell(x,y,z,dx,dy,12,True) for z in (sole_bottom,.024,height*.032)], "sole", True)
    shape.loft([shell(x,y,z,dx+.002,dy+.002,12,True) for z in (height*.030,height*.034)], "welt")
    if not sew_cuff:
        shape.loft([[(x,y,z+offset) for x,y,z in lip] for offset in (-.037,-.018,-.003)], "teal")
    cuff_x = sum(v[0] for v in lip) / len(lip)
    cuff_y = sum(v[1] for v in lip) / len(lip)
    inset = [(cuff_x+(x-cuff_x)*.85, cuff_y+(y-cuff_y)*.85, z+.002) for x,y,z in lip]
    shape.loft([lip, inset], "welt")
    shape.loft([inset, [(x,y,z-.016) for x,y,z in inset]], "lining")
    buckle_x,buckle_y,buckle_z = lip[0 if side==1 else 6]
    buckle_x += side*.008
    arm = .023
    height_b = .013
    corners = [(buckle_x,buckle_y+u*arm,buckle_z-.036+v*height_b)
               for u,v in ((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))]
    shape.stroke(corners, .0045, "brass")
    shape.stroke([(buckle_x,buckle_y,buckle_z-.05),(buckle_x,buckle_y,buckle_z-.023)], .003, "brass")
    for offset in (-.55,-.29,-.03):
        zz=sole_bottom+.001
        yy=y+offset*dy
        shape.stroke([(x-dx*.65,yy+dy*.1,zz),(x,yy-dy*.07,zz),
                      (x+dx*.65,yy+dy*.1,zz)], .004, "tread")
    for offset in (.30,.57):
        zz=sole_bottom+.001
        yy=y+offset*dy
        shape.stroke([(x-dx*.6,yy,zz),(x+dx*.6,yy,zz)], .004, "tread")
    return shape


def material(include_vest_panels=False):
    mat = bpy.data.materials.new("Harbor cloth, leather and fittings")
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    pigment = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    pigment.layer_name = "WardrobePaint"
    mat.node_tree.links.new(pigment.outputs["Color"], shader.inputs["Base Color"])
    # Shared compact glTF metallic-roughness swatches retain the painted vertex colors.
    image = bpy.data.images.new("Wardrobe metallic roughness", 16, 1, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    swatches = list(FINISH.values())
    if not include_vest_panels:
        swatches = swatches[:-2]
    finish = [component for rough, metal in swatches for component in (1, rough, metal, 1)]
    image.pixels.foreach_set(finish + [1, .88, 0, 1] * (16-len(swatches)))
    image.pack()
    texture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Closest"
    split = mat.node_tree.nodes.new("ShaderNodeSeparateColor")
    mat.node_tree.links.new(texture.outputs["Color"], split.inputs["Color"])
    mat.node_tree.links.new(split.outputs["Green"], shader.inputs["Roughness"])
    mat.node_tree.links.new(split.outputs["Blue"], shader.inputs["Metallic"])
    return mat


def attach(obj, rig, kind, body=None):
    obj.parent = rig
    weights = {}
    if body is not None:
        ankle = rig.data.bones[f"Boot_{kind}"].head_local.z
        knee, foot = (body.vertex_groups.get(f"{name}_{kind}") for name in ("Knee", "Boot"))
        if foot is None or knee is None:
            raise ValueError(f"{body.name} has no {kind} ankle deform groups")
        side = 1 if kind == "L" else -1
        foot_vertices = [v for v in body.data.vertices if v.co.x*side > .015 and v.co.z < ankle+.25]
        surface = KDTree(len(foot_vertices))
        knee_weight = {}
        for vertex in foot_vertices:
            surface.insert(vertex.co, vertex.index)
            sampled = {group.group: group.weight for group in vertex.groups}
            knee_weight[vertex.index] = sampled.get(knee.index, 0)
        surface.balance()
    for v in obj.data.vertices:
        if kind == "vest":
            bones = ("Pelvis", "Torso")
            t = min(1, max(0, (v.co.z-rig.data.bones["Torso"].head_local.z)*3.5 + .44))
        else:
            bones = (f"Boot_{kind}", f"Knee_{kind}")
            # Keep the sole rigid and derive the shaft bend from the source shin.
            nearby = surface.find_n(v.co, 4)
            samples = [(knee_weight[index], 1/max(distance, .001)) for _, index, distance in nearby]
            t = sum(weight*influence for weight, influence in samples) / sum(influence for _, influence in samples)
            t *= min(1, max(0, (v.co.z-ankle*.42) / (ankle*.63)))
        for name, weight in zip(bones, (1-t,t)):
            if weight > 0:
                if name not in weights:
                    weights[name] = obj.vertex_groups.new(name=name)
                weights[name].add([v.index], weight, "REPLACE")
    mod = obj.modifiers.new("Shared Harbor skeleton", "ARMATURE")
    mod.object = rig
    if not all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in obj.data.vertices):
        raise RuntimeError(f"{obj.name} has unnormalized skin weights")


def export_selection(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
                              export_animations=False,
                              export_cameras=False, export_lights=False, export_frame_range=False,
                              export_vertex_color="ACTIVE")


def build(source, out, clear_shoulder_armor=False, trim_back_edge=False, sew_boot_cuff=False):
    assert source.is_file() and not out.exists(), "Use an existing master and a fresh output directory"
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    rig, = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    body = max((o for o in rig.children if o.type == "MESH"),key=lambda o:len(o.data.vertices))
    root = rig.parent
    vertices = [v.co.copy() for v in body.data.vertices]
    height = max(v.z for v in vertices)
    mat = material()
    vest_material = material(include_vest_panels=True) if clear_shoulder_armor else mat
    pose_mode = rig.data.pose_position
    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    gear = vest(body, rig, vertices, height, clear_shoulder_armor, trim_back_edge).object("G14_Mill_Traveler_Vest", vest_material)
    rig.data.pose_position = pose_mode
    attach(gear,rig,"vest")
    shoes=[]
    for side, sign in (("L",1),("R",-1)):
        boot_obj=boot(vertices,height,sign,sew_boot_cuff).object("G15_River_Tread_Boot_"+side,mat)
        attach(boot_obj, rig, side, body)
        shoes.append(boot_obj)
    out.mkdir(parents=True)
    collider = [root,rig] if root else [rig]
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"wardrobe-fit.blend"))
    export_selection(out/"g14-vest.glb", [*collider,gear])
    export_selection(out/"g15-boots.glb", [*collider,*shoes])


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--clear-shoulder-armor", action="store_true", help="Use medial G14 straps for armored shoulders")
    parser.add_argument("--trim-back-edge", action="store_true", help="Taper the upper G14 back rim for the barbarian")
    parser.add_argument("--sew-boot-cuff", action="store_true", help="Share the G15 cloth edge with the tapered shaft")
    options = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    build(options.source.resolve(), options.output.resolve(), options.clear_shoulder_armor,
          options.trim_back_edge, options.sew_boot_cuff)
