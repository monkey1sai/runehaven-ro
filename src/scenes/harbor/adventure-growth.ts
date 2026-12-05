import { CLASS_CATALOG } from '../../config/classes';
import { SIX_STAT_KEYS } from '../../config/sixStatPvp';
import type { RoBaseStats, RoStatKey } from '../../data/stats/types';
import { getStatPointCost, getStatPointsGainedOnLevelUp } from '../../systems/combat/roFormula';
import type { HarborJob } from './character-profile';

export interface AdventureExperience {
  baseXp: number;
  jobXp: number;
}

export interface AdventureGrowth extends AdventureExperience {
  stats: RoBaseStats;
  learnedSkills: string[];
}

export const ADVENTURE_EXPERIENCE = {
  base: [0, 100, 240, 420, 640, 900, 1200, 1540, 1920, 2340, 2800, 3300, 3840, 4420, 5040, 5700, 6400, 7140, 7920, 8740],
  job: [0, 60, 150, 270, 420, 600, 810, 1050, 1320, 1620],
} as const;

const startingStats: RoBaseStats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
const statCap = 99;
const unavailableInAdventure: Readonly<Record<HarborJob, readonly string[]>> = {
  barbarian: ['shift'],
  paladin: ['purify', 'freedom'],
  assassin: ['stealth', 'smoke'],
  necromancer: [],
  druid: [],
};

function skillCatalog(job: HarborJob) {
  return CLASS_CATALOG.jobs[job].kit
    .filter(row => row.key !== 'basic' && row.key !== 'release')
    .map(({ key, template }, index) => {
      let prerequisiteSkill: string | undefined;
      if ('class' in template) {
        if ('requiresPet' in template.class && template.class.requiresPet) prerequisiteSkill = 'summon';
        if ('requiredForm' in template.class && template.class.requiredForm === 'bear') prerequisiteSkill = 'form';
      }
      return {
        key, name: template.name, requiredJobLevel: index + 1, cost: index === 0 ? 0 : 1,
        available: !unavailableInAdventure[job].includes(key), prerequisiteSkill,
      };
    });
}

export function isAdventureSkillAvailable(job: HarborJob, key: string): boolean {
  return skillCatalog(job).some(skill => skill.key === key && skill.available);
}

function track(xp: number, thresholds: readonly number[]) {
  const nextIndex = thresholds.findIndex(threshold => threshold > xp);
  if (nextIndex === -1) {
    return { level: thresholds.length, progressXp: 0, goalXp: undefined, nextXp: undefined };
  }
  const start = thresholds[nextIndex - 1];
  const nextXp = thresholds[nextIndex];
  return { level: nextIndex, progressXp: xp - start, goalXp: nextXp - start, nextXp };
}

function availableStatPoints(stats: RoBaseStats, baseLevel: number) {
  let remaining = 0;
  for (let level = 2; level <= baseLevel; level++) remaining += getStatPointsGainedOnLevelUp(level);
  for (const stat of SIX_STAT_KEYS) {
    for (let value = 1; value < stats[stat]; value++) remaining -= getStatPointCost(value);
  }
  return remaining;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

function isIntWithin(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

const maxBaseXp = ADVENTURE_EXPERIENCE.base[ADVENTURE_EXPERIENCE.base.length - 1];
const maxJobXp = ADVENTURE_EXPERIENCE.job[ADVENTURE_EXPERIENCE.job.length - 1];

export function isAdventureGrowth(job: HarborJob, value: unknown): value is AdventureGrowth {
  if (!isRecord(value) || Object.keys(value).length !== 4 ||
      !['baseXp', 'jobXp', 'stats', 'learnedSkills'].every(key => Object.hasOwn(value, key))) return false;
  const { baseXp, jobXp, stats, learnedSkills } = value;
  if (!isIntWithin(baseXp, 0, maxBaseXp) || !isIntWithin(jobXp, 0, maxJobXp)) return false;
  if (!isRecord(stats) || Object.keys(stats).length !== SIX_STAT_KEYS.length ||
      !SIX_STAT_KEYS.every(key => Object.hasOwn(stats, key) && isIntWithin(stats[key], 1, statCap))) return false;
  if (availableStatPoints(stats as unknown as RoBaseStats, track(baseXp, ADVENTURE_EXPERIENCE.base).level) < 0) return false;

  const jobLevel = track(jobXp, ADVENTURE_EXPERIENCE.job).level;
  if (!Array.isArray(learnedSkills) || learnedSkills.length > jobLevel - 1) return false;
  const skills = skillCatalog(job);
  const learned = new Set(learnedSkills);
  return learned.size === learnedSkills.length && [...learned].every(key =>
    skills.some(skill => skill.key === key && skill.available && skill.cost > 0 &&
      jobLevel >= skill.requiredJobLevel && (!skill.prerequisiteSkill || learned.has(skill.prerequisiteSkill))));
}

export function normalizeAdventureGrowth(job: HarborJob, value: unknown): AdventureGrowth {
  return isAdventureGrowth(job, value)
    ? { ...value, stats: { ...value.stats }, learnedSkills: [...value.learnedSkills] }
    : { baseXp: 0, jobXp: 0, stats: { ...startingStats }, learnedSkills: [] };
}

export function awardAdventureExperience(growth: AdventureGrowth, reward: AdventureExperience): AdventureGrowth {
  const award = (value: number, amount: number, cap: number) =>
    isIntWithin(amount, 0, Number.MAX_SAFE_INTEGER) ? value + Math.min(amount, cap - value) : value;
  return {
    ...growth,
    baseXp: award(growth.baseXp, reward.baseXp, maxBaseXp),
    jobXp: award(growth.jobXp, reward.jobXp, maxJobXp),
  };
}

type SkillBlock = 'unsupported' | 'job-level' | 'prerequisite' | 'points';

export function readAdventureGrowth(job: HarborJob, growth: AdventureGrowth) {
  const base = track(growth.baseXp, ADVENTURE_EXPERIENCE.base);
  const vocation = track(growth.jobXp, ADVENTURE_EXPERIENCE.job);
  const skillPoints = vocation.level - 1 - growth.learnedSkills.length;
  const statCosts = { ...growth.stats };
  for (const key of SIX_STAT_KEYS) statCosts[key] = getStatPointCost(growth.stats[key]);
  const skills = skillCatalog(job).map(skill => {
    const learned = skill.cost === 0 || growth.learnedSkills.includes(skill.key);
    let blockedReason: SkillBlock | undefined;
    if (!learned) {
      if (!skill.available) blockedReason = 'unsupported';
      else if (vocation.level < skill.requiredJobLevel) blockedReason = 'job-level';
      else if (skill.prerequisiteSkill && !growth.learnedSkills.includes(skill.prerequisiteSkill)) blockedReason = 'prerequisite';
      else if (skillPoints < skill.cost) blockedReason = 'points';
    }
    return { ...skill, learned, canLearn: !learned && blockedReason === undefined, blockedReason };
  });
  return {
    baseLevel: base.level, jobLevel: vocation.level,
    baseXp: growth.baseXp, jobXp: growth.jobXp, nextBaseXp: base.nextXp, nextJobXp: vocation.nextXp,
    baseProgressXp: base.progressXp, baseGoalXp: base.goalXp, jobProgressXp: vocation.progressXp, jobGoalXp: vocation.goalXp,
    statPoints: availableStatPoints(growth.stats, base.level), skillPoints, stats: { ...growth.stats },
    statCosts,
    skills,
  };
}

export type AdventureGrowthView = ReturnType<typeof readAdventureGrowth>;

export function spendAdventureStatPoint(job: HarborJob, growth: AdventureGrowth, stat: RoStatKey): AdventureGrowth | null {
  if (!SIX_STAT_KEYS.includes(stat) || !isAdventureGrowth(job, growth) || growth.stats[stat] >= statCap) return null;
  const baseLevel = track(growth.baseXp, ADVENTURE_EXPERIENCE.base).level;
  if (getStatPointCost(growth.stats[stat]) > availableStatPoints(growth.stats, baseLevel)) return null;
  return { ...growth, stats: { ...growth.stats, [stat]: growth.stats[stat] + 1 } };
}

export function learnAdventureSkill(job: HarborJob, growth: AdventureGrowth, key: string): AdventureGrowth | null {
  if (!isAdventureGrowth(job, growth) || !readAdventureGrowth(job, growth).skills.some(skill => skill.key === key && skill.canLearn)) return null;
  return { ...growth, learnedSkills: [...growth.learnedSkills, key] };
}
