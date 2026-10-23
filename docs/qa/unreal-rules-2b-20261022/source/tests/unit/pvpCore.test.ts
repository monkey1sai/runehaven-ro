import { describe, expect, it } from 'vitest';
import { PvpCombat, type SkillDefinition, type Effect, type Command } from '../../src/systems/pvp';
import { createPvpLabCombat, PVP_LAB_ACTORS, PVP_LAB_SKILLS } from '../../src/data/pvp/lab';

const make = (id: string, effects: Effect[], overrides: Partial<SkillDefinition> = {}): SkillDefinition => ({
  id, name: id, target: 'enemy', school: ['frost'], castMs: 0, gcdMs: 0, cooldownMs: 0,
  cost: 0, prevention: 'silence', interruptible: true, effects, ...overrides,
});
const control = (id = 'cc', group = 'stun', durationMs = 8000) => make(id, [{ type: 'control', group, durationMs }]);
const cleanse = make('cleanse', [{ type: 'cleanse' }], { target: 'self', prevention: 'none', usableWhileControlled: true });
const actors = [{ id: 'a', name: 'A', maxHealth: 2000, maxResource: 100 }, { id: 'b', name: 'B', maxHealth: 2000, maxResource: 100 }];
const setup = (...skills: SkillDefinition[]) => new PvpCombat({ actors, skills });
const cast = (c: PvpCombat, skillId: string, actorId = 'a', targetId = 'b') => c.execute({ type: 'cast', skillId, actorId, targetId });
const state = (c: PvpCombat, id = 'b') => c.snapshot().actors.find(a => a.id === id)!;

describe('PvP DR: source-derived timing and refcounts', () => {
  it('applies full, half, quarter then immune, without counting immunity as active', () => {
    const c = setup(control(), cleanse);
    for (const duration of [8000, 4000, 2000]) {
      expect(cast(c, 'cc').ok).toBe(true);
      expect(state(c).auras[0].expiresAt - c.snapshot().now).toBe(duration);
      expect(cast(c, 'cleanse', 'b', 'b').ok).toBe(true);
    }
    cast(c, 'cc');
    expect(state(c).auras).toEqual([]);
    expect(state(c).dr).toEqual([{ group: 'stun', level: 3, activeCount: 0, resetAt: 0 }]);
    expect(c.snapshot().events.at(-1)?.type).toBe('control-immune');
  });
  it.each([[14999, 4000], [15000, 4000], [15001, 8000]])('reset after removal + %i ms gives %i ms', (elapsed, expected) => {
    const c = setup(control(), cleanse);
    cast(c, 'cc'); c.advanceTo(1000); cast(c, 'cleanse', 'b', 'b');
    c.advanceTo(1000 + elapsed); cast(c, 'cc');
    expect(state(c).auras[0].expiresAt - c.snapshot().now).toBe(expected);
  });
  it('overlapping same-group spells reset only after final expiry', () => {
    const c = setup(control('long', 'stun', 10000), control('short', 'stun', 2000));
    cast(c, 'long'); c.advanceTo(500); cast(c, 'short');
    expect(state(c).dr[0].activeCount).toBe(2);
    c.advanceTo(1500);
    expect(state(c).dr[0]).toEqual({ group: 'stun', level: 2, activeCount: 1, resetAt: null });
    c.advanceTo(10000);
    expect(state(c).dr[0]).toEqual({ group: 'stun', level: 2, activeCount: 0, resetAt: 10000 });
  });
  it('cleanse removes all overlaps and starts reset at actual removal', () => {
    const c = setup(control('x'), control('y'), cleanse);
    cast(c, 'x'); cast(c, 'y'); c.advanceTo(1234); cast(c, 'cleanse', 'b', 'b');
    expect(state(c).dr[0]).toEqual({ group: 'stun', level: 2, activeCount: 0, resetAt: 1234 });
  });
  it('same spell refreshes its aura and increments DR without leaking refcounts', () => {
    const c = setup(control()); cast(c, 'cc'); c.advanceTo(100); cast(c, 'cc');
    expect(state(c).auras).toHaveLength(1);
    expect(state(c).auras[0].expiresAt).toBe(4100);
    expect(state(c).dr[0].activeCount).toBe(1);
    expect(c.snapshot().events.some(e => e.detail === 'refresh:control:stun')).toBe(true);
  });
  it('tracks different groups independently and selective cleanse preserves the other', () => {
    const c = setup(control('stun'), control('poly', 'disorient'), make('break-stun', [{ type: 'cleanse', group: 'stun' }], { target: 'self', usableWhileControlled: true }));
    cast(c, 'stun'); cast(c, 'poly'); cast(c, 'break-stun', 'b', 'b');
    expect(state(c).auras.map(x => x.group)).toEqual(['disorient']);
    expect(state(c).dr.map(x => [x.group, x.level, x.activeCount])).toEqual([['stun', 1, 0], ['disorient', 1, 1]]);
  });
  it.each([[3, [3, 1, 0]], [5, [5, 2, 1]]])('truncates odd %i ms durations and never activates a zero-duration aura', (base, expected) => {
    const c = setup(control('odd', 'stun', base as number), cleanse);
    for (const [index, duration] of (expected as number[]).entries()) {
      cast(c, 'odd');
      expect(state(c).auras.map(x => x.expiresAt - c.snapshot().now)).toEqual(duration > 0 ? [duration] : []);
      expect(state(c).dr[0].activeCount).toBe(duration > 0 ? 1 : 0);
      expect(state(c).dr[0].level).toBe(index + 1);
      if (!duration) expect(state(c).dr[0].resetAt).toBe(0);
      cast(c, 'cleanse', 'b', 'b');
    }
  });
});

describe('casts, cooldowns, interrupts and resources', () => {
  const bolt = make('bolt', [{ type: 'damage', amount: 200 }], { castMs: 2000, gcdMs: 1500, cooldownMs: 8000, cost: 40 });
  const kick = make('kick', [{ type: 'interrupt', lockMs: 5000 }], { prevention: 'none', cooldownMs: 10000 });
  it('starts GCD at prepare and personal/category cooldown and cost at launch', () => {
    const c = setup({ ...bolt, categoryId: 'shared', categoryCooldownMs: 4000 });
    cast(c, 'bolt');
    expect(state(c, 'a')).toMatchObject({ resource: 100, gcdUntil: 1500, cooldowns: {}, categoryCooldowns: {} });
    c.advanceTo(2000);
    expect(state(c, 'a')).toMatchObject({ resource: 60, cooldowns: { bolt: 10000 }, categoryCooldowns: { shared: 6000 } });
  });
  it('manual fake-cast spends nothing, clears owned GCD and does not trigger personal CD', () => {
    const c = setup(bolt, kick); cast(c, 'bolt'); c.advanceTo(200);
    expect(c.execute({ type: 'cancel', actorId: 'a' })).toEqual({ ok: true });
    expect(state(c, 'a')).toMatchObject({ cast: null, resource: 100, gcdUntil: 200, cooldowns: {} });
    cast(c, 'kick', 'b', 'a');
    expect(state(c, 'a').schoolLocks).toEqual({});
  });
  it('interrupt clears cast, refunds unspent cost/GCD and locks only cast schools at exact boundary', () => {
    const c = setup({ ...bolt, school: ['frost', 'fire'] }, kick, make('holy', [], { school: ['holy'] }));
    cast(c, 'bolt'); c.advanceTo(100); cast(c, 'kick', 'b', 'a');
    expect(state(c, 'a')).toMatchObject({ cast: null, resource: 100, gcdUntil: 100, schoolLocks: { frost: 5100, fire: 5100 }, cooldowns: {} });
    expect(cast(c, 'bolt')).toEqual({ ok: false, reason: 'school-locked' });
    expect(cast(c, 'holy').ok).toBe(true);
    c.advanceTo(5100); expect(cast(c, 'bolt').ok).toBe(true);
  });
  it('an interrupted caster can immediately start another school with a fresh ordinary GCD', () => {
    const c = setup(bolt, kick, make('holy-response', [{ type: 'damage', amount: 70 }], { school: ['holy'], gcdMs: 1500, cost: 15 }));
    expect(cast(c, 'bolt').ok).toBe(true);
    c.advanceTo(100);
    expect(cast(c, 'kick', 'b', 'a').ok).toBe(true);
    expect(state(c, 'a')).toMatchObject({ cast: null, resource: 100, gcdUntil: 100, schoolLocks: { frost: 5100 }, cooldowns: {} });
    expect(cast(c, 'holy-response')).toEqual({ ok: true });
    expect(state(c, 'a')).toMatchObject({ resource: 85, gcdUntil: 1600, schoolLocks: { frost: 5100 } });
    expect(state(c).health).toBe(1930);
    expect(cast(c, 'holy-response')).toEqual({ ok: false, reason: 'gcd' });
    c.advanceTo(1600);
    expect(cast(c, 'bolt')).toEqual({ ok: false, reason: 'school-locked' });
    expect(state(c, 'a').resource).toBe(85);
    c.advanceTo(2000);
    expect(state(c).health).toBe(1930); // Cancelled frost bolt never lands.
  });
  it.each([{ interruptible: false }, { prevention: 'none' as const }])('does not interrupt or lock an excluded cast %j', overrides => {
    const c = setup({ ...bolt, ...overrides }, kick); cast(c, 'bolt'); cast(c, 'kick', 'b', 'a');
    expect(state(c, 'a').cast?.skillId).toBe('bolt'); expect(state(c, 'a').schoolLocks).toEqual({});
  });
  it('no cast means no school lock', () => {
    const c = setup(kick); cast(c, 'kick'); expect(state(c).schoolLocks).toEqual({});
  });
  it('off-GCD eligibility is explicit, leaves cast GCD ownership and independent CD intact', () => {
    const c = setup(bolt, make('buff', [], { target: 'self', cooldownMs: 9000, usableWhileCasting: true }));
    cast(c, 'bolt'); c.advanceTo(100); cast(c, 'buff', 'a', 'a');
    expect(state(c, 'a').gcdUntil).toBe(1500);
    c.execute({ type: 'cancel', actorId: 'a' });
    expect(state(c, 'a').gcdUntil).toBe(100);
    expect(state(c, 'a').cooldowns.buff).toBe(9100);
  });
  it('shared category blocks sibling and each individual cooldown remains independent', () => {
    const c = setup(make('x', [], { gcdMs: 1500, cooldownMs: 7000, categoryId: 'shared', categoryCooldownMs: 4000 }), make('y', [], { categoryId: 'shared', categoryCooldownMs: 4000 }), make('z', [], { gcdMs: 1500 }));
    cast(c, 'x');
    expect(cast(c, 'z').reason).toBe('gcd');
    expect(cast(c, 'y').reason).toBe('category-cooldown');
    c.advanceTo(4000); expect(cast(c, 'y').ok).toBe(true);
    expect(cast(c, 'x').reason).toBe('cooldown');
    c.advanceTo(7000); expect(cast(c, 'x').reason).toBe('category-cooldown');
    c.advanceTo(8000); expect(cast(c, 'x').ok).toBe(true);
  });
  it('rejects insufficient resource at prepare and rechecks it at launch', () => {
    const c = setup(bolt, make('spend', [], { cost: 80, usableWhileCasting: true }));
    cast(c, 'bolt'); c.advanceTo(100); cast(c, 'spend'); c.advanceTo(2000);
    expect(state(c, 'a').resource).toBe(20); expect(state(c, 'a').cooldowns.bolt).toBeUndefined();
    expect(state(c).health).toBe(2000); expect(c.snapshot().events.at(-1)?.detail).toBe('resource');
    const before = c.snapshot(); expect(cast(c, 'bolt').reason).toBe('resource'); expect(c.snapshot()).toEqual(before);
  });
});

describe('control, damage and deterministic ordering', () => {
  it('control cancels preparation; only explicitly allowed cleanse can act and uses normal cooldown', () => {
    const c = setup(control(), make('bolt', [], { castMs: 2000 }), { ...cleanse, cooldownMs: 120000 });
    cast(c, 'bolt', 'b', 'a'); cast(c, 'cc');
    expect(state(c).cast).toBeNull(); expect(cast(c, 'bolt', 'b', 'a').reason).toBe('controlled');
    expect(cast(c, 'cleanse', 'b', 'b').ok).toBe(true);
    expect(state(c).auras).toEqual([]); expect(state(c).cooldowns.cleanse).toBe(120000);
  });
  it('reads attack/defense modifiers at impact and expires them before impact at equal timestamp', () => {
    const bolt = make('bolt', [{ type: 'damage', amount: 200 }], { castMs: 2000 });
    const buff = make('burst', [{ type: 'modifier', kind: 'attack', multiplier: 1.5, durationMs: 4000 }], { target: 'self', usableWhileCasting: true });
    const guard = make('guard', [{ type: 'modifier', kind: 'defense', multiplier: .5, durationMs: 2000 }], { target: 'self' });
    const c = setup(bolt, buff, guard); cast(c, 'guard', 'b', 'b'); cast(c, 'bolt'); c.advanceTo(500); cast(c, 'burst', 'a', 'a');
    c.advanceTo(2000); expect(state(c).health).toBe(1700);
    const d = setup(bolt, buff, { ...guard, effects: [{ type: 'modifier', kind: 'defense', multiplier: .5, durationMs: 3000 }] });
    cast(d, 'guard', 'b', 'b'); cast(d, 'bolt'); cast(d, 'burst', 'a', 'a'); d.advanceTo(2000);
    expect(state(d).health).toBe(1850);
  });
  it('same-time external interrupt is too late once advance has launched the cast', () => {
    const c = setup(make('bolt', [{ type: 'damage', amount: 200 }], { castMs: 1000 }), make('kick', [{ type: 'interrupt', lockMs: 5000 }]));
    cast(c, 'bolt'); c.advanceTo(1000); cast(c, 'kick', 'b', 'a');
    expect(state(c).health).toBe(1800); expect(state(c, 'a').schoolLocks).toEqual({});
  });
  it('death removes auras, cancels cast and prevents subsequent actions', () => {
    const c = setup(make('kill', [{ type: 'damage', amount: 9999 }]), make('bolt', [], { castMs: 1000 }), make('guard', [{ type: 'modifier', kind: 'defense', multiplier: 1, durationMs: 3000 }], { target: 'self' }));
    cast(c, 'guard', 'b', 'b'); cast(c, 'bolt', 'b', 'a'); cast(c, 'kill');
    expect(state(c)).toMatchObject({ health: 0, cast: null, auras: [] });
    expect(cast(c, 'kill', 'b', 'a').reason).toBe('dead');
  });
  it('one advance and arbitrary split advances produce identical full snapshots', () => {
    const skills = [control(), make('hit', [{ type: 'damage', amount: 90 }], { castMs: 9000 })];
    const a = setup(...skills), b = setup(...skills);
    for (const c of [a, b]) { cast(c, 'cc'); cast(c, 'hit'); }
    a.advanceTo(10000); for (const t of [1, 777, 8000, 8001, 9000, 10000]) b.advanceTo(t);
    expect(a.snapshot()).toEqual(b.snapshot());
  });
});

describe('defensive API and synthetic fixture', () => {
  it('treats prototype-named personal cooldown IDs as ordinary own keys', () => {
    const c = setup(make('toString', [], { cooldownMs: 8000 }));
    expect(cast(c, 'toString')).toEqual({ ok: true });
    expect(state(c, 'a').cooldowns.toString).toBe(8000);
    expect(cast(c, 'toString')).toEqual({ ok: false, reason: 'cooldown' });
    const snap = c.snapshot(); snap.actors[0].cooldowns['toString' as string] = 0;
    expect(cast(c, 'toString').reason).toBe('cooldown');
    c.advanceTo(8000); expect(cast(c, 'toString').ok).toBe(true);
  });
  it('treats prototype-named category IDs as ordinary own keys', () => {
    const c = setup(make('x', [], { categoryId: 'valueOf', categoryCooldownMs: 4000 }), make('y', [], { categoryId: 'valueOf', categoryCooldownMs: 4000 }));
    expect(cast(c, 'x').ok).toBe(true);
    expect(state(c, 'a').categoryCooldowns.valueOf).toBe(4000);
    expect(cast(c, 'y')).toEqual({ ok: false, reason: 'category-cooldown' });
    const snap = c.snapshot(); snap.actors[0].categoryCooldowns['valueOf' as string] = 0;
    expect(cast(c, 'y').reason).toBe('category-cooldown');
    c.advanceTo(4000); expect(cast(c, 'y').ok).toBe(true);
  });
  it('treats prototype-named school locks as ordinary own keys', () => {
    const c = setup(make('bolt', [], { school: ['toString', 'valueOf'], castMs: 2000 }), make('kick', [{ type: 'interrupt', lockMs: 5000 }], { prevention: 'none' }));
    cast(c, 'bolt'); c.advanceTo(100); cast(c, 'kick', 'b', 'a');
    expect(state(c, 'a').schoolLocks.toString).toBe(5100);
    expect(state(c, 'a').schoolLocks.valueOf).toBe(5100);
    expect(cast(c, 'bolt')).toEqual({ ok: false, reason: 'school-locked' });
    const snap = c.snapshot(); snap.actors[0].schoolLocks['toString' as string] = 0;
    expect(cast(c, 'bolt').reason).toBe('school-locked');
    c.advanceTo(5100); expect(cast(c, 'bolt').ok).toBe(true);
  });
  it('isolates snapshots and caller-owned config deeply', () => {
    const config = { actors: structuredClone(actors), skills: [control()] };
    const c = new PvpCombat(config); config.skills[0].effects = []; config.actors[0].id = 'changed';
    cast(c, 'cc'); const snap = c.snapshot(); snap.actors[1].auras[0].group = 'changed'; snap.actors[1].dr[0].level = 99; snap.events.length = 0;
    expect(state(c).auras[0].group).toBe('stun'); expect(state(c).dr[0].level).toBe(1); expect(c.snapshot().events.length).toBeGreaterThan(0);
  });
  it('invalid commands/time do not mutate state', () => {
    const c = setup(control()); const before = c.snapshot();
    for (const command of [{ type: 'dispel', actorId: 'a', targetId: 'b' }, { type: 'cast', actorId: 'unknown', skillId: 'cc' }, { type: 'cast', actorId: 'a', skillId: 'unknown' }, { type: 'cast', actorId: 'a', skillId: 'cc', targetId: 'a' }, { type: 'cancel', actorId: 'a' }]) expect(c.execute(command as Command).ok).toBe(false);
    for (const t of [-1, NaN, Infinity]) expect(() => c.advanceTo(t)).toThrow();
    expect(c.snapshot()).toEqual(before);
  });
  it('rejects duplicate IDs, unsafe record keys, negative effects and unsupported channel data', () => {
    expect(() => new PvpCombat({ actors: [actors[0], actors[0]], skills: [] })).toThrow();
    expect(() => setup(control(), control())).toThrow();
    expect(() => setup(make('__proto__', []))).toThrow();
    expect(() => setup(make('bad', [{ type: 'interrupt', lockMs: -1 }]))).toThrow();
    expect(() => setup({ ...control(), channelMs: 2000 } as SkillDefinition)).toThrow();
    expect(() => setup({ ...control(), cost: NaN })).toThrow();
    expect(() => setup({ ...control(), castMs: 1, usableWhileCasting: true })).toThrow();
    expect(() => setup({ ...control(), target: 'self' })).toThrow();
    for (const exclusiveKey of ['', 'constructor', '__proto__', 123]) {
      expect(() => setup(make('bad-exclusive', [{ type: 'control', group: 'stun', durationMs: 1000, exclusiveKey } as Effect]))).toThrow();
    }
  });
  it('rejects fractional or unsafe millisecond fields without changing time', () => {
    const c = setup(control());
    for (const value of [.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => c.advanceTo(value)).toThrow();
      for (const field of ['castMs', 'gcdMs', 'cooldownMs', 'categoryCooldownMs']) {
        expect(() => setup({ ...control(), categoryId: 'group', [field]: value })).toThrow();
      }
      expect(() => setup(make('cc', [{ type: 'control', group: 'stun', durationMs: value }]))).toThrow();
      expect(() => setup(make('kick', [{ type: 'interrupt', lockMs: value }]))).toThrow();
      expect(() => setup(make('buff', [{ type: 'modifier', kind: 'attack', multiplier: 1.5, durationMs: value }]))).toThrow();
    }
    expect(c.snapshot().now).toBe(0);
  });
  it('rejects multi-control spell data instead of advancing DR per aura effect', () => {
    const stun: Effect = { type: 'control', group: 'stun', durationMs: 1000 };
    const disorient: Effect = { type: 'control', group: 'disorient', durationMs: 2000 };
    expect(() => setup(make('double-same-group', [stun, stun]))).toThrow();
    expect(() => setup(make('double-other-group', [stun, disorient]))).toThrow();
    const c = setup(make('damage-and-control', [{ type: 'damage', amount: 80 }, stun]));
    expect(cast(c, 'damage-and-control')).toEqual({ ok: true });
    expect(state(c).health).toBe(1920);
    expect(state(c).dr).toEqual([{ group: 'stun', level: 1, activeCount: 1, resetAt: null }]);
  });
  it('lab exposes two synthetic actors and expected attack/defense exchange', () => {
    expect(PVP_LAB_ACTORS.map(a => a.id)).toEqual(['sentinel', 'arcanist']);
    expect(PVP_LAB_SKILLS).toHaveLength(9);
    const c = createPvpLabCombat();
    cast(c, 'burst', 'sentinel', 'sentinel'); cast(c, 'guard', 'arcanist', 'arcanist'); cast(c, 'bolt', 'sentinel', 'arcanist'); c.advanceTo(2000);
    expect(state(c, 'arcanist').health).toBe(1850); expect(state(c, 'sentinel').resource).toBe(950);
  });
});
