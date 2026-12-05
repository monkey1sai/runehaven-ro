"""Check shore props and existing skill roots from their actual exported GLBs."""

import hashlib
import json
from math import acos, degrees, isclose
from pathlib import Path
import struct

from validate_glb_asset import read_glb, validate


ROOT = Path(__file__).resolve().parents[2]
PILOT = ROOT / "assets_raw/world/harbor/pilot"
SHORE = PILOT / "shore-rescue"
PUBLIC = ROOT / "public/assets/world/harbor"
EFFECTS = {
    "axe-sweep": ("FX_Axe_Sweep", "Sweep_Trail Sweep_Arc Sweep_Edge Sweep_Sparks"),
    "bone-spear": ("FX_Bone_Spear", "Spear_Blade Spear_Trail_L Spear_Trail_R Spear_Focus"),
    "ground-warning": ("FX_Ground_Warning", "Warning_Field Warning_Outline Warning_Rim Warning_Chevrons"),
    "holy-strike": ("FX_Holy_Strike", "Holy_Arc Holy_Edge Holy_Seal"),
    "pierce": ("FX_Pierce", "Pierce_Trail_L Pierce_Trail_R Pierce_Edge_L Pierce_Edge_R"),
    "wrath": ("FX_Wrath", "Wrath_Seed Wrath_Thorn Wrath_Leaf_L Wrath_Leaf_R"),
}


def nodes_by_name(document):
    return {node["name"]: node for node in document["nodes"]}


def hashes_and_budget(path, kind):
    report = validate(path, kind)
    report["status"] = "PASS"
    report["file"] = path.relative_to(ROOT).as_posix()
    report["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    return report


def close(left, right):
    return isclose(left, right, abs_tol=1e-4)


def check_ladder():
    doc, binary = read_glb((SHORE / "shore-bank-ladder.glb").read_bytes())
    names = nodes_by_name(doc)
    hinge = names["Ladder_Hinge"]
    assert len(hinge["children"]) == 13
    assert all(close(value, expected) for value, expected in zip(hinge["translation"], (0, .18, 0), strict=True))
    children = {doc["nodes"][index]["name"] for index in hinge["children"]}
    assert "Bank_Ladder_Leaf" in children
    assert "Bank_Hinge_Anchors" not in children
    for step, forward in enumerate((.32, .80, 1.28, 1.76), start=1):
        for name, across in (("Tread", 0), ("Ladder_Grip_L", -.25), ("Ladder_Grip_R", .25)):
            socket = f"{name}_{step:02d}"
            assert socket in children
            assert all(close(value, expected) for value, expected in
                       zip(names[socket]["translation"], (across, .098, -forward), strict=True))

    action, = doc["animations"]
    channel, = action["channels"]
    assert action["name"] == "Lower_Bank_Ladder"
    assert channel["target"]["path"] == "rotation"
    assert doc["nodes"][channel["target"]["node"]] is hinge
    rotation = doc["accessors"][action["samplers"][channel["sampler"]]["output"]]
    view = doc["bufferViews"][rotation["bufferView"]]
    assert rotation["type"] == "VEC4" and rotation["componentType"] == 5126
    start = view.get("byteOffset", 0) + rotation.get("byteOffset", 0)
    stride = view.get("byteStride", 16)
    angles = []
    for frame in range(rotation["count"]):
        qx, qy, qz, qw = struct.unpack_from("<4f", binary, start + stride * frame)
        assert close(qy, 0) and close(qz, 0)
        assert qx >= 0
        angles.append(degrees(2 * acos(min(1, abs(qw)))))
    assert close(angles[0], 67) and close(angles[-1], 0)
    assert all(a >= b for a, b in zip(angles, angles[1:]))
    return {"animation": action["name"], "samples": len(angles), "local_x_angle_degrees": [67, 0],
            "tread_height_lowered_m": .278, "grip_and_tread_sockets": 12}


def check_wheel():
    path = PUBLIC / "route-landmarks.glb"
    doc, _ = read_glb(path.read_bytes())
    names = nodes_by_name(doc)
    wheel = names["Mill_Wheel"]
    mill = names["Route_Mill"]
    assert {doc["nodes"][i]["name"] for i in mill["children"]} == {"Mill_HalfTimber", "Mill_Shakes", "Mill_Wheel"}
    assert [doc["nodes"][i]["name"] for i in wheel["children"]] == ["Mill_Paddles"]
    assert all(close(value, expected) for value, expected in
               zip(wheel["translation"], (6.38, 1.62, -37.35), strict=True))
    scene = (ROOT / "src/scenes/harbor/scene.ts").read_text(encoding="utf-8")
    assert "wheel.rotate(Axis.X" in scene
    return {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "pivot_gltf": wheel["translation"],
            "runtime_axis": "X", "moving_mesh": "Mill_Paddles"}


def check_mooring():
    slack, taut = (read_glb((SHORE / f"shore-mooring-{pose}.glb").read_bytes())[0]
                   for pose in ("slack", "taut"))
    slack_nodes, taut_nodes = nodes_by_name(slack), nodes_by_name(taut)
    sockets = {}
    for name in ("Rope_Anchor_Left", "Rope_Anchor_Right"):
        sockets[name] = slack_nodes[name]["translation"]
        assert sockets[name] == taut_nodes[name + "_Taut"]["translation"]
    return sockets


def check_effects():
    reports = {}
    for effect, (root_name, parts) in EFFECTS.items():
        path = PILOT / "shore-quality" / f"{effect}.glb"
        if not path.is_file():
            path = PUBLIC / "effects" / f"{effect}.glb"
        report = hashes_and_budget(path, "skill")
        document, _ = read_glb(path.read_bytes())
        root_index, = document["scenes"][document.get("scene", 0)]["nodes"]
        root = document["nodes"][root_index]
        assert root["name"] == root_name
        assert root.get("translation", [0, 0, 0]) == [0, 0, 0]
        assert {document["nodes"][i]["name"] for i in root["children"]} == set(parts.split())
        reports[effect] = {**report, "attachment_root": root_name, "parts": parts.split()}
    return reports


if __name__ == "__main__":
    props = {path.stem: hashes_and_budget(path, "prop") for path in sorted(SHORE.glob("shore-*.glb"))}
    assert len(props) == 7
    evidence = {"props": props, "ferry": hashes_and_budget(SHORE / "ferry-lookdev.glb", "architecture"),
                "ladder": check_ladder(), "wheel": check_wheel(), "mooring": check_mooring(),
                "effects": check_effects()}
    print(json.dumps(evidence, indent=2))
