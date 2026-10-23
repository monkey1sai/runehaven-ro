/** Original Runehaven mapping; source laboratory constants remain in archStudy. */
export const SIX_PVP = Object.freeze({
  mode: 'rh:mode/pvp-six/v1', profile: 'RH-SIX-PVP-v1', prefix: 'rh:pvp-six/v1/',
  seed: 1, baseAttackMs: 1500, attackFloorMs: 1000, castFloorMs: 800,
  agiHasteBp: 1000, dexHasteBp: 1500, hasteScale: 100,
  reductionBp: 2000, defenseScale: 200,
  hitBaseBp: 9000, hitPerPointBp: 20, hitMinBp: 7500, hitMaxBp: 9900,
  critMaxBp: 1500, critMultiplier: 1.5, targetLukSuppression: .2,
  basicCoefficient: .5, basicRange: 3000, blockedRetryMs: 20,
});
export const SIX_STAT_KEYS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;
/** Every focused preset has exactly the same base-stat cost. No extra grant. */
export const SIX_PRESETS = {
  str: {str:40,agi:1,vit:1,int:1,dex:1,luk:1},
  agi: {str:1,agi:40,vit:1,int:1,dex:1,luk:1},
  vit: {str:1,agi:1,vit:40,int:1,dex:1,luk:1},
  int: {str:1,agi:1,vit:1,int:40,dex:1,luk:1},
  dex: {str:1,agi:1,vit:1,int:1,dex:40,luk:1},
  luk: {str:1,agi:1,vit:1,int:1,dex:1,luk:40},
} as const;
