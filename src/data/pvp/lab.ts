import { PvpCombat, type ActorDefinition, type SkillDefinition, type Effect } from '../../systems/pvp';

/** Synthetic lab values, not WoW classes/DBC. Both actors can use every skill.
 * Category sharing has no spell-family model; GCD values are already effective.
 * Only explicitly tagged instant off-GCD lab skills are usable during a cast.
 */
export const PVP_LAB_ACTORS: ActorDefinition[] = [
  { id: 'sentinel', name: 'Sentinel', maxHealth: 2000, maxResource: 1000 },
  { id: 'arcanist', name: 'Arcanist', maxHealth: 2000, maxResource: 1000 },
];
const skill = (id: string, target: 'self' | 'enemy', effects: Effect[], overrides: Partial<SkillDefinition> = {}): SkillDefinition => ({
  id, name: id, target, effects, school: ['arcane'], castMs: 0, gcdMs: 1500, cooldownMs: 0,
  cost: 0, prevention: 'silence', interruptible: true, ...overrides,
});
export const PVP_LAB_SKILLS: SkillDefinition[] = [
  skill('bolt', 'enemy', [{ type: 'damage', amount: 200 }], { castMs: 2000, cost: 50 }),
  skill('stun', 'enemy', [{ type: 'control', group: 'stun', durationMs: 6000 }], { cooldownMs: 20000 }),
  skill('polymorph', 'enemy', [{ type: 'control', group: 'disorient', durationMs: 8000 }], { castMs: 1500, cost: 30 }),
  skill('kick', 'enemy', [{ type: 'interrupt', lockMs: 5000 }], { gcdMs: 0, cooldownMs: 10000, prevention: 'none', school: ['physical'], usableWhileCasting: true }),
  skill('trinket', 'self', [{ type: 'cleanse' }], { gcdMs: 0, cooldownMs: 120000, prevention: 'none', usableWhileControlled: true, usableWhileCasting: true }),
  skill('burst', 'self', [{ type: 'modifier', kind: 'attack', multiplier: 1.5, durationMs: 8000 }], { gcdMs: 0, cooldownMs: 30000, prevention: 'none', usableWhileCasting: true }),
  skill('guard', 'self', [{ type: 'modifier', kind: 'defense', multiplier: .5, durationMs: 6000 }], { gcdMs: 0, cooldownMs: 30000, prevention: 'none', usableWhileCasting: true }),
  skill('strike', 'enemy', [{ type: 'damage', amount: 120 }], { categoryId: 'strikes', categoryCooldownMs: 4000, cooldownMs: 7000, school: ['physical'], prevention: 'none' }),
  skill('heavy-strike', 'enemy', [{ type: 'damage', amount: 180 }], { categoryId: 'strikes', categoryCooldownMs: 4000, cooldownMs: 7000, school: ['physical'], prevention: 'none' }),
];
export const createPvpLabCombat = () => new PvpCombat({ actors: PVP_LAB_ACTORS, skills: PVP_LAB_SKILLS });
