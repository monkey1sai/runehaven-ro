/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import levelSourceText from '../../docs/research/wow-balance-skills-leveling-20261021/inputs/level-sources.json?raw';
import { frozenProbe, levelingProbe, roSkillProbe, roStudy, SourceSession, sourceSkills, WOW_BASE_XP_THRESHOLDS } from '../../src/systems/sourceStudy';

const stats = { str: 33, agi: 40, vit: 20, int: 15, dex: 30, luk: 31 };
const actor = (s: SourceSession, id = 'player') => s.snapshot().actors.find(a => a.id === id)!;

describe('RO source study subset', () => {
  it('reuses naked job-derived stats without modifying input', () => {
    const result = roStudy(stats, 30, 1, 'swordsman');
    expect(result.derived.statusAtk).toBe(54);
    expect([result.derived.matkMin, result.derived.matkMax]).toEqual([19, 24]);
    expect(result.derived.hit).toBe(60); expect(result.derived.flee).toBe(70);
    expect(result.castTimeRatio).toBe(0.8);
    expect(result.legalBuildValidated).toBe(false);
    expect(roStudy(stats, 30, 50, 'swordsman').derived.totalStats.str).toBe(40);
    expect(stats.str).toBe(33);
  });
  it('shows six-stat physical, magical, defense and timing effects independently', () => {
    const base = roStudy(stats, 30, 1, 'magician').derived;
    const changed = (key: keyof typeof stats, value = 80) => roStudy({ ...stats, [key]: value }, 30, 1, 'magician').derived;
    expect(changed('str').statusAtk).toBeGreaterThan(base.statusAtk);
    expect(changed('int').matkMin).toBeGreaterThan(base.matkMin);
    expect(changed('vit').maxHp).toBeGreaterThan(base.maxHp);
    expect(changed('agi').attackIntervalMs).toBeLessThan(base.attackIntervalMs);
    expect(changed('dex', 150).castTimeReductionRatio).toBe(1);
    expect(changed('luk').cri).toBeGreaterThan(base.cri);
    expect(roStudy({ ...stats, dex: 200 }, 99, 50, 'magician').castTimeRatio).toBe(0);
  });
  it('preserves source integer truncation and does not add MATK to Heal', () => {
    expect(roSkillProbe(stats, 30, 5)).toMatchObject({ landmineBaseDamage: 603, blitzBeatBaseTerm: 100, healBaseAmount: 220, steelCrowRank: 0 });
    const highInt = roSkillProbe({ ...stats, int: 100 }, 99, 10);
    expect(highInt.healBaseAmount).toBe(24 * 84);
    expect(highInt.landmineBaseDamage).toBeNull();
    expect(highInt.landmineRankSupported).toBe(false);
  });
  it.each(['swordsman', 'magician'] as const)('accepts total status values including JobLv50 bonuses for %s', job => {
    const base = { str: 200, agi: 200, vit: 200, int: 200, dex: 200, luk: 200 };
    const total = roStudy(base, 99, 50, job).derived.totalStats;
    expect(Math.max(...Object.values(total))).toBeGreaterThan(200);
    expect(roSkillProbe(total, 99, 5)).toMatchObject({
      landmineBaseDamage: Math.trunc(5 * (total.dex + 75) * (100 + total.int) / 100),
      blitzBeatBaseTerm: (Math.trunc(total.dex / 10) + Math.trunc(total.int / 2) + 40) * 2,
      healBaseAmount: Math.trunc((99 + total.int) / 8) * 44,
    });
  });
  it('rejects invalid levels, stats, jobs and nonfinite inputs', () => {
    for (const value of [NaN, Infinity, 0, 201, 1.5]) expect(() => roStudy({ ...stats, str: value }, 30, 1, 'swordsman')).toThrow(RangeError);
    expect(() => roStudy(stats, 100, 1, 'swordsman')).toThrow(RangeError);
    expect(() => roStudy(stats, 1, 51, 'swordsman')).toThrow(RangeError);
    expect(() => roStudy(stats, 1, 1, 'mage' as never)).toThrow(RangeError);
    expect(() => roSkillProbe(stats, 1, 0)).toThrow(RangeError);
    for (const value of [NaN, Infinity, 0, 1001, 1.5]) expect(() => roSkillProbe({ ...stats, int: value }, 30, 5)).toThrow(RangeError);
    expect(() => roSkillProbe(stats, 100, 5)).toThrow(RangeError);
  });
});

describe('frozen conditional calculation', () => {
  it('requires frozen, including with glyph and Shatter; a slow is not frozen', () => {
    expect(frozenProbe(100, false, true, true, 3, 10)).toMatchObject({ damage: 100, critChance: 10, multiplier: 1, critBonusPercentagePoints: 0 });
    expect(frozenProbe(100, true, false, true, 0, 10).damage).toBe(300);
    expect(frozenProbe(100, true, true, false, 0, 10).damage).toBe(300);
    expect(frozenProbe(100, true, true, true, 3, 60)).toMatchObject({ damage: 400, critChance: 100, critBonusPercentagePoints: 50 });
    expect([0, 1, 2, 3].map(rank => frozenProbe(100, true, false, false, rank, 0).critChance)).toEqual([0, 17, 34, 50]);
  });
  it('rejects invalid probes', () => {
    expect(() => frozenProbe(NaN, true, false, false, 0, 0)).toThrow(RangeError);
    expect(() => frozenProbe(100, true, false, false, 4, 0)).toThrow(RangeError);
    expect(() => frozenProbe(100, true, false, false, 0, 101)).toThrow(RangeError);
  });
});

describe('XP arithmetic only', () => {
  it('matches all 79 pinned base SQL rows, not just the sum', () => {
    const input = JSON.parse(levelSourceText) as { sources: { excerpts: { text: string }[] }[] };
    const texts = input.sources.flatMap(s => s.excerpts.map(e => e.text));
    const sql = texts.find((s: string) => s.startsWith('INSERT INTO `player_xp_for_level` VALUES'))!;
    const rows = Array.from(sql.matchAll(/\((\d+),(\d+)\)/g), m => [Number(m[1]), Number(m[2])]);
    expect(rows.map(r => r[0])).toEqual(Array.from({ length: 79 }, (_, i) => i + 1));
    expect(WOW_BASE_XP_THRESHOLDS).toEqual(rows.map(r => r[1]));
    expect(WOW_BASE_XP_THRESHOLDS.reduce((sum, n) => sum + n, 0)).toBe(24067200);
  });
  it('consumes multiple thresholds and preserves remainder without awarding anything', () => {
    expect(levelingProbe(1, 300, 1250)).toMatchObject({ level: 3, xp: 250, levelsGained: 2, capped: false, nextThreshold: 1400 });
    expect(levelingProbe(79, 0, 1670800)).toMatchObject({ level: 80, xp: 0, capped: true, nextThreshold: null });
    expect(levelingProbe(80, 0, 100).xp).toBe(100);
    expect(levelingProbe(1, 0, 31, [10, 20])).toMatchObject({ level: 3, xp: 1, capped: true });
  });
  it('rejects invalid thresholds and unsafe arithmetic', () => {
    for (const table of [[], [0], [NaN], [-1], new Array<number>(2)]) expect(() => levelingProbe(1, 0, 1, table)).toThrow(RangeError);
    expect(() => levelingProbe(0, 0, 1)).toThrow(RangeError);
    expect(() => levelingProbe(1, Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
    expect(() => levelingProbe(1, 0, -1)).toThrow(RangeError);
  });
});

describe('source candidate session', () => {
  it('exposes source/original evidence, fixed clocks and role-limited commands', () => {
    const s = new SourceSession('mage');
    expect(actor(s, 'enemy').cast?.endsAt).toBe(3000);
    expect(s.snapshot()).toMatchObject({ frozenIntegrated: false, rewardsEnabled: false, status: 'running' });
    expect(s.cast('pummel')).toEqual({ ok: false, reason: 'skill' });
    expect(sourceSkills('mage').find(x => x.id === 'frostbolt')).toMatchObject({ castMs: 3000, gcdMs: 1500, cost: 110, evidence: 'raw-source-candidate' });
    expect(sourceSkills('warrior').find(x => x.id === 'pummel')).toMatchObject({ cooldownMs: 10000, cost: 100 });
    expect(s.cast('ice-lance').ok).toBe(true);
    expect(actor(s).resource).toBe(940); expect(actor(s, 'enemy').health).toBe(900);
    expect(actor(s, 'enemy').auras).toEqual([]);
  });
  it('interrupts a cast and locks the matching school; empty interrupt still spends resource and cooldown', () => {
    const s = new SourceSession('warrior'); s.step(1000);
    expect(s.cast('pummel').ok).toBe(true);
    expect(actor(s, 'enemy').cast).toBeNull(); expect(actor(s, 'enemy').schoolLocks.frost).toBe(5000);
    expect(actor(s).resource).toBe(900);
    expect(s.cast('pummel')).toEqual({ ok: false, reason: 'cooldown' });
    const miss = new SourceSession('warrior'); miss.step(3000); miss.cast('pummel');
    expect(miss.snapshot().events.some(e => e.type === 'interrupt-missed')).toBe(true);
    expect(actor(miss).resource).toBe(900); expect(actor(miss, 'enemy').schoolLocks.frost).toBeUndefined();
  });
  it('cancels without spending mana and guard halves damage during an in-flight cast', () => {
    const s = new SourceSession('mage'); s.cast('frostbolt'); s.step(500);
    expect(s.cancel().ok).toBe(true); expect(actor(s).resource).toBe(1000);
    expect(s.cast('fire-probe').ok).toBe(true);
    expect(s.cast('guard').ok).toBe(true);
    s.step(2500); expect(actor(s).health).toBe(950);
  });
  it('preserves terminal event order under coarse/fine steps and stops at death', () => {
    const coarse = new SourceSession(); coarse.step(120000);
    const fine = new SourceSession(); for (let i = 0; i < 1200; i++) fine.step(100);
    expect(coarse.snapshot()).toEqual(fine.snapshot());
    expect(coarse.snapshot()).toMatchObject({ status: 'timeout', now: 120000 });
    const killer = new SourceSession();
    for (let i = 0; i < 10; i++) { killer.cast('strike'); killer.step(1500); }
    expect(killer.snapshot().status).toBe('death');
    const before = killer.snapshot(); killer.step(1000);
    expect(killer.snapshot()).toEqual(before); expect(killer.cast('strike').ok).toBe(false);
    expect(killer.cancel().ok).toBe(false);
  });
  it('restarts exactly and returns detached snapshots', () => {
    const s = new SourceSession('mage'); const initial = s.snapshot();
    s.cast('ice-lance'); s.step(1600); s.reset(); expect(s.snapshot()).toEqual(initial);
    initial.actors[0].health = 0; initial.skills[0].cost = 0;
    expect(actor(s).health).toBe(1000); expect(s.snapshot().skills[0].cost).toBe(110);
    expect(() => s.step(-1)).toThrow(RangeError); expect(() => s.step(0.5)).toThrow(RangeError);
    expect(() => s.reset('bad' as never)).toThrow(RangeError);
    expect(s.snapshot().role).toBe('mage');
  });
});
