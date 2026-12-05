"""Reprofile the approved Tripo barbarian while retaining its animated sockets."""

from argparse import ArgumentParser
from math import exp
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_harbor_tripo_hero import verify


def falloff(point, center, radii):
    distance = sum(((value-origin)/radius)**2 for value, origin, radius in zip(point, center, radii))
    return exp(-4*distance) if distance < 1 else 0


def recut(body):
    # Shape in metres on the source rest mesh, facing -Y. Keep the existing UVs,
    # topology and skin groups so the visible hair and pauldron stay attached.
    color = body.data.color_attributes.new(name="Pelt underlayers", type="BYTE_COLOR", domain="POINT")
    body.data.color_attributes.active_color = color
    for vertex in body.data.vertices:
        x, y, z = point = tuple(vertex.co)
        nose = falloff(point, (0, -.121, 1.790), (.067, .063, .091))
        beard = falloff(point, (0, -.126, 1.677), (.084, .091, .126))
        vertex.co.y -= .048*nose + .052*beard
        vertex.co.z -= .031*beard

        tie = falloff(point, (0, .188, 1.797), (.154, .126, .099))
        braid = falloff(point, (0, .244, 1.858), (.163, .132, .106))
        under_braid = falloff(point, (0, .258, 1.711), (.158, .121, .112))
        vertex.co.x *= 1-.22*braid
        vertex.co.y += .067*braid - .042*tie - .052*under_braid
        vertex.co.z += .051*braid

        # Recess the broad central sheets between the original shoulder tufts.
        cleft = max(falloff(point, center, (.060, .190, .108)) for center in (
            (.143, .128, 1.605), (.239, .154, 1.570), (.327, .126, 1.527),
        ))
        tip = max(falloff(point, center, (.057, .100, .086)) for center in (
            (.184, .184, 1.652), (.277, .198, 1.612), (.374, .156, 1.565),
        ))
        vertex.co.z += .019*tip-.030*cleft
        if y > .04:
            vertex.co.y += .012*tip-.033*cleft
        shade = 1-.37*cleft-.18*tie
        color.data[vertex.index].color = (shade, shade, shade, 1)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path, help="fresh comparison directory")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    output = args.output.resolve()
    if {"public", "assets_raw"} & {part.lower() for part in output.parts}:
        parser.error("Use a fresh candidate directory outside the tracked asset trees")
    output.mkdir(parents=True, exist_ok=False)

    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve(strict=True)))
    bpy.context.preferences.filepaths.save_version = 0
    body = bpy.data.objects["Barbarian_Body"]
    recut(body)
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(output/"barbarian.blend"))

    rig = bpy.data.objects["Harbor_Humanoid"]
    sockets = [bpy.data.objects[name] for name in ("Gear_primary", "Gear_alternate")]
    for socket in sockets:
        assert socket.parent == rig and socket.parent_bone == "Grip_R"
        for mesh in socket.children:
            mesh.hide_set(False)
    for obj in (rig, *sockets):
        for track in obj.animation_data.nla_tracks:
            track.mute = False

    glb = output/"barbarian.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_frame_range=False, export_cameras=False, export_lights=False,
                              export_optimize_animation_keep_anim_object=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    verify(glb, expected_offhand=False)


if __name__ == "__main__":
    main()
