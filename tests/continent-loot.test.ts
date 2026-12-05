import { describe, expect, it } from 'vitest';
import { FIELD_ARMOR, fieldVictoryLoot, firstFieldAcquisition, type FieldArmorId } from '../src/data/world/continent-loot';
import { normalizeAdventureGrowth } from '../src/scenes/harbor/adventure-growth';
import { HARBOR_JOBS } from '../src/scenes/harbor/character-profile';
import { millCombatStats } from '../src/scenes/harbor/mill-combat';

describe('continental field loot', () => {
  it('labels each species table, honors the equipment probability boundary, and yields more materials in deeper territory', () => {
    const chances = { beetle: 150_000, briarback: 100_000, heron: 125_000, mineralBeetle: 80_000, frostHeron: 60_000 } as const;
    const armor = new Set<string>();
    for (const species of Object.keys(chances) as (keyof typeof chances)[]) {
      const boundary = Math.ceil(chances[species] * 2 ** 32 / 1_000_000);
      const direct = fieldVictoryLoot({ species, rewardTier: 0 }, boundary - 1);
      expect(direct).toMatchObject({ materials: 1, directDrop: true });
      expect(fieldVictoryLoot({ species, rewardTier: 3 }, boundary)).toEqual({
        armorId: direct.armorId, materials: 2, directDrop: false,
      });
      expect(fieldVictoryLoot({ species, rewardTier: 0 }, boundary - 1)).toEqual(direct);
      armor.add(direct.armorId);
    }
    expect([...armor]).toEqual(Object.keys(FIELD_ARMOR));
  });

  it('reports materials once and newly owned armor once, including after a reload', () => {
    const drop = { armorId: 'shell-coat', materials: 1, directDrop: false } as const;
    const materialOnly = { items: { 'shell-coat': { materials: 1, owned: false } } };
    const owned = { items: { 'shell-coat': { materials: 0, owned: true } } };
    expect(firstFieldAcquisition(undefined, drop)).toBe('materials');
    expect(firstFieldAcquisition(materialOnly, drop)).toBeUndefined();
    expect(firstFieldAcquisition(materialOnly, { ...drop, directDrop: true })).toBe('armor');
    expect(firstFieldAcquisition(structuredClone(owned), { ...drop, directDrop: true })).toBeUndefined();
  });

  it.each(HARBOR_JOBS)('%s gains the advertised combat effects when actually equipping a piece', job => {
    const character = { job, wins: 1, ringTier: 1 as const, ringEquipped: true, gear: 'alternate' as const };
    const growth = { ...normalizeAdventureGrowth(job, undefined), baseLevel: 2, jobLevel: 1 };
    const base = millCombatStats(character, growth);
    const armor = (id: FieldArmorId) => millCombatStats({
      ...character, fieldInventory: { items: { [id]: { materials: 0, owned: true } }, equipped: id },
    }, growth);
    expect(armor('shell-coat').maxHp).toBeGreaterThan(base.maxHp);
    expect(armor('ore-jack').maxHp).toBeGreaterThan(armor('shell-coat').maxHp);
    expect(armor('thorn-wrap').basicDamage).toBe(base.basicDamage + 2);
    expect(armor('reed-mantle').basicIntervalMs).toBeLessThan(base.basicIntervalMs);
    expect(armor('frost-cloak').basicIntervalMs).toBeLessThan(base.basicIntervalMs);
  });
});
