"""Paint the existing offhand steel bevel without changing geometry or rig."""

import argparse
import hashlib
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify


SOURCE_SHA256 = "427c82b09b4f7ad8010e1aae3cfc9b0a1d76ff33f0842a91377df9d9a956918f"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    source = args.source.resolve(strict=True)
    output = args.output.resolve()
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the v3 assassin pierce rig")
    if any(part.lower() in ("assets_raw", "public") for part in output.parts):
        raise ValueError("Generate and verify in an isolated candidate directory")
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(source))

    mesh = bpy.data.objects["Gear_offhand_Mesh"].data
    colors = mesh.color_attributes["GearColor"].data
    steel = tuple(colors[0].color_srgb)
    blade_loops = [loop for loop in mesh.loops if tuple(colors[loop.index].color_srgb) == steel]
    assert len(blade_loops) == 184, "Offhand steel, brass guard, and leather grip must remain distinct"
    highlight = (.84, .96, 1)
    for loop in blade_loops:
        _, y, z = mesh.vertices[loop.vertex_index].co
        # Paint the bevel down to the existing broad face, with extra light at the tip.
        bevel = max(0, min(1, (.019 - abs(y + .031)) / .009))
        tip = max(0, min(1, (-z - .20) / .20))
        amount = .18 + .65 * bevel + .12 * tip
        rgb = tuple(base + amount * (bright - base) for base, bright in zip(steel[:3], highlight))
        colors[loop.index].color_srgb = (*rgb, steel[3])

    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "assassin.blend"))
    for obj in bpy.data.objects["Gear_alternate"].children:
        obj.hide_set(False)
    for track in bpy.data.objects["Tripo_Body"].parent.animation_data.nla_tracks:
        track.mute = False
    target = output / "assassin.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(target, expected_offhand=True)


if __name__ == "__main__":
    main()
