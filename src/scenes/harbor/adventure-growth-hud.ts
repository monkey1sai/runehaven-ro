import type { RoStatKey } from '../../data/stats/types';
import type { ContinentGrowthHud } from '../../ui/continent-controls';
import type { readAdventureGrowth } from './adventure-growth';
import type { HarborJob } from './character-profile';
import { MILL_ATTACKS } from '../../data/world/mill-attacks';
import type { MillCombatSnapshot, MillSkillStatus } from './mill-combat';

const effects: Record<string, string> = {
  cleave: '揮斧攻擊並累積怒氣。', smash: '消耗怒氣，給敵人一記重擊。', shift: '迅速接近敵人。',
  interrupt: '打斷敵人準備中的招式。', control: '短暫控制目標。', warcry: '以戰吼強化自己。',
  guard: '短時間降低受到的傷害。', berserk: '以防守為代價強化攻勢。',
  holyStrike: '擊中目標並累積聖能。', verdict: '消耗累積的聖能，打出強力一擊。',
  holyLight: '吟唱並恢復自己的生命。', glory: '用聖能恢復生命。', purify: '移除負面效果。', freedom: '解除移動限制。',
  pierce: '刺擊目標並累積連擊點。', backstab: '從敵人背面出手。', eviscerate: '消耗連擊點施展終結技。',
  stealth: '隱藏身形。', poison: '造成傷害並降低敵人的移動速度。', smoke: '用煙霧遮蔽視線。',
  boneSpear: '向目標投出骨矛。', corruption: '詛咒目標，在接下來數秒持續造成傷害。',
  summon: '召來骷髏，在本場戰鬥協助攻擊。', command: '命令已召出的骷髏攻擊。', drain: '造成傷害並吸取生命。',
  weaken: '削弱敵人的攻勢。', frenzy: '強化已召出的骷髏。',
  wrath: '對目標施放自然法術。', roots: '以根鬚固定目標，使牠暫時無法追擊。', rejuvenation: '持續恢復自己的生命。',
  healing: '吟唱治療法術。', form: '變為熊形態，開啟熊形態招式。', maul: '以熊形態打擊近身敵人。',
};

export function growthPanel(job: HarborJob, view: ReturnType<typeof readAdventureGrowth>, selected: string | undefined): ContinentGrowthHud {
  return {
    canEdit: true, base: { level: view.baseLevel, xp: view.baseProgressXp, nextXp: view.baseGoalXp },
    job: { level: view.jobLevel, xp: view.jobProgressXp, nextXp: view.jobGoalXp },
    statPoints: view.statPoints, skillPoints: view.skillPoints,
    stats: (Object.keys(view.stats) as RoStatKey[]).map(id => ({ id, value: view.stats[id], cost: view.statCosts[id] })),
    skills: view.skills.map(skill => {
      const prerequisite = view.skills.find(entry => entry.key === skill.prerequisiteSkill)?.name;
      return { id: skill.key, name: skill.name, description: (effects[skill.key] ?? skill.name) +
        (prerequisite ? ' 需先學會' + prerequisite + '。' : ''), learned: skill.learned, cost: skill.cost,
        unlockLevel: skill.requiredJobLevel, canLearn: skill.canLearn, available: skill.available,
        active: skill.available && skill.learned && skill.key !== MILL_ATTACKS[job].key, selected: skill.key === selected };
    }),
  };
}

const blockedSkills: Record<string, string> = {
  phase: '進入戰鬥後可用', skill: '尚未學會', moving: '請先站定', range: '目標不在距離內',
  'line-of-sight': '視線受阻', rear: '趁敵人蓄力，從側面繞到藍圈', casting: '正在施法', cooldown: '技能冷卻中',
  gcd: '公共冷卻中',
  form: '需要熊形態', 'pet-missing': '請先召喚骷髏',
};

export const practiceHints: Readonly<Partial<Record<string, string>>> = {
  smash: '劈砍積怒，開殼時打重擊',
  verdict: '聖擊累積三點聖能，開殼時裁決',
  backstab: '蓄力時繞到藍圈，再按背刺',
  corruption: '施咒後拉開，觀察持續傷害',
  roots: '等甲蟲靠近，再定身拉開距離',
};
export const resourceNames = { rage: '怒氣', mana: '法力', energy: '能量', legacy: '資源' } as const;

export function skillHint(status: MillSkillStatus, job: HarborJob, state: MillCombatSnapshot) {
  const { reason } = status;
  if (!reason) return undefined;
  if (reason === 'cooldown' || reason === 'gcd') {
    const remaining = reason === 'gcd' ? status.gcdRemainingMs ?? 0 : status.cooldownMs;
    return (reason === 'gcd' ? '公共冷卻 ' : '冷卻 ') + (Math.ceil(remaining / 100) / 10).toFixed(1) + ' 秒';
  }
  if (reason === 'resource' || reason === 'secondary') {
    const name = reason === 'secondary' ? (job === 'paladin' ? '聖能' : '連擊點') : resourceNames[state.resourceKind ?? 'legacy'];
    const have = reason === 'secondary' ? state.secondary : state.resource;
    const builder = reason === 'secondary' ? (job === 'paladin' ? ' · 用聖擊累積' : ' · 用穿刺累積')
      : state.resourceKind === 'rage' ? ' · 用劈砍累積' : '';
    return name + ' ' + (have ?? 0) + '／' + status.requiredResource + builder;
  }
  return blockedSkills[reason] ?? '目前無法施放';
}
