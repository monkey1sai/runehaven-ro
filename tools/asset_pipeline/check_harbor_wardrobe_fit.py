"""Compare body/garment triangle intersections along each Harbor animation in Blender."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def run_toe_coverage(scene, body, rig, garments):
    """Measure visible original shoe vertices in each foot's animated coordinate frame."""
    run = rig.animation_data.nla_tracks["Run"]
    for track in rig.animation_data.nla_tracks:
        track.mute = track != run
    strip, = run.strips
    quarter = strip.frame_start + .25*(strip.frame_end-strip.frame_start)
    frames = [(int(quarter), quarter % 1)]
    frames.extend((frame, 0) for frame in range(round(strip.frame_start), round(strip.frame_end)+1))
    shoe_top = max(vertex.co.z for vertex in body.data.vertices)*.06
    ray_entry = Vector((0, -.30, 0))
    ray_direction = Vector((0, 1, 0))
    coverage = {}
    for side, sign in (("L", 1), ("R", -1)):
        boot, = [obj for obj in garments if obj.name.startswith("G15_") and obj.name.endswith(side)]
        shoe = [v for v in body.data.vertices if v.co.x*sign > .015 and v.co.z <= shoe_top]
        y_min, y_max = min(v.co.y for v in shoe), max(v.co.y for v in shoe)
        toes = [v.index for v in shoe if v.co.y < y_min+.29*(y_max-y_min)]
        rest_inverse = rig.data.bones[f"Boot_{side}"].matrix_local.inverted()
        exposed = []
        for frame, subframe in frames:
            scene.frame_set(frame, subframe=subframe)
            depsgraph = bpy.context.evaluated_depsgraph_get()
            pose_to_rest = (rig.pose.bones[f"Boot_{side}"].matrix @ rest_inverse).inverted()
            original = body.evaluated_get(depsgraph).data.vertices
            shell = boot.evaluated_get(depsgraph).data
            shell.calc_loop_triangles()
            outline = BVHTree.FromPolygons([pose_to_rest@v.co for v in shell.vertices],
                                          [tri.vertices for tri in shell.loop_triangles], all_triangles=True)
            origins = [pose_to_rest@original[index].co+ray_entry for index in toes]
            exposed.append(sum(outline.ray_cast(origin, ray_direction, .302)[0] is None for origin in origins))
        coverage[side] = {"sampledToeVertices": len(toes), "exposedAtRunQuarter": exposed[0],
                          "mostExposedDuringRun": max(exposed), "sampledRunFrames": len(frames)-1}
    return coverage


def sample_fit(path):
    bpy.ops.wm.open_mainfile(filepath=str(path.resolve()))
    scene = bpy.context.scene
    rig, = [obj for obj in scene.objects if obj.type == "ARMATURE"]
    garments = [obj for obj in rig.children if obj.name.startswith(("G14_", "G15_"))]
    if len(garments) != 3:
        raise ValueError(f"Expected one vest and two boots in {path}")
    body = max((obj for obj in rig.children if obj.type == "MESH" and obj not in garments),
               key=lambda obj: len(obj.data.vertices))
    sections = {obj.name: [] for obj in garments}
    threshold = rig.data.bones["Shoulder_L"].head_local.z - .10
    frames = 0
    tracks = rig.animation_data.nla_tracks
    for track in tracks:
        for other in tracks:
            other.mute = other != track
        stats = {obj.name: {"clip": track.name, "intersections": 0, "upperTorsoIntersections": 0,
                           "maxPerFrame": 0, "maxFrame": 0, "minimumZ_m": float("inf")} for obj in garments}
        strip, = track.strips
        start, end = round(strip.frame_start), round(strip.frame_end)
        for frame in range(start, end+1):
            scene.frame_set(frame)
            frames += 1
            depsgraph = bpy.context.evaluated_depsgraph_get()
            body_tree = BVHTree.FromObject(body, depsgraph)
            for obj in garments:
                row = stats[obj.name]
                overlap = body_tree.overlap(BVHTree.FromObject(obj, depsgraph))
                hit_faces = {garment_face for _, garment_face in overlap}
                row["intersections"] += len(hit_faces)
                row["upperTorsoIntersections"] += sum(
                    any(obj.data.vertices[index].co.z > threshold for index in obj.data.polygons[face].vertices)
                    for face in hit_faces)
                if len(hit_faces) > row["maxPerFrame"]:
                    row["maxPerFrame"] = len(hit_faces)
                    row["maxFrame"] = frame
                minimum = min(vertex.co.z for vertex in obj.evaluated_get(depsgraph).data.vertices)
                row["minimumZ_m"] = round(min(row["minimumZ_m"], minimum), 6)
        for name, row in stats.items():
            sections[name].append(row)
    if {track.name for track in tracks} != {"Idle", "Run", "Action", "Hit"}:
        raise ValueError(f"Missing standard animation in {path}")
    return {"blendSha256": sha256(path.read_bytes()).hexdigest(), "sampledFrames": frames, "parts": sections,
            "runToeCoverage": run_toe_coverage(scene, body, rig, garments)}


def main():
    parser = ArgumentParser()
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    report = {"blender": bpy.app.version_string, "method": "Intersecting garment polygons per authored frame"}
    for hero in ("assassin", "barbarian", "druid", "necromancer", "paladin"):
        report[hero] = {stage: sample_fit(folder / hero / "wardrobe-fit.blend")
                        for stage, folder in (("baseline", args.baseline), ("candidate", args.candidate))}
    with args.output.open("x", encoding="utf-8") as output:
        output.write(json.dumps(report, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
