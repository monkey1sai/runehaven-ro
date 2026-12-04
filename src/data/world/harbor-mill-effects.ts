import type { HarborAsset } from './harbor-assets';

function millEffect(filename: string, root: string, ...parts: string[]): HarborAsset {
  return {
    id: 'harbor-' + filename,
    url: '/assets/world/harbor/effects/' + filename + '.glb',
    source: {
      workspace: 'agyGame',
      version: 'harbor-mill-effects-v2',
      blend: 'assets_raw/world/harbor/mill-effects.blend',
      objects: ['COL_' + root],
    },
    nodes: [root, ...parts],
  };
}

export const pagesMillEffects = {
  axe: millEffect('axe-sweep', 'FX_Axe_Sweep', 'Sweep_Trail', 'Sweep_Arc', 'Sweep_Edge', 'Sweep_Sparks'),
  spear: millEffect('bone-spear', 'FX_Bone_Spear', 'Spear_Blade', 'Spear_Trail_L', 'Spear_Trail_R', 'Spear_Focus'),
  warning: millEffect('ground-warning', 'FX_Ground_Warning', 'Warning_Field', 'Warning_Outline', 'Warning_Rim', 'Warning_Chevrons'),
  holyStrike: millEffect('holy-strike', 'FX_Holy_Strike', 'Holy_Arc', 'Holy_Edge', 'Holy_Seal'),
  pierce: millEffect('pierce', 'FX_Pierce', 'Pierce_Trail_L', 'Pierce_Trail_R', 'Pierce_Edge_L', 'Pierce_Edge_R'),
  wrath: millEffect('wrath', 'FX_Wrath', 'Wrath_Seed', 'Wrath_Thorn', 'Wrath_Leaf_L', 'Wrath_Leaf_R'),
};

export const harborMillEffects = {
  ...pagesMillEffects,
  ring: millEffect('briar-band', 'Briar_Band', 'Briar_Circlet', 'Briar_Bezel', 'Briar_Emerald', 'Briar_Thorn_L', 'Briar_Thorn_R'),
};
