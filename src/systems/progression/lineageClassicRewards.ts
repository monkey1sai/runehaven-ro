// SPDX-License-Identifier: GPL-2.0-or-later
// Source-derived numerical reconstruction of l1j-en/classic, via the user's fork:
// monkey1sai/classic@103e6f6c9dd83545959d8e87d3f59f8de1f40ef0.
// See tools/lineage/LICENSE.classic and docs/gdd/06_lineage_classic_reward_study.md.
// This study API never instantiates items, grants persistent rewards or settles combat.
import imported from '../../data/generated/lineage-classic-rewards.json';

const data = structuredClone(imported); // Do not retain a caller-mutable JSON-module reference.
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;
const sourceId = `l1j-classic/${data.source.commit}/${data.source.databaseProfile}`;
const mobIndex = new Map(data.mobs.map(mob => [mob.npcId, mob]));
const mapRates: Readonly<Record<number, number>> = data.mapRates;
const itemModifiers: Readonly<Record<number, ClassicItemModifier>> = data.itemModifiers;
const issued = new WeakSet<PreparedClassicReward>();

export interface ClassicCooking { readonly tier1?: boolean; readonly tier2?: boolean; readonly tier3?: boolean }
export interface ClassicPlayer { readonly level: number; readonly dead?: boolean; readonly cooking?: ClassicCooking }
export interface ClassicXpInput extends ClassicPlayer { readonly allocatedXp: number; readonly mapId: number }
export interface ClassicXpOverrides { readonly xpRate?: number; readonly xpRateBelow52?: number }
export interface ClassicItemModifier { readonly chanceRate: number; readonly amountRate: number }
export interface ClassicLootOverrides {
  readonly itemRate?: number;
  readonly adenaRate?: number;
  readonly itemModifiers?: Readonly<Record<number, ClassicItemModifier>>;
}
export interface ClassicLootCandidate { readonly itemId: number; readonly quantity: number }
export interface PreparedClassicReward {
  readonly mode: 'classic-reward-study-only';
  readonly sourceId: string;
  readonly npcId: number;
  readonly mapId: number;
  readonly baseXp: number;
  readonly lootCandidates: readonly ClassicLootCandidate[];
}
export interface ClassicStudyReward {
  readonly mode: 'classic-reward-study-only';
  readonly sourceId: string;
  readonly npcId: number;
  readonly mapId: number;
  readonly xpGain: number;
  readonly lootCandidates: readonly ClassicLootCandidate[];
}
export type NextClassicInt = (exclusiveUpperBound: number) => number;

function integer(value: number, field: string, min = 0, max = INT_MAX): number {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError(`Invalid ${field}`);
  return value;
}
function finite(value: number, field: string, min = -Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) throw new RangeError(`Invalid ${field}`);
  return value;
}
function boolean(value: boolean | undefined, field: string): boolean {
  if (value !== undefined && typeof value !== 'boolean') throw new RangeError(`Invalid ${field}`);
  return value === true;
}
function javaInt(value: number): number {
  if (Number.isNaN(value)) return 0;
  const truncated = Math.max(INT_MIN, Math.min(INT_MAX, Math.trunc(value)));
  return truncated === 0 ? 0 : truncated;
}
function freezeLoot(items: readonly ClassicLootCandidate[]): readonly ClassicLootCandidate[] {
  return Object.freeze(items.map(item => Object.freeze({ itemId:item.itemId, quantity:item.quantity })));
}

/** ExpTable.getLevelByExp: lookup is independent of the unimplemented pc.addExp ledger/cap. */
export function classicLevelForXp(totalXp: number): number {
  integer(totalXp, 'total XP');
  let level = 1;
  while (level < data.xpThresholds.length && totalXp >= data.xpThresholds[level]) level++;
  return Math.min(level, data.rules.maxLevel);
}

/** CalcExp.AddExp's XP amount only; allocatedXp must already be allocated by the caller. */
export function classicXpGain(input: ClassicXpInput, overrides: ClassicXpOverrides = {}): number {
  const xp = integer(input.allocatedXp, 'allocated XP');
  const level = integer(input.level, 'player level', 1, data.rules.maxLevel);
  const mapId = integer(input.mapId, 'map ID');
  const dead = boolean(input.dead, 'dead flag');
  if (input.cooking !== undefined && (input.cooking === null || typeof input.cooking !== 'object' || Array.isArray(input.cooking))) throw new RangeError('Invalid cooking flags');
  const tier1 = boolean(input.cooking?.tier1, 'cooking tier1');
  const tier2 = boolean(input.cooking?.tier2, 'cooking tier2');
  const tier3 = boolean(input.cooking?.tier3, 'cooking tier3');
  const rateXp = finite(overrides.xpRate === undefined ? data.defaults.xpRate : overrides.xpRate, 'XP rate', 0);
  const rateXp52 = finite(overrides.xpRateBelow52 === undefined ? data.defaults.xpRateBelow52 : overrides.xpRateBelow52, 'XP rate below52', 0);
  if (dead) return 0;
  const penalty = level < data.rules.xpPenaltyStartLevel ? 1 : 1 / data.xpPenaltyDivisors[level - data.rules.xpPenaltyStartLevel];
  let food = 1;
  if (tier1) food = data.rules.cookingMultipliers[0];
  if (tier2) food = data.rules.cookingMultipliers[1];
  if (tier3) food = data.rules.cookingMultipliers[2];
  const di = mapId === data.rules.dreamMapId ? data.rules.dreamXpFactor : 1;
  const xpRate = level < data.rules.xpRateCutoffLevel ? rateXp52 : rateXp;
  return javaInt(xp * penalty * xpRate * food * di);
}

/**
 * DropTable.setDrop numerical stage, triggered before death by onNpcAI in the source.
 * Ordered rows use the declared M10 dump order for replay, not a claim of JDBC SELECT order.
 * The result is a candidate list BEFORE ItemTable.createItem/inventory.storeItem/dropShare.
 */
export function prepareClassicReward(npcId: number, mapId: number, nextInt: NextClassicInt, overrides: ClassicLootOverrides = {}): PreparedClassicReward {
  integer(npcId, 'NPC ID', 1);
  integer(mapId, 'map ID');
  const mob = mobIndex.get(npcId);
  if (!mob) throw new RangeError('NPC outside the classic study catalog');
  if (typeof nextInt !== 'function') throw new RangeError('Explicit bounded entropy required');
  const itemRate = Math.max(0, finite(overrides.itemRate === undefined ? data.defaults.itemRate : overrides.itemRate, 'item rate'));
  const adenaRate = Math.max(0, finite(overrides.adenaRate === undefined ? data.defaults.adenaRate : overrides.adenaRate, 'adena rate'));
  const custom = new Map<number, ClassicItemModifier>();
  if (overrides.itemModifiers !== undefined) {
    if (overrides.itemModifiers === null || typeof overrides.itemModifiers !== 'object' || Array.isArray(overrides.itemModifiers)) throw new RangeError('Invalid item modifiers');
    for (const [key, value] of Object.entries(overrides.itemModifiers)) {
      if (!/^[1-9]\d*$/.test(key)) throw new RangeError('Invalid modifier item ID');
      const id = integer(Number(key), 'modifier item ID', 1);
      if (!value || typeof value !== 'object') throw new RangeError('Invalid item modifier');
      custom.set(id, { chanceRate:finite(value.chanceRate, 'item chance rate', 0), amountRate:finite(value.amountRate, 'item amount rate', 0) });
    }
  }
  // Capture the whole input before the first external entropy callback can mutate its own objects.
  const rows = mob.drops.map(row => ({ ...row, ...(custom.get(row.itemId) ?? itemModifiers[row.itemId] ?? { chanceRate:1, amountRate:1 }) }));
  const mapRate = mapRates[mapId] ?? 0; // MapsTable.getDropRate returns zero for unknown map IDs.
  function draw(bound: number): number {
    integer(bound, 'entropy bound', 1);
    return integer(nextInt(bound), 'entropy result', 0, bound - 1);
  }
  const candidates: ClassicLootCandidate[] = [];
  if (itemRate > 0 || adenaRate > 0) {
    for (const row of rows) {
      if (adenaRate === 0 && row.itemId === data.rules.adenaItemId) continue;
      const randomChance = draw(data.rules.rollBound) + 1;
      if (itemRate === 0 || row.chance * itemRate * mapRate * row.chanceRate < randomChance) continue;
      const currencyFactor = row.itemId === data.rules.adenaItemId ? adenaRate : 1;
      const min = javaInt(row.min * row.amountRate * currencyFactor);
      const max = javaInt(row.max * row.amountRate * currencyFactor);
      let count = min;
      const addCount = (max - min + 1) | 0; // Java signed-int arithmetic, not an unbounded JS interval.
      if (addCount > 1) count += draw(addCount);
      count = Math.max(0, Math.min(data.rules.dropCountCap, count));
      candidates.push({ itemId:row.itemId, quantity:count });
    }
  }
  const prepared: PreparedClassicReward = Object.freeze({ mode:'classic-reward-study-only', sourceId, npcId, mapId, baseXp:mob.baseXp, lootCandidates:freezeLoot(candidates) });
  issued.add(prepared);
  return prepared;
}

/**
 * Simulates one eligible player on the same map as the NPC, with its full base XP allocated.
 * Returns a numerical report for study.
 */
export function resolveClassicSoloReward(prepared: PreparedClassicReward, player: ClassicPlayer, xpOverrides: ClassicXpOverrides = {}): ClassicStudyReward {
  if (!issued.has(prepared)) throw new RangeError('Prepared classic snapshot was not issued by this module');
  const xpGain = classicXpGain({ ...player, allocatedXp:prepared.baseXp, mapId:prepared.mapId }, xpOverrides);
  return Object.freeze({ mode:'classic-reward-study-only', sourceId, npcId:prepared.npcId, mapId:prepared.mapId, xpGain, lootCandidates:freezeLoot(prepared.lootCandidates) });
}
