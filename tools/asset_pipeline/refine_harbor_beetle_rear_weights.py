"""Transfer contamination from the beetle's rear toe pads to their own leg."""

import argparse
from hashlib import file_digest
from heapq import heappop, heappush
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_creature import export
from refine_harbor_beetle_run import retime_run


SOURCE_SHA = "d4bc02a9a5617c6b383019f3a6d6bf30acc2d4c097f96eec9f4a9a9ea71a4a16"
TIP_DISTANCE = .047
BLEND_DISTANCE = .135


def toe_distances(mesh, direction, neighbors):
    points = mesh.vertices
    region = {p.index for p in points if direction * p.co.x > .36 and p.co.y > .45 and p.co.z < .166}
    distances = {i: 0.0 for i in region if points[i].co.z < .037 and points[i].co.y > .60}
    if not 4 <= len(distances) <= 30:
        raise ValueError(f"Could not identify the rear toe's contact pad: {sorted(distances)}")
    queue = [(0, i) for i in sorted(distances)]
    while queue:
        distance, i = heappop(queue)
        if distance != distances[i]:
            continue
        for j in neighbors[i]:
            if j not in region:
                continue
            route = distance + (points[i].co - points[j].co).length
            if route < min(BLEND_DISTANCE, distances.get(j, BLEND_DISTANCE)):
                distances[j] = route
                heappush(queue, (route, j))
    return distances


def repair_rear_toes(obj):
    mesh = obj.data
    neighbors = [set() for _ in mesh.vertices]
    for edge in mesh.edges:
        first, second = edge.vertices
        neighbors[first].add(second)
        neighbors[second].add(first)
    for direction, side in ((-1, "L"), (1, "R")):
        foot = obj.vertex_groups[f"tarsus_3_{side}"].index
        shin = obj.vertex_groups[f"shin_3_{side}"].index
        repaired = toe_distances(mesh, direction, neighbors)
        if not 15 <= len(repaired) <= 150:
            raise ValueError(f"Toe repair selected {len(repaired)} vertices on side {side}")
        for i, distance in sorted(repaired.items()):
            old = {group.group: group.weight for group in mesh.vertices[i].groups}
            ramp = min(1, (BLEND_DISTANCE - distance) / (BLEND_DISTANCE - TIP_DISTANCE))
            influence = ramp * ramp * (3 - 2 * ramp)
            weights = {group: weight * (1 - influence) for group, weight in old.items()}
            weights[foot] = weights.get(foot, 0) + .92 * influence
            weights[shin] = weights.get(shin, 0) + .08 * influence
            strongest = sorted(weights, key=weights.get, reverse=True)[:3]
            total = sum(weights[group] for group in strongest)
            for group in old:
                obj.vertex_groups[group].remove([i])
            for group in strongest:
                if weights[group] > 0:
                    obj.vertex_groups[group].add([i], weights[group] / total, "REPLACE")
            assert abs(sum(group.weight for group in mesh.vertices[i].groups) - 1) < .0001
        print(f"Rear {side}: {len(repaired)} vertices with graph-distance blending")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    with args.source.open("rb") as source:
        if file_digest(source, "sha256").hexdigest() != SOURCE_SHA:
            raise ValueError("Supply the 3a0d7cfe candidate's editable Blender source")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    root = bpy.data.objects["MillstoneBeetle"]
    repair_rear_toes(bpy.data.objects["Tripo_Surface"])
    export(root, output)
    retime_run(output / "creature.glb")


if __name__ == "__main__":
    main()
