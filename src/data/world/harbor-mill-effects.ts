import type { HarborAsset } from './harbor-assets';

function millEffect(filename: string, root: string, ...parts: string[]): HarborAsset {
  return {
    id: 'harbor-' + filename,
    url: '/assets/world/harbor/effects/' + filename + '.glb',
    source: {
      workspace: 'agyGame',
      version: 'harbor-mill-effects-v1',
      blend: 'assets_raw/world/harbor/mill-effects.blend',
      objects: ['COL_' + root],
    },
    nodes: [root, ...parts],
  };
}

export const harborMillEffects = {
  axe: millEffect('axe-sweep', 'FX_Axe_Sweep', 'Sweep_Trail', 'Sweep_Arc', 'Sweep_Edge', 'Sweep_Sparks'),
  spear: millEffect('bone-spear', 'FX_Bone_Spear', 'Spear_Blade', 'Spear_Trail_L', 'Spear_Trail_R', 'Spear_Focus'),
  warning: millEffect('ground-warning', 'FX_Ground_Warning', 'Warning_Field', 'Warning_Outline', 'Warning_Rim', 'Warning_Chevrons'),
  ring: millEffect('briar-band', 'Briar_Band', 'Briar_Circlet', 'Briar_Bezel', 'Briar_Emerald', 'Briar_Thorn_L', 'Briar_Thorn_R'),
};
