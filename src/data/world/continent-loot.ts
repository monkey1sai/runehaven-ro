import type { RoStatKey } from '../stats/types';
import type { continentEncounters } from './continent-encounters';

type Enemy = Pick<(typeof continentEncounters)[number], 'rewardTier' | 'species'>;

// Runehaven field table v1. Each victory yields materials; a separate roll can award its armor outright.
export const FIELD_ARMOR = {
  'shell-coat': { name: '石殼短衣', material: '石臼甲片', stat: 'vit', bonus: 3, cost: 3 },
  'thorn-wrap': { name: '荊皮束衣', material: '荊背韌皮', stat: 'str', bonus: 4, cost: 4 },
  'reed-mantle': { name: '蘆羽斗衣', material: '潮灣長羽', stat: 'agi', bonus: 5, cost: 3 },
  'ore-jack': { name: '晶礦護衣', material: '礦殼晶片', stat: 'vit', bonus: 6, cost: 6 },
  'frost-cloak': { name: '凝霜披衣', material: '霜脊覆羽', stat: 'dex', bonus: 7, cost: 6 },
} as const satisfies Record<string, { name: string; material: string; stat: RoStatKey; bonus: number; cost: number }>;

export type FieldArmorId = keyof typeof FIELD_ARMOR;

export function isFieldArmorId(value: unknown): value is FieldArmorId {
  return typeof value === 'string' && Object.hasOwn(FIELD_ARMOR, value);
}

const fieldDrops = {
  beetle: { armorId: 'shell-coat', chancePpm: 150_000 },
  briarback: { armorId: 'thorn-wrap', chancePpm: 100_000 },
  heron: { armorId: 'reed-mantle', chancePpm: 125_000 },
  mineralBeetle: { armorId: 'ore-jack', chancePpm: 80_000 },
  frostHeron: { armorId: 'frost-cloak', chancePpm: 60_000 },
} as const satisfies Record<Enemy['species'], { armorId: FieldArmorId; chancePpm: number }>;

export type FieldVictoryLoot = Readonly<{ armorId: FieldArmorId; materials: 1 | 2; directDrop: boolean }>;

/** Takes the encounter's original uniform 32-bit sample, so retries and rendering never draw again. */
export function fieldVictoryLoot(enemy: Enemy, sample: number): FieldVictoryLoot {
  const { armorId, chancePpm } = fieldDrops[enemy.species];
  const rollPpm = Math.floor(sample * 1_000_000 / 2 ** 32);
  return { armorId, materials: enemy.rewardTier >= 3 ? 2 : 1, directDrop: rollPpm < chancePpm };
}

export type FieldArmorStock = Readonly<{ materials: number; owned: boolean }>;
export type FieldInventory = Readonly<{
  items: Readonly<Partial<Record<FieldArmorId, FieldArmorStock>>>;
  equipped?: FieldArmorId;
}>;

export function firstFieldAcquisition(previous: FieldInventory | undefined, loot: FieldVictoryLoot) {
  const before = previous?.items[loot.armorId];
  if (loot.directDrop && !before?.owned) return 'armor';
  return before ? undefined : 'materials';
}
