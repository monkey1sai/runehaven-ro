import { describe, expect, it } from 'vitest';
import { SourceDuel, type SpellbookRestrictions } from '../../src/systems/pvp/profiles';

describe('constrained source profile qualification', () => {
  it.each([853, 10308])('replaces overlapping HoJ rank-chain aura across casters with rank %i', rank => {
    const duel = new SourceDuel('paladin');
    expect(duel.cast('p1', 10308, 'mage')).toEqual({ ok: true });
    duel.advanceTo(1000);
    expect(duel.cast('p2', rank, 'mage')).toEqual({ ok: true });
    const target = duel.snapshot().actors.find(a => a.id === 'mage')!;
    const end = rank === 853 ? 2500 : 4000;
    expect(target.auras).toHaveLength(1);
    expect(target.auras[0]).toMatchObject({ sourceId: 'p2', skillId: `ac:${rank}`, expiresAt: end });
    expect(target.dr[0]).toMatchObject({ level: 2, activeCount: 1, resetAt: null });
    duel.advanceTo(end);
    expect(duel.snapshot().actors.find(a => a.id === 'mage')!).toMatchObject({ auras: [], dr: [{ level: 2, activeCount: 0, resetAt: end }] });
    expect(duel.probe('mage', 'cast', 'p1')).toEqual({ ok: true });
    duel.advanceTo(end + 15000);
    expect(duel.cast('p3', 10308, 'mage')).toEqual({ ok: true });
    expect(duel.snapshot().actors.find(a => a.id === 'mage')!.auras[0].expiresAt).toBe(end + 16500);
    duel.advanceTo(end + 31501);
    expect(duel.cast('p4', 10308, 'mage')).toEqual({ ok: true });
    expect(duel.snapshot().actors.find(a => a.id === 'mage')!.auras[0].expiresAt).toBe(end + 37501);
  });
  it('does not remove the live HoJ aura when the fourth overlapping hit is DR immune', () => {
    const duel = new SourceDuel('paladin');
    for (let i = 0; i < 4; i++) {
      duel.advanceTo(i * 1000);
      expect(duel.cast(`p${i+1}`, 10308, 'mage')).toEqual({ ok: true });
    }
    const target = duel.snapshot().actors.find(a => a.id === 'mage')!;
    expect(target.auras).toHaveLength(1);
    expect(target.auras[0]).toMatchObject({ sourceId: 'p3', expiresAt: 3500 });
    expect(target.dr[0]).toMatchObject({ level: 3, activeCount: 1, resetAt: null });
    expect(duel.snapshot().events.at(-1)).toMatchObject({ type: 'control-immune', actorId: 'p4' });
    duel.advanceTo(3500);
    expect(duel.snapshot().actors.find(a => a.id === 'mage')!.dr[0]).toMatchObject({ activeCount: 0, resetAt: 3500 });
  });
  it.each([
    ['exists', false, 'unlearned-spell'],
    ['removed', true, 'removed-spell'],
    ['active', false, 'inactive-spell'],
    ['currentSpec', false, 'wrong-spec'],
    ['passive', true, 'passive-spell'],
  ] as const)('rejects spellbook %s before dispatch', (field, value, reason) => {
    const duel = new SourceDuel('rogue', { p1: { 1766: { [field]: value } } });
    const before = duel.snapshot();
    expect(duel.cast('p1', 1766, 'mage')).toEqual({ ok: false, reason });
    expect(duel.snapshot()).toEqual(before);
  });
  it('rejects fixture overrides that inject unknown actors, spells or permissive values', () => {
    const fixtures: SpellbookRestrictions[] = [{ missing: { 1766: { active: false } } }, { p1: { 6552: { active: false } } },
      { p1: { 999999: { active: false } } }, { p1: { 1766: { active: true } } }];
    for (const overrides of fixtures) {
      expect(() => new SourceDuel('rogue', overrides)).toThrow('Invalid spellbook override');
    }
  });
  it('deep clones spellbook qualification and fixture input', () => {
    const overrides = { p1: { 1766: { active: false } } };
    const duel = new SourceDuel('rogue', overrides);
    overrides.p1[1766].active = true;
    const profiles = duel.profiles();
    expect(profiles[0].spellbook[1766]).toEqual({ exists: true, removed: false, active: false, currentSpec: true, passive: false });
    profiles[0].spellbook[1766].active = true;
    expect(duel.cast('p1', 1766, 'mage')).toEqual({ ok: false, reason: 'inactive-spell' });
  });
  it('rejects unknown actor/spell, wrong class and unlearned rank before core dispatch', () => {
    const duel = new SourceDuel('rogue');
    expect(duel.cast('missing', 1766, 'mage')).toMatchObject({ ok: false, reason: 'actor' });
    expect(duel.cast('p1', 999999, 'mage')).toMatchObject({ ok: false, reason: 'unknown-spell' });
    expect(duel.cast('mage', 1766, 'p1')).toMatchObject({ ok: false, reason: 'class' });
    expect(duel.cast('p1', 6552, 'mage')).toMatchObject({ ok: false, reason: 'class' });
    expect(duel.cast('mage', 118, 'p1')).toMatchObject({ ok: false, reason: 'unlearned-spell' });
    expect(duel.snapshot().events).toEqual([]);
  });
  it('does not execute Polymorph when necessary whole-spell behavior is absent', () => {
    const duel = new SourceDuel('rogue');
    expect(duel.cast('mage', 12826, 'p1')).toMatchObject({ ok: false, reason: 'catalog-only' });
    expect(duel.snapshot().actors.map(a => a.resource)).toEqual([100, 10000]);
    expect(duel.snapshot().events).toEqual([]);
  });
  it('validates player target, fixed LOS/range/facing, stance and immutable context', () => {
    const duel = new SourceDuel('warrior');
    expect(duel.cast('p1', 6552, 'p1')).toMatchObject({ ok: false, reason: 'target' });
    for (const bad of [{ los: false }, { distanceYards: 100 }, { facing: false }, { targetKind: 'npc' }, { stance: 0 }, { powerType: 3 }]) {
      expect(duel.cast('p1', 6552, 'mage', bad)).toMatchObject({ ok: false });
    }
    const copy = duel.profiles(); copy[0].knownSpells.length = 0;
    expect(duel.profiles()[0].knownSpells).toContain(6552);
    expect(duel.snapshot().events).toEqual([]);
  });
  it('labels and executes the synthetic cast probe separately, with real cancellation', () => {
    const duel = new SourceDuel('rogue');
    expect(duel.probe('p1', 'cast')).toMatchObject({ ok: false });
    expect(duel.probe('mage', 'cast', 'p1')).toEqual({ ok: true });
    expect(duel.snapshot().actors.find(a => a.id === 'mage')?.cast?.skillId).toBe('probe:cast');
    duel.advanceTo(100);
    expect(duel.probe('mage', 'cancel')).toEqual({ ok: true });
    expect(duel.snapshot().actors.find(a => a.id === 'mage')?.cast).toBeNull();
    expect(duel.snapshot().events.at(-1)?.detail).toBe('manual');
  });
});

// Fixed study actors: player targets at 3yd, LOS/facing true; guaranteed hit,
// no immunity/equipment/talents/glyphs/haste or regeneration. This does not
// assert complete WoW characters or class learnability.
describe('source spell integration under fixed study preconditions', () => {
  const actor = (duel: SourceDuel, id: string) => duel.snapshot().actors.find(a => a.id === id)!;
  it.each([[853, 3000], [5588, 4000], [5589, 5000], [10308, 6000]])('executes HoJ %i with its source rank duration', (id, duration) => {
    const duel = new SourceDuel('paladin');
    expect(duel.cast('p1', id, 'mage')).toEqual({ ok: true });
    expect(actor(duel, 'p1')).toMatchObject({ resource: 9700, gcdUntil: 1500, categoryCooldowns: { 'ac:32': 60000 } });
    expect(actor(duel, 'mage').auras).toMatchObject([{ sourceId: 'p1', expiresAt: duration, kind: 'control' }]);
    const before = duel.snapshot();
    const otherRank = id === 853 ? 5588 : 853;
    expect(duel.cast('p1', otherRank, 'p2')).toEqual({ ok: false, reason: 'category-cooldown' });
    expect(duel.snapshot()).toEqual(before);
  });
  it('shares HoJ DR across casters but isolates targets, with fourth-hit immunity', () => {
    const duel = new SourceDuel('paladin');
    expect(duel.cast('p1', 853, 'mage').ok).toBe(true);
    duel.advanceTo(3000);
    expect(duel.cast('p2', 5588, 'mage').ok).toBe(true);
    expect(actor(duel, 'mage').auras[0].expiresAt).toBe(5000);
    duel.advanceTo(5000);
    expect(duel.cast('p3', 5589, 'mage').ok).toBe(true);
    expect(actor(duel, 'mage').auras[0].expiresAt).toBe(6250);
    duel.advanceTo(6250);
    expect(duel.cast('p4', 10308, 'mage').ok).toBe(true);
    expect(actor(duel, 'mage').auras).toEqual([]);
    expect(duel.snapshot().events.at(-1)?.type).toBe('control-immune');
    duel.advanceTo(60000);
    expect(duel.cast('p1', 10308, 'p2').ok).toBe(true);
    expect(actor(duel, 'p2').auras[0].expiresAt).toBe(66000);
  });
  it.each([[18000, 1500], [18001, 3000]])('resets HoJ DR only strictly beyond 15s at %i', (time, duration) => {
    const duel = new SourceDuel('paladin');
    expect(duel.cast('p1', 853, 'mage').ok).toBe(true);
    duel.advanceTo(time);
    expect(duel.cast('p2', 853, 'mage').ok).toBe(true);
    expect(actor(duel, 'mage').auras[0].expiresAt).toBe(time + duration);
  });
  it.each([
    ['rogue', 1766, 25, 5000, 'ac:88'], ['warrior', 6552, 100, 4000, 'ac:0'],
  ] as const)('%s interrupts frost and rejects a locked probe without state changes', (kind, id, cost, lock, category) => {
    const duel = new SourceDuel(kind);
    expect(duel.probe('mage', 'cast', 'p1').ok).toBe(true);
    duel.advanceTo(100);
    expect(duel.cast('p1', id, 'mage')).toEqual({ ok: true });
    expect(actor(duel, 'p1').resource).toBe((kind === 'rogue' ? 100 : 1000) - cost);
    expect(actor(duel, 'p1').gcdUntil).toBe(0);
    expect(duel.profiles()[0]).toMatchObject({ stance: kind === 'warrior' ? 19 : 0, powerType: kind === 'warrior' ? 1 : 3 });
    expect(duel.snapshot().events).toContainEqual({ at: 100, type: 'interrupted', actorId: 'p1', targetId: 'mage', skillId: `ac:${id}`, detail: 'frost' });
    if (category !== 'ac:0') expect(actor(duel, 'p1').categoryCooldowns[category]).toBe(10100);
    expect(actor(duel, 'mage')).toMatchObject({ cast: null, schoolLocks: { frost: 100 + lock } });
    const before = duel.snapshot();
    expect(duel.probe('mage', 'cast', 'p1')).toEqual({ ok: false, reason: 'school-locked' });
    expect(duel.snapshot()).toEqual(before);
    duel.advanceTo(100 + lock);
    expect(duel.probe('mage', 'cast', 'p1').ok).toBe(true);
  });
  it.each(['rogue', 'warrior'] as const)('%s empty interrupts and fake casts still spend cost and cooldown', kind => {
    const id = kind === 'rogue' ? 1766 : 6552;
    const cost = kind === 'rogue' ? 25 : 100;
    const maximum = kind === 'rogue' ? 100 : 1000;
    for (const fakeCast of [false, true]) {
      const duel = new SourceDuel(kind);
      if (fakeCast) {
        expect(duel.probe('mage', 'cast', 'p1').ok).toBe(true);
        duel.advanceTo(100);
        expect(duel.probe('mage', 'cancel').ok).toBe(true);
      }
      expect(duel.cast('p1', id, 'mage').ok).toBe(true);
      expect(actor(duel, 'p1').resource).toBe(maximum - cost);
      expect(duel.snapshot().events.at(-1)?.type).toBe('interrupt-missed');
      expect(actor(duel, 'mage').schoolLocks).toEqual({});
      expect(Math.max(...Object.values(actor(duel, 'p1').cooldowns), ...Object.values(actor(duel, 'p1').categoryCooldowns))).toBe((fakeCast ? 100 : 0) + 10000);
      const before = duel.snapshot();
      expect(duel.cast('p1', id, 'mage').ok).toBe(false);
      expect(duel.snapshot()).toEqual(before);
      duel.advanceTo((fakeCast ? 100 : 0) + 10000);
      expect(duel.cast('p1', id, 'mage').ok).toBe(true);
    }
  });
  it.each(['rogue', 'warrior', 'paladin'] as const)('%s resource exhaustion rejects without changing state', kind => {
    const duel = new SourceDuel(kind);
    const id = kind === 'rogue' ? 1766 : kind === 'warrior' ? 6552 : 853;
    const casts = kind === 'rogue' ? 4 : kind === 'warrior' ? 10 : 33;
    const cooldown = kind === 'paladin' ? 60000 : 10000;
    for (let i = 0; i < casts; i++) {
      duel.advanceTo(i * cooldown);
      expect(duel.cast('p1', id, 'mage').ok).toBe(true);
    }
    duel.advanceTo(casts * cooldown);
    const before = duel.snapshot();
    expect(duel.cast('p1', id, 'mage')).toEqual({ ok: false, reason: 'resource' });
    expect(duel.snapshot()).toEqual(before);
  });
});
