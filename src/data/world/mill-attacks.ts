import type { ClassJob } from '../../systems/classes/profile';

export const MILL_ATTACKS = {
  barbarian: { key: 'cleave', name: { zh: '揮斧', en: 'Cleave' }, ranged: false, pet: false },
  paladin: { key: 'holyStrike', name: { zh: '聖擊', en: 'Holy Strike' }, ranged: false, pet: false },
  assassin: { key: 'pierce', name: { zh: '穿刺', en: 'Pierce' }, ranged: false, pet: false },
  necromancer: { key: 'boneSpear', name: { zh: '骨矛', en: 'Bone Spear' }, ranged: true, pet: true },
  druid: { key: 'wrath', name: { zh: '自然之怒', en: "Nature's Wrath" }, ranged: true, pet: false },
} as const satisfies Record<ClassJob, {
  key: string;
  name: Readonly<{ zh: string; en: string }>;
  ranged: boolean;
  pet: boolean;
}>;
