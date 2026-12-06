import beetle from '../../../assets_raw/world/harbor/pilot/shore-quality/millstone-beetle-front-window/creature.glb?url';
import briarback from '../../../assets_raw/world/harbor/pilot/tripo-briarback/briarback.glb?url';
import heron from '../../../assets_raw/world/harbor/pilot/mooring-heron/creature.glb?url';
import mineralBeetle from '../../../assets_raw/world/harbor/pilot/continent-mineral-beetle/creature.glb?url';
import frostHeron from '../../../assets_raw/world/harbor/pilot/continent-frost-heron/creature.glb?url';
import type { MillEnemy } from '../../scenes/harbor/mill-combat';
import type { GroundPoint } from '../../scenes/harbor/movement';
import { MINE_RESCUE } from './continent-roadside';

const harborCreatures = {
  beetle: { name: '石臼甲蟲', url: beetle, scale: 1.45, height: 1.1, daggerContactM: 1.35, speed: 1.45,
    wander: { offset: { x: 0.72, z: 0.84 }, speed: 0.55, pause: 3.6, travel: 2.5 } },
  briarback: { name: '荊背獸', url: briarback, scale: 1, height: 1.75, daggerContactM: 1.6, speed: 2.75,
    wander: { offset: { x: -2.75, z: 1.1 }, speed: 0.98, pause: 2.4, travel: 3.4 } },
  heron: { name: '潮灣鷺', url: heron, scale: 1.2, height: 1.55, daggerContactM: 1.1, speed: 3.1,
    wander: { offset: { x: 0.8, z: -1.95 }, speed: 0.72, pause: 4.1, travel: 3.2 } },
} as const;
export const fieldCreatures = {
  ...harborCreatures,
  mineralBeetle: { ...harborCreatures.beetle, name: '礦殼甲蟲', url: mineralBeetle, height: 1.65 },
  frostHeron: { ...harborCreatures.heron, name: '霜脊長喙鷺', url: frostHeron, height: 1.85 },
} as const;
// The mineral beetle Action first reaches full shell spread at source frame 14 (clip frame 13 at 24 FPS).
export const mineralBeetleOpenSeconds = 13 / 24;
type Creature = keyof typeof fieldCreatures;
// Per-victory adventure XP for the harbor, plains, forest, mines, mountains and sanctuary.
const rewards = [
  { baseXp: 100, jobXp: 60 }, { baseXp: 130, jobXp: 75 }, { baseXp: 185, jobXp: 90 },
  { baseXp: 235, jobXp: 105 }, { baseXp: 290, jobXp: 120 }, { baseXp: 340, jobXp: 135 },
] as const;
type Territory = Pick<MillEnemy, 'enemyMaxHp' | 'enemyDamage'> & GroundPoint & {
  species: Creature; name?: string; id?: string; rewardTier: 0 | 1 | 2 | 3 | 4 | 5;
};

export function continentVictoryReward(territory: Territory) {
  return rewards[territory.rewardTier];
}

export const millPracticeBeetle = {
  x: 12, z: 41, name: '磨坊厚殼甲蟲', species: 'mineralBeetle',
  rewardTier: 0, enemyMaxHp: 760, enemyDamage: 180,
} as const satisfies Territory;

export const continentEncounters: readonly Territory[] = [
  { x: 8.2, z: 33, species: 'beetle', rewardTier: 0, enemyMaxHp: 300, enemyDamage: 180 },
  { x: 14.3, z: 54, species: 'heron', rewardTier: 0, enemyMaxHp: 330, enemyDamage: 190 },
  { x: 27, z: 96, species: 'briarback', rewardTier: 1, enemyMaxHp: 385, enemyDamage: 215 },
  { x: -69, z: 168, species: 'beetle', rewardTier: 1, enemyMaxHp: 395, enemyDamage: 226 },
  { x: -201, z: 259, species: 'briarback', rewardTier: 1, enemyMaxHp: 430, enemyDamage: 232 },
  { x: -253, z: 304, species: 'beetle', rewardTier: 1, enemyMaxHp: 420, enemyDamage: 225 },
  { x: -363, z: 544, species: 'briarback', rewardTier: 2, enemyMaxHp: 480, enemyDamage: 262, name: '河谷荊背獸' },
  { x: -401, z: 770, species: 'briarback', rewardTier: 2, enemyMaxHp: 540, enemyDamage: 280, name: '幽林荊背獸' },
  { x: -291, z: 948, species: 'heron', rewardTier: 2, enemyMaxHp: 455, enemyDamage: 250 },
  { x: -498, z: 985, species: 'heron', rewardTier: 2, enemyMaxHp: 510, enemyDamage: 270 },
  { x: MINE_RESCUE.quarry.x, z: MINE_RESCUE.quarry.z, id: MINE_RESCUE.quarryId, name: MINE_RESCUE.quarry.label,
    species: 'mineralBeetle', rewardTier: 3, enemyMaxHp: 525, enemyDamage: 270 },
  { x: 412, z: 801, species: 'mineralBeetle', rewardTier: 3, enemyMaxHp: 585, enemyDamage: 290, name: '深礦甲蟲' },
  { x: 516, z: 727, species: 'mineralBeetle', rewardTier: 3, enemyMaxHp: 550, enemyDamage: 279 },
  { x: -275, z: 1293, species: 'frostHeron', rewardTier: 4, enemyMaxHp: 575, enemyDamage: 298 },
  { x: 52, z: 1286, species: 'briarback', rewardTier: 4, enemyMaxHp: 690, enemyDamage: 316, name: '厚霜荊背獸' },
  { x: 610, z: 1034, species: 'briarback', rewardTier: 4, enemyMaxHp: 650, enemyDamage: 303, name: '厚霜荊背獸' },
  { x: 604, z: 291, species: 'beetle', rewardTier: 5, enemyMaxHp: 680, enemyDamage: 305, name: '符文石臼甲蟲' },
  { x: 624, z: 168, species: 'briarback', rewardTier: 5, enemyMaxHp: 720, enemyDamage: 335, name: '聖所荊背獸' },
  millPracticeBeetle,
  // Shoreward feeding grounds. Six ordinary encounters through the outer bank
  // reach Base 5 without repeating a spawn or requiring the practice opponent.
  { x: 15, z: 31, id: 'mill-grain-beetle', name: '穀堤石臼甲蟲', species: 'beetle', rewardTier: 0, enemyMaxHp: 310, enemyDamage: 180 },
  { x: 19, z: 65, id: 'ferry-reed-heron', name: '渡口蘆鷺', species: 'heron', rewardTier: 0, enemyMaxHp: 345, enemyDamage: 190 },
  { x: 8, z: 81, id: 'outer-bank-beetle', name: '外灣石臼甲蟲', species: 'beetle', rewardTier: 1, enemyMaxHp: 360, enemyDamage: 195 },
  // Fields and drainage channels outside the village.
  { x: -14, z: 134, id: 'valley-ditch-heron', name: '田渠潮灣鷺', species: 'heron', rewardTier: 1, enemyMaxHp: 355, enemyDamage: 195 },
  { x: -121, z: 183, id: 'valley-hedge-briarback', name: '籬坡荊背獸', species: 'briarback', rewardTier: 1, enemyMaxHp: 400, enemyDamage: 215 },
  { x: -131, z: 193, id: 'valley-terrace-beetle', name: '梯田石臼甲蟲', species: 'beetle', rewardTier: 1, enemyMaxHp: 390, enemyDamage: 210 },
  { x: -155, z: 212, id: 'meadow-canal-heron', name: '分水渠潮灣鷺', species: 'heron', rewardTier: 1, enemyMaxHp: 395, enemyDamage: 215 },
  { x: -321, z: 325, id: 'meadow-grain-beetle', name: '穀田石臼甲蟲', species: 'beetle', rewardTier: 1, enemyMaxHp: 420, enemyDamage: 225 },
  { x: -342, z: 382, id: 'meadow-pool-heron', name: '田畔潮灣鷺', species: 'heron', rewardTier: 1, enemyMaxHp: 425, enemyDamage: 225 },
  { x: -366, z: 437, id: 'meadow-copse-briarback', name: '田林荊背獸', species: 'briarback', rewardTier: 1, enemyMaxHp: 445, enemyDamage: 235 },
  { x: -372, z: 500, id: 'forest-gate-beetle', name: '入林石臼甲蟲', species: 'beetle', rewardTier: 2, enemyMaxHp: 450, enemyDamage: 240 },
  // The wooded river approach, the logging camp outskirts, and the fork.
  { x: -385, z: 586, id: 'forest-pool-heron', name: '林塘潮灣鷺', species: 'heron', rewardTier: 2, enemyMaxHp: 450, enemyDamage: 240 },
  { x: -406, z: 642, id: 'forest-ferns-briarback', name: '蕨坡荊背獸', species: 'briarback', rewardTier: 2, enemyMaxHp: 485, enemyDamage: 255 },
  { x: -421, z: 706, id: 'forest-trail-beetle', name: '林道石臼甲蟲', species: 'beetle', rewardTier: 2, enemyMaxHp: 485, enemyDamage: 255 },
  { x: -410, z: 795, id: 'lumber-bank-heron', name: '林場濱鷺', species: 'heron', rewardTier: 2, enemyMaxHp: 490, enemyDamage: 260 },
  { x: -407, z: 825, id: 'lumber-roots-beetle', name: '林根石臼甲蟲', species: 'beetle', rewardTier: 2, enemyMaxHp: 500, enemyDamage: 265 },
  { x: -361, z: 867, id: 'lumber-edge-briarback', name: '伐木道荊背獸', species: 'briarback', rewardTier: 2, enemyMaxHp: 530, enemyDamage: 275 },
  { x: -297, z: 843, id: 'fork-water-heron', name: '岔河潮灣鷺', species: 'heron', rewardTier: 2, enemyMaxHp: 500, enemyDamage: 265 },
  { x: -265, z: 793, id: 'fork-alder-briarback', name: '赤楊荊背獸', species: 'briarback', rewardTier: 2, enemyMaxHp: 550, enemyDamage: 280 },
  { x: -250, z: 730, id: 'fork-gravel-beetle', name: '碎石坪甲蟲', species: 'beetle', rewardTier: 2, enemyMaxHp: 515, enemyDamage: 270 },
];

export function continentOpponent(territory: Territory): MillEnemy {
  const { species, enemyMaxHp, enemyDamage } = territory;
  if (species === 'mineralBeetle') return {
    enemyMaxHp, enemyDamage, leashRange: 15, enemyRange: 3.1,
    firstWarningMs: 1500, warningMs: 1900, warningRadius: 3.1, enemyCooldownMs: 6200,
    warningPlacement: 'enemy', shell: { closedDamageMultiplier: 0.68, recoveryMs: 2600 },
  };
  if (species === 'frostHeron') return {
    enemyMaxHp, enemyDamage, leashRange: 15, enemyRange: 5.6,
    firstWarningMs: 800, warningMs: 1050, warningRadius: 0.87, enemyCooldownMs: 3000,
    warningPlacement: 'lane', laneLength: 6.4,
  };
  const quick = species === 'heron';
  const shell = species === 'beetle';
  return {
    enemyMaxHp, enemyDamage, leashRange: 15,
    enemyRange: shell ? 1.9 : quick ? 3 : 2.35,
    firstWarningMs: shell ? 1900 : 1150,
    warningMs: shell ? 1500 : quick ? 950 : 1250,
    warningRadius: shell ? 1.45 : quick ? 1.8 : 2.3,
    enemyCooldownMs: shell ? 4050 : quick ? 2850 : 3600,
  };
}
