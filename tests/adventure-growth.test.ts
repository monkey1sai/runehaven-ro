import { describe, expect, it } from 'vitest';
import {
  ADVENTURE_EXPERIENCE, awardAdventureExperience, isAdventureGrowth, isAdventureSkillAvailable,
  learnAdventureSkill, normalizeAdventureGrowth, readAdventureGrowth, spendAdventureStatPoint,
} from '../src/scenes/harbor/adventure-growth';
import { HARBOR_JOBS, type HarborJob } from '../src/scenes/harbor/character-profile';
import { SIX_STAT_KEYS } from '../src/config/sixStatPvp';

const base = 'barbarian';
const start = () => normalizeAdventureGrowth(base, undefined);
const reward = { baseXp: 100, jobXp: 60 };

describe('adventure growth', () => {
  it('starts independently of historical victories and keeps only owned progression data', () => {
    const initial = normalizeAdventureGrowth(base, { wins: 300, ringTier: 2, gear: 'alternate' });
    expect(initial).toEqual(start());
    expect(readAdventureGrowth(base, initial)).toMatchObject({
      baseLevel: 1, jobLevel: 1, nextBaseXp: 100, nextJobXp: 60, statPoints: 0, skillPoints: 0,
    });
    const normalized = normalizeAdventureGrowth(base, initial);
    expect(normalized).toEqual(initial);
    expect(normalized.stats).not.toBe(initial.stats);
    expect(normalized.learnedSkills).not.toBe(initial.learnedSkills);
  });

  it.each(['base', 'job'] as const)('applies each %s level exactly at its cumulative threshold', lane => {
    const track = ADVENTURE_EXPERIENCE[lane];
    const xpKey = lane === 'base' ? 'baseXp' : 'jobXp';
    const levelKey = lane === 'base' ? 'baseLevel' : 'jobLevel';
    const nextKey = lane === 'base' ? 'nextBaseXp' : 'nextJobXp';
    const progressKey = lane === 'base' ? 'baseProgressXp' : 'jobProgressXp';
    const goalKey = lane === 'base' ? 'baseGoalXp' : 'jobGoalXp';
    for (let index = 1; index < track.length; index++) {
      const threshold = track[index];
      const getView = (xp: number) => readAdventureGrowth(base, { ...start(), [xpKey]: xp });
      const before = getView(threshold - 1);
      const at = getView(threshold);
      expect(before[levelKey]).toBe(index);
      expect(before[progressKey]).toBe((before[goalKey] ?? 0) - 1);
      expect(before[nextKey]).toBe(threshold);
      expect(at[levelKey]).toBe(index + 1);
      expect(at[progressKey]).toBe(0);
      expect(at[nextKey]).toBe(track[index + 1]);
      if (at[nextKey] !== undefined) expect(getView(threshold + 1)[progressKey]).toBe(1);
    }
  });

  it('caps experience and awards only valid whole nonnegative amounts on each track', () => {
    const invalid = awardAdventureExperience(start(), { baseXp: -100, jobXp: NaN });
    expect(invalid).toEqual(start());
    const baseOnly = awardAdventureExperience(start(), { baseXp: 240, jobXp: 1.5 });
    expect(readAdventureGrowth(base, baseOnly)).toMatchObject({ baseLevel: 3, jobLevel: 1, statPoints: 6, skillPoints: 0 });
    const capped = awardAdventureExperience(start(), { baseXp: Number.MAX_SAFE_INTEGER, jobXp: Number.MAX_SAFE_INTEGER });
    expect(readAdventureGrowth(base, capped)).toMatchObject({ baseLevel: 20, jobLevel: 10, skillPoints: 9 });
    expect(awardAdventureExperience(capped, reward)).toEqual(capped);
  });

  it.each(SIX_STAT_KEYS)('charges %s against the same Base ledger', stat => {
    const earned = awardAdventureExperience(start(), reward);
    const spent = spendAdventureStatPoint(base, earned, stat)!;
    expect(spent.stats[stat]).toBe(2);
    expect(earned.stats[stat]).toBe(1);
    expect(readAdventureGrowth(base, spent).statPoints).toBe(1);
    expect(spendAdventureStatPoint(base, spent, stat)).toBeNull();
    expect(spendAdventureStatPoint(base, start(), stat)).toBeNull();
  });

  const unlocks = {
    barbarian: 'smash', paladin: 'verdict', assassin: 'backstab', necromancer: 'corruption', druid: 'roots',
  } satisfies Record<HarborJob, string>;

  it.each(HARBOR_JOBS)('keeps the %s starter and grants the original second skill at Job 2', job => {
    const old = normalizeAdventureGrowth(job, undefined);
    const before = readAdventureGrowth(job, old);
    const second = unlocks[job];
    expect(before.skills).toHaveLength(8);
    expect(before.skills[0]).toMatchObject({ cost: 0, learned: true, canLearn: false });
    expect(before.skills[1]).toMatchObject({ key: second, blockedReason: 'job-level' });
    expect(learnAdventureSkill(job, old, second)).toBeNull();

    const ready = awardAdventureExperience(old, reward);
    const learned = learnAdventureSkill(job, ready, second)!;
    expect(learned.learnedSkills).toEqual([second]);
    expect(readAdventureGrowth(job, learned).skillPoints).toBe(0);
    expect(isAdventureGrowth(job, JSON.parse(JSON.stringify(learned)))).toBe(true);
    expect(learnAdventureSkill(job, learned, second)).toBeNull();
    expect(learnAdventureSkill(job, ready, 'basic')).toBeNull();
    expect(learnAdventureSkill(job, ready, 'release')).toBeNull();
  });

  it('keeps unsupported skills out of the spent ledger and checks field prerequisites', () => {
    const max = awardAdventureExperience(start(), { baseXp: 8740, jobXp: 1620 });
    expect(isAdventureSkillAvailable(base, 'shift')).toBe(false);
    expect(learnAdventureSkill(base, max, 'shift')).toBeNull();
    expect(readAdventureGrowth(base, max).skills.find(skill => skill.key === 'shift')).toMatchObject({
      available: false, blockedReason: 'unsupported',
    });
    expect(learnAdventureSkill('druid', max, 'maul')).toBeNull();
    expect(readAdventureGrowth('druid', max).skills.find(skill => skill.key === 'maul')).toMatchObject({
      available: true, blockedReason: 'prerequisite', prerequisiteSkill: 'form',
    });
    expect(learnAdventureSkill('druid', learnAdventureSkill('druid', max, 'form')!, 'maul')?.learnedSkills)
      .toEqual(['form', 'maul']);
    expect(learnAdventureSkill('necromancer', max, 'command')).toBeNull();
    expect(learnAdventureSkill('necromancer', learnAdventureSkill('necromancer', max, 'summon')!, 'command')?.learnedSkills)
      .toEqual(['summon', 'command']);
  });

  it('rejects corrupt and overspent save values', () => {
    const initial = start();
    const earned = awardAdventureExperience(initial, reward);
    expect(isAdventureGrowth(base, { ...initial, baseXp: Infinity })).toBe(false);
    expect(isAdventureGrowth(base, { ...initial, jobXp: 1621 })).toBe(false);
    expect(isAdventureGrowth(base, { ...initial, stats: { ...initial.stats, vit: 2 } })).toBe(false);
    expect(isAdventureGrowth(base, { ...earned, stats: { ...earned.stats, vit: 3 } })).toBe(false);
    expect(isAdventureGrowth(base, { ...earned, learnedSkills: ['smash', 'smash'] })).toBe(false);
    expect(isAdventureGrowth(base, { ...earned, learnedSkills: ['verdict'] })).toBe(false);
    expect(isAdventureGrowth(base, { ...earned, learnedSkills: new Array(1) })).toBe(false);
    expect(isAdventureGrowth(base, { ...initial, statPoints: 1000 })).toBe(false);
  });
});
