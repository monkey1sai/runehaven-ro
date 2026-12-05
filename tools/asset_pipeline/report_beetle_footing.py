"""Summarize skinned six-foot positions relative to the loaded stage ground."""

import argparse
from itertools import groupby
import json
from math import hypot
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt


CONTACT = .020  # 2 cm measurement band, not a product acceptance tolerance.
LEGS = [(f"tarsus_{index}_{side}", f"{side}{index}") for side in ("L", "R") for index in (1, 2, 3)]


def summarize(rows, leg):
    heights = [row["feet"][leg]["clearance"] for row in rows]
    assert heights and all(isinstance(y, (int, float)) for y in heights)
    spans = []
    for candidate, group in groupby(rows, lambda row: abs(row["feet"][leg]["clearance"]) <= CONTACT):
        segment = list(group)
        if not candidate:
            continue
        points = [row["feet"][leg] for row in segment]
        distances = [hypot(b["x"]-a["x"], b["z"]-a["z"]) for a, b in zip(points, points[1:])]
        spans.append({
            "from_ms": round(segment[0]["ms"], 2),
            "to_ms": round(segment[-1]["ms"], 2),
            "samples": len(segment),
            "min_clearance_mm": round(min(point["clearance"] for point in points)*1000, 1),
            "max_clearance_mm": round(max(point["clearance"] for point in points)*1000, 1),
            "center_travel_mm": round(1000*sum(distances), 1),
            "center_net_mm": round(1000*hypot(points[-1]["x"]-points[0]["x"], points[-1]["z"]-points[0]["z"]), 1),
        })
    return {
        "anchor_min_mm": round(1000*min(heights), 1),
        "anchor_max_mm": round(1000*max(heights), 1),
        "near_ground_frames": sum(abs(y) <= CONTACT for y in heights),
        "below_band_frames": sum(y < -CONTACT for y in heights),
        "above_band_frames": sum(y > CONTACT for y in heights),
        "support_candidates": spans,
        "longest_support_travel_mm": max((span["center_travel_mm"] for span in spans), default=0),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    trace = json.loads(args.trace.read_text(encoding="utf-8"))
    run = [row for row in trace["samples"] if row["clip"] == "Run"]
    first_cycle = [row for row in run if row["clipSeconds"] <= trace["period"] + 1e-7]
    assert abs(first_cycle[-1]["clipSeconds"] - trace["period"]) <= trace["step"]/1000
    straight = [row for row in run if row["phase"] == "起跑"]
    turn = [row for row in run if row["phase"] == "轉向"]
    turn = [straight[-1], *[row for row in turn if row["heading"] < 89.9],
            next(row for row in turn if row["heading"] >= 89.9)]
    assert turn and turn[-1]["heading"] >= 89.9
    args.output.mkdir(parents=True, exist_ok=False)
    floor = [foot["groundY"] for row in run for foot in row["feet"].values()]
    summary = {"sha256": trace["sha256"], "landscapeSha256": trace["landscapeSha256"],
               "stageCommit": trace["stageCommit"], "period_s": trace["period"],
               "ground_height_range_mm": [round(1000*min(floor), 3), round(1000*max(floor), 3)],
               "threshold_mm": CONTACT*1000, "units": "m in raw JSON; mm in summary"}
    for name, rows in (("cycle", first_cycle), ("straight", straight), ("turn", turn)):
        summary[name] = {
            "time_range_ms": [round(rows[0]["ms"], 2), round(rows[-1]["ms"], 2)],
            "yaw_range_deg": [round(rows[0]["heading"], 3), round(rows[-1]["heading"], 3)],
            "root_travel_mm": round(1000*sum(hypot(b["x"]-a["x"], b["z"]-a["z"]) for a, b in zip(rows, rows[1:])), 1),
            "samples": len(rows), "legs": {label: summarize(rows, leg) for leg, label in LEGS},
        }
    (args.output/"summary.json").write_text(json.dumps(summary, indent=2)+"\n", encoding="utf-8")

    times = [row["ms"] for row in run]
    data = [[1000*row["feet"][leg]["clearance"] for row in run] for leg, _ in LEGS]
    fig, axes = plt.subplots(2, 3, figsize=(12.2, 6.0), sharex=True, sharey=True)
    fig.suptitle(f"Millstone beetle / six skinned soles    {trace['sha256'][:8]}", fontsize=16)
    fig.text(.50, .91, "Height above loaded stage ground  •  blue: ±20 mm  •  tan: turn toward 90°  •  dashed: first loop end",
             ha="center", fontsize=9)
    for i, ((_, label), values, ax) in enumerate(zip(LEGS, data, axes.flat, strict=True)):
        ax.axhspan(-20, 20, color="#cce8fa", alpha=.58)
        ax.axvspan(turn[0]["ms"], turn[-1]["ms"], color="#efcf8a", alpha=.31)
        ax.axhline(0, color="#2b3551", lw=.7)
        ax.axvline(first_cycle[-1]["ms"], color="#aa6b1c", linestyle="--", lw=.85)
        ax.plot(times, values, color="#226c81", lw=1.6)
        ax.fill_between(times, values, -20, where=[value < -20 for value in values], alpha=.3, color="#c74b4a")
        ax.set_title(f"{label}  ({'front' if i%3 == 0 else 'middle' if i%3 == 1 else 'rear'})", loc="left", fontsize=10)
        if i>=3:
            ax.set_xlabel("Stage playback (ms)")
        if i%3==0:
            ax.set_ylabel("Clearance (mm)")
        ax.grid(alpha=.17)
    fig.subplots_adjust(top=.84, bottom=.12, wspace=.14, hspace=.37)
    fig.savefig(args.output/"six-sole-trajectories.png", dpi=150, facecolor="white")


if __name__ == "__main__":
    main()
