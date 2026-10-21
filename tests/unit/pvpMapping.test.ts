import { describe, expect, it } from 'vitest';
import { classifyDr, pvpDuration, type DrSpell } from '../../src/systems/pvp/dr';

const spell = (overrides: Partial<DrSpell> = {}): DrSpell => ({
  id: 118, positive: false, family: 'mage', flags: [0, 0, 0], icon: 82,
  visual: 0, mechanics: ['polymorph'], tauntAura: false, ...overrides,
});

describe('pinned SpellMgr DR priority and metadata', () => {
  it('caps independently audited Polymorph rank durations before applying DR', () => {
    // SQL IDs118/12824/12825/12826 -> duration18/9/64/245; not generated expectations.
    for (const base of [20000, 30000, 40000, 50000]) {
      const rule = classifyDr(spell(), false);
      expect(rule).toMatchObject({ supported: true, group: 'disorient', type: 'PLAYER', capMs: 10000, maxLevel: 'IMMUNE' });
      expect([0, 1, 2, 3].map(level => pvpDuration(rule, base, level))).toEqual([10000, 5000, 2500, 0]);
    }
  });
  it('keeps all HoJ ranks in controlled-stun; triggered hits have their own group', () => {
    const hoj = spell({ id: 10308, family: 'paladin', mechanics: ['stun'] });
    expect(classifyDr(hoj, false)).toMatchObject({ group: 'controlled-stun', type: 'ALL', capMs: 10000 });
    expect(classifyDr(hoj, true)).toMatchObject({ group: 'stun', type: 'ALL' });
    expect(pvpDuration(classifyDr(hoj, false), 6000, 1)).toBe(3000);
    expect(classifyDr(spell({ mechanics: ['root'] }), false)).toMatchObject({ group: 'controlled-root' });
    expect(classifyDr(spell({ mechanics: ['root'] }), true)).toMatchObject({ group: 'root' });
  });
  it('positive then taunt precede family and mechanic classification', () => {
    expect(classifyDr(spell({ positive: true, tauntAura: true }), false)).toMatchObject({ group: 'none', type: 'NONE' });
    const taunt = classifyDr(spell({ tauntAura: true }), false);
    expect(taunt).toMatchObject({ group: 'taunt', type: 'ALL', capMs: 0, maxLevel: 'TAUNT_IMMUNE' });
    expect(pvpDuration(taunt, 5000, 1)).toBeNull(); // NPC taunt progression is outside player profiles.
  });
  it.each([
    [{ family: 'generic', visual: 2816, icon: 15 }, 'controlled-stun'],
    [{ family: 'generic', id: 47481 }, 'controlled-stun'],
    [{ family: 'generic', id: 7074 }, 'none'],
    [{ family: 'event' }, 'none'],
    [{ id: 12494 }, 'root'], [{ id: 55080 }, 'root'],
    [{ icon: 2939, visual: 9963 }, 'controlled-stun'], [{ icon: 193 }, 'controlled-root'],
    [{ flags: [0x800000, 0, 0] }, 'dragons-breath'],
    [{ family: 'warrior', flags: [2, 0, 0] }, 'limit-only'],
    [{ family: 'warrior', id: 23694 }, 'root'],
    [{ family: 'warrior', flags: [0x01000000, 0, 0] }, 'charge'],
    [{ family: 'warlock', flags: [0x80000000, 0, 0] }, 'limit-only'],
    [{ family: 'warlock', flags: [0, 0x10000000, 0] }, 'fear'],
    [{ family: 'druid', flags: [0x20000, 0, 0] }, 'opening-stun'],
    [{ family: 'druid', flags: [0, 0x20, 0] }, 'cyclone'],
    [{ family: 'druid', flags: [0x200, 0, 0] }, 'controlled-root'],
    [{ family: 'druid', id: 45334 }, 'none'],
    [{ family: 'rogue', flags: [8, 0, 0] }, 'disorient'],
    [{ family: 'rogue', flags: [0x1000000, 0, 0] }, 'fear'],
    [{ family: 'rogue', flags: [0x400, 0, 0] }, 'opening-stun'],
    [{ family: 'rogue', icon: 163 }, 'limit-only'],
    [{ family: 'hunter', flags: [0x40000, 0, 0], icon: 132 }, 'scatter-shot'],
    [{ family: 'hunter', visual: 7484, icon: 20 }, 'entrapment'],
    [{ family: 'hunter', flags: [0, 0x1000, 0], icon: 1721, mechanics: ['sleep'] }, 'disorient'],
    [{ family: 'hunter', flags: [8, 0, 0] }, 'disorient'],
    [{ family: 'paladin', flags: [0x100000, 0, 0] }, 'limit-only'],
    [{ family: 'paladin', flags: [0, 0x804000, 0], icon: 309 }, 'fear'],
    [{ family: 'shaman', flags: [0, 0, 0x4000] }, 'controlled-root'],
    [{ family: 'deathknight', icon: 2797 }, 'disorient'],
    [{ family: 'deathknight', flags: [0x10000000, 0, 0], icon: 2285 }, 'limit-only'],
  ] as [Partial<DrSpell>, string][])('respects explicit source case %j before fallback -> %s', (fields, group) => {
    expect(classifyDr(spell(fields), true)).toMatchObject({ group });
  });
  it('uses mechanic priority and preserves Blast Wave exception', () => {
    expect(classifyDr(spell({ mechanics: ['stun', 'charm', 'silence'] }), false)).toMatchObject({ group: 'mind-control' });
    expect(classifyDr(spell({ icon: 292, mechanics: ['knockout'] }), false)).toMatchObject({ group: 'none' });
  });
  it('NONE and LIMITONLY do not progress through normal DR, with explicit special caps', () => {
    const none = classifyDr(spell({ mechanics: [] }), false);
    expect(pvpDuration(none, 20000, 3)).toBe(20000);
    for (const [fields, cap] of [
      [{ family: 'druid', flags: [0x400, 0, 0] }, 40000],
      [{ family: 'hunter', flags: [0x400, 0, 0], icon: 538 }, 120000],
      [{ family: 'warlock', flags: [0x80000000, 0, 0x800] }, 12000],
    ] as [Partial<DrSpell>, number][]) {
      const rule = classifyDr(spell(fields), false);
      expect(rule).toMatchObject({ group: 'limit-only', type: 'NONE', capMs: cap });
      expect(pvpDuration(rule, 180000, 3)).toBe(cap);
    }
    expect(classifyDr(spell({ family: 'paladin', flags: [4, 0, 0] }), false)).toMatchObject({ capMs: 6000 });
    expect(classifyDr(spell({ family: 'hunter', flags: [0, 0x1000, 0] }), false)).toMatchObject({ capMs: 6000 });
  });
  it('fails closed for unproven inputs and duration sentinels', () => {
    for (const fields of [{ positive: undefined }, { family: 'unknown' }, { mechanics: ['unknown'] }, { flags: [-1, 0, 0] }]) {
      expect(classifyDr(spell(fields as Partial<DrSpell>), false)).toMatchObject({ supported: false });
    }
    const rule = classifyDr(spell(), false);
    for (const duration of [-1, NaN, 1.5]) expect(pvpDuration(rule, duration, 0)).toBeNull();
    expect(pvpDuration(rule, 10001, 2)).toBe(2500);
    expect(pvpDuration(rule, 1000, -1)).toBeNull();
  });
});
