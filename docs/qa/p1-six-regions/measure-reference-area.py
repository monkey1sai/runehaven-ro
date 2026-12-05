"""Read a few version-locked reference map tiles and print aggregate QA metrics."""
import argparse
from collections import Counter, deque
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
import struct
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

import numpy as np
import shapely
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union


REV = "cefe45546e001f7745022479912dd140861a3647"
BASE = f"https://raw.githubusercontent.com/Elwynsiaa/data/{REV}/"
TILE_SIZE = 533.3333333333334
ZONE_IDS = {12, 40, 44}
GOLDSHIRE = (-9448.55, 68.236, 56.3225)
HARBOR_TRAVELER_HEIGHT = 1.639513969
HARBOR_WALKABLE_UPPER = 107190.25


def read_file(path, manifest):
    for attempt in range(3):
        try:
            with urlopen(BASE + path, timeout=25) as response:
                content = response.read()
            break
        except HTTPError as error:
            if error.code == 404 or attempt == 2:
                raise
        except (TimeoutError, URLError):
            if attempt == 2:
                raise
    manifest[path] = {"bytes": len(content), "sha256": hashlib.sha256(content).hexdigest()}
    return content


def read_dbc(path, manifest):
    content = read_file(f"dbc/{path}.dbc", manifest)
    signature, records, fields, row_bytes, string_bytes = struct.unpack_from("<4s4I", content)
    assert signature == b"WDBC" and row_bytes == fields * 4
    assert len(content) == 20 + records * row_bytes + string_bytes
    offset = 20 + records * row_bytes
    integers = struct.iter_unpack(f"<{fields}I", content[20:offset])
    floats = struct.iter_unpack(f"<{fields}f", content[20:offset])
    return {r[0]: (r, f) for r, f in zip(integers, floats)}, content[offset:]


def area_mask(i, j, area_rows, manifest, exclude_liquid_chunks=False):
    content = read_file(f"maps/000{i:02d}{j:02d}.map", manifest)
    signature, version, build, offset, size = struct.unpack_from("<4s4I", content)
    assert (signature, version, build) == (b"MAPS", 9, 12340)
    signature, flags, default_area = struct.unpack_from("<4s2H", content, offset)
    assert signature == b"AREA" and flags in (0, 1)
    assert size == (8 if flags else 520)
    areas = (default_area,) * 256 if flags else struct.unpack_from("<256H", content, offset + 8)
    liquid_offset, liquid_size = struct.unpack_from("<2I", content, 28)
    wet_chunks = set()
    if exclude_liquid_chunks and liquid_size:
        magic, liquid_flags, default_liquid_flags, _, x_off, y_off, width, height, _ = struct.unpack_from("<4sBBH4Bf", content, liquid_offset)
        assert magic == b"MLIQ"
        chunk_types = (default_liquid_flags,) * 256 if liquid_flags & 1 else tuple(content[liquid_offset + 528:liquid_offset + 784])
        for chunk in range(256):
            dx, dy = divmod(chunk, 16)
            overlaps_rectangle = dx * 8 < y_off + height and (dx + 1) * 8 > y_off and dy * 8 < x_off + width and (dy + 1) * 8 > x_off
            if chunk_types[chunk] and overlaps_rectangle:
                wet_chunks.add(chunk)

    def parent(area):
        if area in ZONE_IDS:
            return area
        row = area_rows.get(area)
        return row[0][2] if row and row[0][1] == 0 else None

    by_zone = {}
    dry_by_zone = {}
    for zone_id in ZONE_IDS:
        chunks = []
        dry_chunks = []
        for chunk, area in enumerate(areas):
            if parent(area) != zone_id:
                continue
            dx, dy = divmod(chunk, 16)
            x_hi = (32 - i - dx / 16) * TILE_SIZE
            y_hi = (32 - j - dy / 16) * TILE_SIZE
            square = box(x_hi - TILE_SIZE / 16, y_hi - TILE_SIZE / 16, x_hi, y_hi)
            chunks.append(square)
            if chunk not in wet_chunks:
                dry_chunks.append(square)
        by_zone[zone_id] = unary_union(chunks)
        dry_by_zone[zone_id] = unary_union(dry_chunks)
    return by_zone, Counter(areas), dry_by_zone


def read_tile(i, j, manifest):
    content = read_file(f"mmaps/000{i:02d}{j:02d}.mmtile", manifest)
    magic, detour_version, mmap_version, size, liquid_flag = struct.unpack_from("<4s4I", content)
    assert (magic, detour_version, mmap_version) == (b"PAMM", 7, 16) and liquid_flag in (0, 1), (i, j, magic, detour_version, mmap_version, liquid_flag)
    assert len(content) == size + 20, (i, j, len(content), size)
    header = struct.unpack_from("<4s14I10f", content, 20)
    tag, version, tile_x, tile_y, layer = header[:5]
    assert (tag, version, layer) == (b"VAND", 7, 0), (i, j, tag, version, layer)
    polys, verts, links, details, detail_verts, detail_tris, bv_nodes, offmesh, first_offmesh = header[6:15]
    assert details == first_offmesh and first_offmesh + offmesh == polys, (i, j, details, first_offmesh, offmesh, polys)
    # This archive stores 64-bit dtPolyRef, giving each serialized dtLink 16 bytes.
    poly_start = 120 + 12 * verts
    detail_start = poly_start + 32 * polys + 16 * links
    tri_start = detail_start + 12 * details + 12 * detail_verts
    assert tri_start + 4 * detail_tris + 16 * bv_nodes + 36 * offmesh == len(content), (i, j, "serialized size", header)
    coords = list(struct.iter_unpack("<3f", content[120:poly_start]))
    # Detour X,Y,Z corresponds to game Y,Z,X.
    coords = [(z, x, y) for x, y, z in coords]
    # Verify coordinate orientation and filename-to-world-grid convention.
    low_x, low_y = (31 - i) * TILE_SIZE, (31 - j) * TILE_SIZE
    rows = list(struct.iter_unpack("<I6H6HHBB", content[poly_start:poly_start + 32 * polys]))
    assert all(3 <= row[-2] <= 6 for row in rows[:first_offmesh]), (i, j, "polygon vertex count")
    normal_verts = {idx for row in rows[:first_offmesh] for idx in row[1:1 + row[-2]]}
    deviations = [coords[idx] for idx in normal_verts if not
                  (low_x - .015 <= coords[idx][0] <= low_x + TILE_SIZE + .015 and
                   low_y - .015 <= coords[idx][1] <= low_y + TILE_SIZE + .015)]
    assert not deviations, (i, j, "non-offmesh vertex outside tile", deviations[:5], [low_x, low_y])
    ground = {idx for idx, row in enumerate(rows[:first_offmesh]) if row[-3] == 1 and row[-1] == 1}
    point = Point(*GOLDSHIRE[:2])
    shapes = {}
    neighbors = {}
    anchors = []
    portals = {}
    rejected = []
    for idx in ground:
        row = rows[idx]
        count = row[-2]
        coordinates = [coords[k] for k in row[1:1 + count]]
        shape = Polygon([(x, y) for x, y, _ in coordinates])
        if not shape.is_valid or shape.area <= 0:
            rejected.append(idx)
            continue
        shapes[idx] = shape
        neighbors[idx] = {link - 1 for link in row[7:7 + count] if link and not (link & 0x8000) and link - 1 in ground}
        if shapes[idx].covers(point):
            anchors.append((abs(sum(z for _, _, z in coordinates) / count - GOLDSHIRE[2]), idx))
        for k, link in enumerate(row[7:7 + count]):
            if link & 0x8000:
                portals.setdefault(link & 0xFF, []).append((idx, coordinates[k], coordinates[(k + 1) % count]))
    for close in neighbors.values():
        close.difference_update(rejected)
    nonreciprocal = [(idx, other) for idx, close in neighbors.items() for other in close if idx not in neighbors[other]]
    for idx, other in nonreciprocal:
        neighbors[idx].remove(other)
    quality = {
        "detour_xy": [tile_x, tile_y], "polygons": polys, "ground_polygons": len(ground),
        "walkable_height_radius_climb": header[15:18],
        "bounds_detour": header[18:24], "goldshire_candidates": sorted(anchors),
        "rejected_polygons": rejected, "nonreciprocal_link_count": len(nonreciprocal),
        "flags_area_histogram": {f"{flag}/{area}": count for (flag, area), count in Counter((r[-3], r[-1]) for r in rows).items()},
    }
    return shapes, neighbors, quality, portals


def component(neighbors, start):
    seen = {start}
    queue = deque(seen)
    while queue:
        key = queue.popleft()
        for other in neighbors[key] - seen:
            seen.add(other)
            queue.append(other)
    return seen


def crossing_links(left, left_side, right, right_side, strict):
    # Portal normals are Detour X (game Y) on sides 0/4, or Detour Z (game X)
    # on sides 2/6. Keep a strict subset of links with overlapping edges at
    # the same height and facing opposite across a shared tile boundary.
    normal_axis = 1 if left_side in (0, 4) else 0
    along = 1 - normal_axis

    def height_at(a, b, position):
        return a[2] + (b[2] - a[2]) * (position - a[along]) / (b[along] - a[along])

    for source, a, b in left[3].get(left_side, []):
        for target, c, d in right[3].get(right_side, []):
            if max(abs(a[normal_axis] - c[normal_axis]), abs(b[normal_axis] - d[normal_axis])) > (.009 if strict else .01):
                continue
            lo = max(min(a[along], b[along]), min(c[along], d[along])) + .01
            hi = min(max(a[along], b[along]), max(c[along], d[along])) - .01
            if hi - lo < (.04 if strict else .0001):
                continue
            threshold = .06 if strict else 2 * min(left[2]["walkable_height_radius_climb"][2], right[2]["walkable_height_radius_climb"][2])
            low_delta = height_at(a, b, lo) - height_at(c, d, lo)
            high_delta = height_at(a, b, hi) - height_at(c, d, hi)
            if strict and max(abs(low_delta), abs(high_delta)) > threshold:
                continue
            if not strict and low_delta * high_delta >= 0 and min(abs(low_delta), abs(high_delta)) > threshold:
                continue
            yield source, target


def candidate_tiles(manifest):
    world_areas, _ = read_dbc("WorldMapArea", manifest)
    tiles = set()
    for row, floats in world_areas.values():
        if row[1] != 0 or row[2] not in ZONE_IDS:
            continue
        y_hi, y_lo, x_hi, x_lo = floats[4:8]
        assert x_hi > x_lo and y_hi > y_lo
        for i in range(math.floor(32 - x_hi / TILE_SIZE) - 1, math.floor(32 - x_lo / TILE_SIZE) + 2):
            for j in range(math.floor(32 - y_hi / TILE_SIZE) - 1, math.floor(32 - y_lo / TILE_SIZE) + 2):
                tiles.add((i, j))
    return tiles


def whole_cells(geometry, step):
    # Accept only entire squares covered by the union, with no double counting.
    shapely.prepare(geometry)
    if geometry.is_empty:
        return 0
    min_x, min_y, max_x, max_y = geometry.bounds
    scale = 64
    xs = np.arange(math.floor(min_x / (step * scale)), math.ceil(max_x / (step * scale)), dtype=np.int32)
    ys = np.arange(math.floor(min_y / (step * scale)), math.ceil(max_y / (step * scale)), dtype=np.int32)
    x, y = [axis.ravel() * scale for axis in np.meshgrid(xs, ys)]
    total = 0
    while len(x):
        cells = shapely.box(x * step, y * step, (x + scale) * step, (y + scale) * step)
        covered = shapely.covers(geometry, cells)
        total += int(np.count_nonzero(covered)) * scale ** 2
        if scale == 1:
            break
        border = ~covered & shapely.intersects(geometry, cells)
        x, y = x[border], y[border]
        scale //= 2
        x, y = np.concatenate((x, x + scale, x, x + scale)), np.concatenate((y, y, y + scale, y + scale))
    return total


def human_height(manifest):
    races, _ = read_dbc("ChrRaces", manifest)
    displays, _ = read_dbc("CreatureDisplayInfo", manifest)
    models, names = read_dbc("CreatureModelData", manifest)
    result = {}
    for gender, display_id in zip(("male", "female"), races[1][0][4:6]):
        display, display_floats = displays[display_id]
        model, model_floats = models[display[1]]
        display_scale = display_floats[4]
        model_scale = model_floats[4]
        low, high = model_floats[19], model_floats[22]
        result[gender] = {
            "display_id": display_id, "model_id": model[0],
            "model_name": names[model[2]:].split(b"\0", 1)[0].decode("ascii"),
            "model_scale": model_scale, "display_scale": display_scale,
            "collision_height": model_floats[15],
            "geo_box_z": [low, high], "visual_box_height": (high - low) * display_scale * model_scale,
        }
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--step", type=float, default=0.5, help="source-unit width of square cells")
    parser.add_argument("--tile", nargs=2, action="append", type=int, default=[])
    parser.add_argument("--zones", action="store_true", help="scan the three region bounds and a one-tile margin")
    parser.add_argument("--strict-zones", action="store_true", help="allow transit only through polygons fully inside the three region masks")
    parser.add_argument("--detour-portals", action="store_true", help="use the official, wider cross-tile height criteria")
    parser.add_argument("--exclude-liquid-chunks", action="store_true", help="omit even ground over liquid-tagged terrain chunks")
    parser.add_argument("--strict-liquid-transit", action="store_true", help="also disallow links through liquid-tagged terrain chunks")
    args = parser.parse_args()
    if args.strict_liquid_transit:
        args.strict_zones = True
        args.exclude_liquid_chunks = True
    manifest = {}
    areas, _ = read_dbc("AreaTable", manifest)
    tile_ids = {(49, 31), *map(tuple, args.tile)}
    if args.zones:
        tile_ids |= candidate_tiles(manifest)

    def fetch_mask(tile_id):
        i, j = tile_id
        try:
            return tile_id, area_mask(i, j, areas, manifest, args.exclude_liquid_chunks)
        except HTTPError as error:
            if error.code != 404:
                raise
            return tile_id, None

    rejected = {}

    def fetch(tile_id, mask, adt_ids, dry_mask):
        try:
            return tile_id, (*read_tile(*tile_id, manifest), mask, adt_ids, dry_mask)
        except HTTPError as error:
            if error.code != 404:
                raise
            return tile_id, None
        except AssertionError as error:
            if not args.zones:
                raise
            rejected[f"{tile_id[0]},{tile_id[1]}"] = str(error)
            return tile_id, None

    with ThreadPoolExecutor(max_workers=8) as pool:
        masks = dict(pool.map(fetch_mask, sorted(tile_ids)))
        relevant = [(tile, *data) for tile, data in masks.items() if data and any(not g.is_empty for g in data[0].values())]
        loaded = dict(pool.map(lambda args: fetch(*args), relevant))
        tiles = {tile: data for tile, data in loaded.items() if data}
    anchor = tiles[(49, 31)][2]["goldshire_candidates"]
    assert len(anchor) == 1 and anchor[0][0] < 1, anchor
    all_neighbors = {}
    for tile, (shapes, neighbors, _, _, mask, _, dry_mask) in tiles.items():
        allowed = set(neighbors)
        if args.strict_zones:
            # Remove any polygon partly outside the selected zones. Permit
            # sub-centimeter numerical variation only at the outer tile edge.
            region = unary_union(list((dry_mask if args.strict_liquid_transit else mask).values()))
            i, j = tile
            tile_inner = box((31 - i) * TILE_SIZE + .003, (31 - j) * TILE_SIZE + .003,
                             (32 - i) * TILE_SIZE - .003, (32 - j) * TILE_SIZE - .003)
            outside = tile_inner.difference(region)
            shapely.prepare(outside)
            allowed = {idx for idx, shape in shapes.items() if not outside.intersects(shape)}
        all_neighbors.update({(*tile, idx): {(*tile, other) for other in (close & allowed)} for idx, close in neighbors.items() if idx in allowed})
    portal_counts = {}
    for tile, data in tiles.items():
        i, j = tile
        for target, side, opposing_side in (((i, j - 1), 0, 4), ((i - 1, j), 2, 6)):
            if target not in tiles:
                continue
            matches = [(source, other) for source, other in crossing_links(data, side, tiles[target], opposing_side, not args.detour_portals)
                       if (*tile, source) in all_neighbors and (*target, other) in all_neighbors]
            portal_counts[f"{i},{j} to {target[0]},{target[1]}"] = len(matches)
            for source, other in matches:
                all_neighbors[(*tile, source)].add((*target, other))
                all_neighbors[(*target, other)].add((*tile, source))
    origin_key = (49, 31, anchor[0][1])
    assert origin_key in all_neighbors
    reachable = component(all_neighbors, origin_key)
    reached_by_tile = {}
    for i, j, idx in reachable:
        reached_by_tile.setdefault((i, j), set()).add(idx)
    area_stats = {}
    for tile, (shapes, _, info, _, _, adt_ids, dry_mask) in tiles.items():
        linked = reached_by_tile.get(tile, set())
        dry_area = unary_union([shapes[idx] for idx in sorted(linked)])
        for zone_id in sorted(ZONE_IDS):
            in_zone = dry_area.intersection(dry_mask[zone_id].buffer(-.003))
            if not in_zone.is_empty:
                info.setdefault("zones", {})[zone_id] = {
                    "approx_union_source_u2": in_zone.area,
                    "lower_source_u2": whole_cells(in_zone, args.step) * args.step ** 2,
                }
        info["area_id_counts"] = adt_ids
        info["reachable_ground_polygons"] = len(linked)
        area_stats[f"{tile[0]},{tile[1]}"] = info
    models = human_height(manifest)
    area_lower = sum(zone["lower_source_u2"] for info in area_stats.values() for zone in info.get("zones", {}).values())
    result = {
        "source_commit": REV, "input_manifest": manifest, "tiles": area_stats,
        "anchor": GOLDSHIRE, "reachable_ground_polygons": len(reachable),
        "portal_counts": portal_counts,
        "candidate_tiles": len(tile_ids), "relevant_tiles": len(relevant), "loaded_nav_tiles": len(tiles),
        "missing_nav_tiles": sorted(tile for tile, data in loaded.items() if not data),
        "rejected_nav_tiles": rejected,
        "strict_zones": args.strict_zones, "detour_portals": args.detour_portals,
        "exclude_liquid_chunks": args.exclude_liquid_chunks,
        "strict_liquid_transit": args.strict_liquid_transit,
        "counted_zone_ids": sorted(ZONE_IDS), "step_source_units": args.step,
        "lower_source_u2": area_lower, "human_height_source_units": models,
        "reference_h_below_means_area_shortfall": HARBOR_TRAVELER_HEIGHT * math.sqrt(.8 * area_lower / HARBOR_WALKABLE_UPPER),
        "lower_normalized_m2": {
            gender: area_lower * (HARBOR_TRAVELER_HEIGHT / model["visual_box_height"]) ** 2
            for gender, model in models.items()
        },
    }
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
