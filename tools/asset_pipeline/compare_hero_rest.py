"""Align accepted turnaround drawings and isolated GLB orthographic renders."""

import argparse
import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageOps


REVIEW = Path("docs/qa/shore-model-review/5fcd5b2-refresh.json")
VIEWS = ("front", "side", "back")
JOBS = ("barbarian", "paladin", "assassin", "necromancer", "druid")
CELL_WIDTH = 380
CELL_HEIGHT = 455
SUBJECT_HEIGHT = 384
GROUND = 426
# Anti-aliased strands and boot edges can be thinner than one opaque pixel.
MAX_PROJECTION_DELTA_PX = 4


def sha256(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def reference_views(path):
    rgb = Image.open(path).convert("RGB")
    red, green, blue = rgb.split()
    mask = ImageChops.darker(ImageChops.darker(red, green), blue).point(
        lambda component: 255 if component < 220 else 0
    )
    columns = [sum(mask.crop((x, 0, x + 1, rgb.height)).getdata()) for x in range(rgb.width)]
    edges = [0]
    for target in (0.40, 0.60):
        center = round(target * rgb.width)
        margin = round(0.035 * rgb.width)
        split = min(range(center - margin, center + margin), key=lambda x: (columns[x], abs(x - center)))
        if columns[split] != 0:
            raise ValueError(f"Could not find white gutter near x={center} in {path}")
        edges.append(split)
    edges.append(rgb.width)
    return [(rgb.crop((left, 0, right, rgb.height)), mask.crop((left, 0, right, rgb.height)))
            for left, right in zip(edges, edges[1:])]


def align(colors, mask):
    box = mask.getbbox()
    if not box:
        raise ValueError("Empty silhouette")
    x0, y0, x1, y1 = box
    scale = SUBJECT_HEIGHT / (y1 - y0)
    # Use the midpoint of the central body band, around the waist. This leaves
    # shoulder, hand and boot widths free to differ in the comparison.
    waist_start = y0 + round((y1 - y0) * 0.42)
    waist_end = y0 + round((y1 - y0) * 0.44)
    waist = mask.crop((x0, waist_start, x1, waist_end)).getbbox()
    if waist is None:
        raise ValueError("Waist alignment band has no subject")
    body_center = (waist[0] + waist[2]) / 2
    width = max(1, round((x1 - x0) * scale))
    position = (round(CELL_WIDTH / 2 - body_center * scale), GROUND - SUBJECT_HEIGHT)
    normalized = Image.new("L", (CELL_WIDTH, CELL_HEIGHT))
    normalized.paste(mask.crop(box).resize((width, SUBJECT_HEIGHT), Image.Resampling.NEAREST), position)
    picture = Image.new("RGB", normalized.size, "white")
    pixels = colors.crop(box).resize((width, SUBJECT_HEIGHT), Image.Resampling.LANCZOS)
    picture.paste(pixels, position, pixels.getchannel("A") if pixels.mode == "RGBA" else None)
    stats = {"bbox": box, "scale": scale, "normalizedWidth": width, "sourceWaistX": x0 + body_center}
    return picture, normalized, stats


def annotate(image, label):
    draw = ImageDraw.Draw(image)
    draw.text((14, 15), label, fill="#263c43")
    draw.line((6, GROUND, CELL_WIDTH - 7, GROUND), "#70858a")
    return image


def width_at(mask, ratio_from_top):
    y = GROUND - SUBJECT_HEIGHT + round(SUBJECT_HEIGHT * ratio_from_top)
    box = mask.crop((0, y - 2, CELL_WIDTH, y + 3)).getbbox()
    return box[2] - box[0] if box else 0


def pose_angles(joints):
    def angle(start, end):
        a, b = joints[start], joints[end]
        return round(math.degrees(math.atan2(abs(b[0] - a[0]), a[2] - b[2])), 1)
    return {side: {
        "upperArmFromVerticalDeg": angle(f"Shoulder_{side}", f"Elbow_{side}"),
        "forearmFromVerticalDeg": angle(f"Elbow_{side}", f"Grip_{side}"),
    } for side in ("L", "R")}


def compare(job, item, root):
    reference = Path(item["reference"])
    glb = Path(item["reviewGlb"])
    folder = root / job
    info = json.loads((folder / "rest.json").read_text(encoding="utf-8"))
    glb_digest = sha256(glb)
    ref_digest = sha256(reference)
    if info["glbSha256"] != glb_digest:
        raise ValueError(f"{job} renders were made from a different GLB")
    if ref_digest != item["referenceSha256"]:
        raise ValueError(f"{job} reference does not match the approved drawing")
    result = {
        "reference": reference.as_posix(), "referenceSha256": ref_digest,
        "releaseGlb": glb.as_posix(), "releaseGlbSha256": glb_digest,
        "rest": info, "restArmAngles": pose_angles(info["worldJoints"]), "views": {},
    }
    panel = Image.new("RGB", (CELL_WIDTH * 3, CELL_HEIGHT * 3), "#cedbda")
    for index, (view, (ref_image, ref_mask)) in enumerate(zip(VIEWS, reference_views(reference))):
        render = Image.open(folder / f"{view}.png").convert("RGBA")
        model_mask = render.getchannel("A").point(lambda opacity: 255 if opacity >= 128 else 0)
        ref, ref_mask, ref_stats = align(ref_image, ref_mask)
        actual, model_mask, model_stats = align(render, model_mask)
        expected = info["projections"][view]
        _, top, _, ground = model_stats["bbox"]
        projection_delta = max(abs(top - expected["topPx"]), abs(ground - expected["groundPx"]))
        if projection_delta > MAX_PROJECTION_DELTA_PX:
            raise ValueError(f"{job} {view} projected mesh and visible mask differ by {projection_delta:.2f}px")
        overlap = ImageChops.darker(ref_mask, model_mask)
        union = ImageChops.lighter(ref_mask, model_mask)
        difference = Image.new("RGB", union.size, "#f2f6f4")
        difference.paste("#147ab2", mask=ref_mask)
        difference.paste("#db7857", mask=model_mask)
        difference.paste("#34545d", mask=overlap)
        y = index * CELL_HEIGHT
        for column, (visual, label) in enumerate((
            (ref, f"{view} / approved reference"), (actual, f"{view} / release GLB rest"),
            (difference, f"{view} / blue ref | coral GLB | dark overlap"),
        )):
            panel.paste(annotate(visual, label), (column * CELL_WIDTH, y))
        result["views"][view] = {
            "reference": ref_stats, "model": model_stats,
            "renderSha256": sha256(folder / f"{view}.png"),
            "projectionDeltaPx": round(projection_delta, 3),
            "maskIoU": round(overlap.histogram()[255] / union.histogram()[255], 4),
            "rowWidthsPx": {str(row): [width_at(ref_mask, row), width_at(model_mask, row)]
                            for row in (0.10, 0.23, 0.43, 0.53, 0.73, 0.95)},
        }
    sheet_path = folder / "overlay.png"
    panel.save(sheet_path, optimize=True)
    result["overlaySha256"] = sha256(sheet_path)
    (folder / "comparison.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("render_dir", type=Path)
    parser.add_argument("--jobs", nargs="+", choices=JOBS, default=JOBS)
    args = parser.parse_args()
    sources = json.loads(REVIEW.read_text(encoding="utf-8"))["items"]
    for job in args.jobs:
        compare(job, sources[job], args.render_dir)
