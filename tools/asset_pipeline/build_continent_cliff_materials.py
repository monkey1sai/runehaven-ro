"""Bake editable Blender surfaces for the existing mine and mountain landmarks."""

from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build_continent_building_materials as swatches
from build_continent_building_materials import noise, surface_images, tint, u, v, TAU


def fractured_bedrock():
    large = noise(4, 411)
    ledge = noise(11, 127)
    grain = noise(61, 23)
    beds = 8 * v + .22 * np.sin(TAU * u) + .49 * large + .23 * ledge
    row = beds.astype(int) % 8
    phase = beds % 1
    varied_ledge = np.array([.06, .13, .04, .19, .08, .16, .07, .03])[row]
    breakout = np.clip((large * .62 + ledge * .38 - .28) * 2.1, .12, 1)
    layer = np.array([-.05, .07, -.08, .13, .03, -.03, .10, -.09])[row]
    fissure = np.clip((varied_ledge - np.abs(phase - .09)) * 10, 0, 1) * breakout
    joints = 1 - np.abs(np.cos(TAU * (3 * u + 2 * v + .18 * large - .14 * ledge))) ** .72
    splits = np.clip((joints - .91) * 10, 0, 1) * (.16 + .74 * ledge)
    wash = .64 + .28 * large + .18 * ledge + layer + .12 * grain - .31 * fissure - .34 * splits
    face = tint(wash, (.59, .66, .73))
    face += tint(np.clip((ledge - .55) * .65, 0, .22), (.23, .14, .10))
    face += tint(np.clip((large - .54) * (.48 + .4 * layer), 0, .24), (.34, .37, .42))
    return surface_images("fractured-bedrock", face, .75 * layer + .48 * ledge - .67 * splits - .64 * fissure + .17 * grain, 8)


def wind_packed_snow():
    drift = noise(7, 263)
    grit = noise(29, 611)
    grain = noise(97, 421)
    wind = np.sin(TAU * (7 * v - 2 * u + .23 * np.sin(TAU * u) + .36 * drift))
    cut = np.clip((drift + .27 * grit + .09 * wind - .95) * 6.0, 0, .90)
    snow = tint(.83 + .13 * drift + .063 * wind + .06 * grain, (.94, .98, 1))
    shale = tint(.77 + .26 * grit, (.49, .60, .70))
    face = snow * (1 - cut[:, :, None]) + shale * cut[:, :, None]
    return surface_images("wind-packed-snow", face, .24 * wind + .28 * drift - .52 * cut + .05 * grain, 9)


if __name__ == "__main__":
    repo = Path(__file__).resolve().parents[2]
    swatches.MAPS = repo / "src/data/world/cliff-materials"
    swatches.MAPS.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.scene.unit_settings.system = "METRIC"
    swatches.swatch("Fractured strata with pale mineral seams", fractured_bedrock(), 0)
    swatches.swatch("Wind-packed snow with exposed shale breaks", wind_packed_snow(), 1)
    target = repo / "assets_raw/world/harbor/pilot/continent-cliff-materials.blend"
    assert bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True) == {"FINISHED"}
