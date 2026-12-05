"""Recompute the shore model review without treating missing assessments as passes."""

import argparse
from collections import defaultdict
from fractions import Fraction
from functools import cache
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[2]
LIMITS = {
    "silhouette": 25, "color": 10, "material": 10, "camera": 20,
    "contact": 10, "parts": 10, "source": 15,
}


def git(*args):
    return subprocess.check_output(("git", *args), cwd=ROOT)


@cache
def digest(commit, path):
    content = git("show", f"{commit}:{path}")
    lfs = re.fullmatch(rb"version https://git-lfs.github.com/spec/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize [0-9]+\r?\n", content)
    return lfs[1].decode() if lfs else sha256(content).hexdigest()


def evidence_matches(root, evidence):
    path = (root / evidence["path"]).resolve()
    if path == root or not path.is_relative_to(root):
        return False
    try:
        return sha256(path.read_bytes()).hexdigest() == evidence["sha256"]
    except OSError:
        return False


def score(inventory, current, target, evidence_root=None):
    candidate = current["candidateCommit"]
    if sum(group["weightPercent"] for group in inventory["categories"].values()) != 100:
        raise ValueError("Category weights must total 100")
    if inventory["candidateCommit"] != current["inventoryCandidateCommit"]:
        raise ValueError("Incorrect historical inventory")
    if inventory["expectedItemCounts"] != {
        name: len(category["items"]) for name, category in inventory["categories"].items()
    }:
        raise ValueError("Incomplete historical inventory")

    if evidence_root is not None:
        evidence_root = evidence_root.resolve()
    results, stale, pending, unverified = {}, [], [], {}
    earned = Fraction()
    assessed = Fraction()
    known_loss = Fraction()
    completed = 0
    for name, category in inventory["categories"].items():
        units = defaultdict(list)
        for row in category["items"]:
            key = row["id"]
            item = current["items"].get(key, {})
            path = item.get("reviewGlb", row["reviewGlb"])
            blend = item.get("editableBlend", row["editableBlend"])
            if item.get("glb") or "editableBlend" in item or "reviewGlb" in item:
                for asset in (blend, path):
                    git("cat-file", "-e", f"{candidate}:{asset}")
            grades = item.get("scores", dict.fromkeys(LIMITS))
            if set(grades) != LIMITS.keys() or any(
                value is not None and (type(value) is not int or not 0 <= value <= LIMITS[field])
                for field, value in grades.items()
            ):
                raise ValueError(f"{key}: invalid scores")
            checked = ["glb", "capture", "reviewer", "programFiles", "evidence"]
            if any(value is not None for value in grades.values()) and not all(item.get(field) for field in checked):
                raise ValueError(f"{key}: score requires evidence, reviewer and precise inputs")
            for flag in ("approvedReference", "completeMcpEvidence"):
                value = item.get(flag)
                if value is not None and type(value) is not bool:
                    raise ValueError(f"{key}: {flag} must be a JSON boolean or null")
            dependencies = item.get("pairedGlbs", {}).copy()
            if item.get("glb"):
                dependencies[path] = item["glb"]
            archive = item.get("evidence", ())
            invalid = [
                record["path"] for record in archive
                if evidence_root is None or not evidence_matches(evidence_root, record)
            ]
            if invalid:
                unverified[key] = invalid
            complete_evidence = (
                bool(archive) and not invalid
                and item.get("approvedReference") is True
                and item.get("completeMcpEvidence") is True
            )
            for asset, expected in dependencies.items():
                if digest(candidate, asset) != expected:
                    raise ValueError(f"{key}: asset differs from recorded candidate: {asset}")
            if dependencies and target != candidate:
                paths = [*dependencies, *item.get("programFiles", ())]
                changed = git("diff", "--name-only", candidate, target, "--", *paths, blend)
                if changed:
                    changed_paths = changed.decode().splitlines()
                    stale.append({"id": key, "changedPaths": changed_paths})
                    grades = dict(grades, source=None) if changed_paths == [blend] else dict.fromkeys(LIMITS)
                    complete_evidence = False
            unit = row.get("scoringUnit", key)
            units[unit].append((grades, complete_evidence))
            if not complete_evidence:
                pending.append(key)
            results[key] = grades

        factor = Fraction(category["weightPercent"], 100 * len(units))
        for states in units.values():
            unit_complete = all(ready for _, ready in states)
            for field, maximum in LIMITS.items():
                values = [grades[field] for grades, _ in states]
                known = [value for value in values if value is not None]
                if known:
                    known_loss += (maximum - min(known)) * factor
                if len(known) == len(values):
                    assessed += maximum * factor
                    earned += min(known) * factor
                else:
                    unit_complete = False
            completed += unit_complete

    known_items = sum(len(category["items"]) for category in inventory["categories"].values())
    if len(results) != known_items or set(current["items"]) - results.keys():
        raise ValueError("Duplicate or unknown inventory rows")
    actual = earned if not pending and assessed == 100 else None
    return {
        "candidate": candidate,
        "target": target,
        "scoringUnits": sum(
            len({row.get("scoringUnit", row["id"]) for row in category["items"]})
            for category in inventory["categories"].values()
        ),
        "completeUnits": completed,
        "assessedWeightPercent": float(assessed),
        "earnedFromAssessedFields": float(earned),
        "knownWeightedLoss": float(known_loss),
        "upperBound": float(100 - known_loss),
        "actualScore": float(actual) if actual is not None else None,
        "gate": "PASS" if actual is not None and actual > 98 else "HELD",
        "staleReviews": stale,
        "unverifiedEvidence": unverified,
        "incompleteEvidence": pending,
        "scores": results,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", help="Compare an alternate Git commit; reports affected by changes become stale")
    parser.add_argument("--review", type=Path, default=ROOT / "docs/qa/shore-model-review/current.json")
    parser.add_argument("--evidence-root", type=Path, help="Verify archived reviewer reports and UI snapshots by digest")
    args = parser.parse_args()
    current = json.loads(args.review.read_bytes())
    inventory = json.loads((ROOT / "docs/qa/shore-model-inventory.json").read_bytes())
    target = git("rev-parse", f"{args.commit or current['candidateCommit']}^{{commit}}").decode().strip()
    print(json.dumps(score(inventory, current, target, args.evidence_root), indent=2))
