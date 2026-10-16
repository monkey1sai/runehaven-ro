import { RoJobId, RoSkillDef } from './types';

/**
 * 仙境傳說 (Ragnarok Online) 初心者與六大一轉職業經典技能資料庫
 */
export const RO_SKILLS: Record<string, RoSkillDef> = {
  // === 初心者 (Novice) ===
  NV_BASIC: {
    id: 'NV_BASIC',
    jobId: 'novice',
    nameZh: '基本技能',
    nameEn: 'Basic Skill',
    maxLevel: 9,
    isPassive: true,
    spCostBase: 0,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 0,
    element: 'neutral',
    isMagical: false,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '身為冒險者的基礎素養。點滿 Lv.9 並達到 Job Lv.10 即可向轉職官申請一轉！'
  },
  NV_FIRSTAID: {
    id: 'NV_FIRSTAID',
    jobId: 'novice',
    nameZh: '急救',
    nameEn: 'First Aid',
    maxLevel: 1,
    isPassive: false,
    spCostBase: 3,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 800,
    element: 'neutral',
    isMagical: false,
    isHeal: true,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '消耗 3 點 SP，為自己包紮傷口並恢復一定比例的 HP。'
  },

  // === 劍士 (Swordsman) ===
  SM_BASH: {
    id: 'SM_BASH',
    jobId: 'swordsman',
    nameZh: '狂擊',
    nameEn: 'Bash',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 8,
    spCostPerLv: 0,
    spCostByLevel: [8, 8, 8, 8, 8, 15, 15, 15, 15, 15],
    castTimeMs: 0,
    cooldownMs: 600,
    element: 'weapon',
    isMagical: false,
    atkMultiplierBase: 1.3,
    atkMultiplierPerLv: 0.3, // Lv10 達 400% ATK + 額外命中加成
    description: '劍士招牌單體猛擊！Lv.10 時造成 400% 物理傷害並大幅提升命中率。'
  },
  SM_MAGNUM: {
    id: 'SM_MAGNUM',
    jobId: 'swordsman',
    nameZh: '怒爆',
    nameEn: 'Magnum Break',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 20,
    spCostPerLv: 1,
    castTimeMs: 0,
    cooldownMs: 1200,
    element: 'fire',
    isMagical: false,
    isAoe: true,
    aoeRadiusPx: 145,
    atkMultiplierBase: 1.2,
    atkMultiplierPerLv: 0.2, // Lv10 達 300% 火屬性範圍爆炸
    description: '引爆自身鬥氣，對周圍所有魔物造成高達 300% 的火屬性範圍物理傷害並震退敵人！'
  },
  SM_ENDURE: {
    id: 'SM_ENDURE',
    jobId: 'swordsman',
    nameZh: '霸體',
    nameEn: 'Endure',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 10,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 3000,
    element: 'neutral',
    isMagical: false,
    isSelfBuff: true,
    buffDurationMs: 25000,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '進入不屈霸體狀態，期間受擊不會硬直，並額外提升 MDEF 與物理減傷。'
  },

  // === 魔法師 (Magician) ===
  MG_FIREBOLT: {
    id: 'MG_FIREBOLT',
    jobId: 'magician',
    nameZh: '火箭術',
    nameEn: 'Fire Bolt',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 12,
    spCostPerLv: 2,
    castTimeMs: 1400,
    cooldownMs: 900,
    element: 'fire',
    isMagical: true,
    hitPerLevel: true, // Lv10 連續轟落 10 發火箭！
    atkMultiplierBase: 1.0,
    atkMultiplierPerLv: 0.05,
    description: '自天際召喚火焰箭矢連續轟擊目標，技能等級幾級就連續造成幾段火屬性 MATK 傷害（極克制地/不死屬性）。'
  },
  MG_COLDBOLT: {
    id: 'MG_COLDBOLT',
    jobId: 'magician',
    nameZh: '冰箭術',
    nameEn: 'Cold Bolt',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 12,
    spCostPerLv: 2,
    castTimeMs: 1400,
    cooldownMs: 900,
    element: 'water',
    isMagical: true,
    hitPerLevel: true,
    atkMultiplierBase: 1.0,
    atkMultiplierPerLv: 0.05,
    description: '召喚寒冰箭矢連續貫穿目標，依技能等級造成多段水屬性 MATK 傷害（極克制火屬性）。'
  },
  MG_LIGHTNINGBOLT: {
    id: 'MG_LIGHTNINGBOLT',
    jobId: 'magician',
    nameZh: '雷擊術',
    nameEn: 'Lightning Bolt',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 12,
    spCostPerLv: 2,
    castTimeMs: 1400,
    cooldownMs: 900,
    element: 'wind',
    isMagical: true,
    hitPerLevel: true,
    atkMultiplierBase: 1.0,
    atkMultiplierPerLv: 0.05,
    description: '召喚狂暴落雷連續劈擊敵人，依技能等級造成多段風屬性 MATK 傷害（極克制水屬性）。'
  },
  MG_SOULSTRIKE: {
    id: 'MG_SOULSTRIKE',
    jobId: 'magician',
    nameZh: '心靈爆破',
    nameEn: 'Soul Strike',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 15,
    spCostPerLv: 1,
    castTimeMs: 500,
    cooldownMs: 700,
    element: 'ghost',
    isMagical: true,
    hitCountBase: 5,
    atkMultiplierBase: 1.1,
    atkMultiplierPerLv: 0.12,
    description: '高速釋放遠古靈魂球衝擊目標（念屬性），詠唱極快，是擊破念屬性魔物（幽靈波利）與不死系的利器！'
  },

  // === 服事 (Acolyte) ===
  AL_HEAL: {
    id: 'AL_HEAL',
    jobId: 'acolyte',
    nameZh: '治癒術',
    nameEn: 'Heal',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 13,
    spCostPerLv: 3,
    castTimeMs: 0,
    cooldownMs: 750,
    element: 'holy',
    isMagical: true,
    isHeal: true,
    atkMultiplierBase: 1.0,
    atkMultiplierPerLv: 0.25,
    description: '恢復自身大量 HP；若鎖定「不死屬性」魔物（如斐揚洞窟腐屍、邪骸弓箭手）施放，將造成神聖爆裂傷害！'
  },
  AL_BLESSING: {
    id: 'AL_BLESSING',
    jobId: 'acolyte',
    nameZh: '天使之賜福',
    nameEn: 'Blessing',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 24,
    spCostPerLv: 4,
    castTimeMs: 0,
    cooldownMs: 1000,
    element: 'holy',
    isMagical: true,
    isSelfBuff: true,
    buffDurationMs: 60000,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '降下天使祝福，大幅提升 STR、INT、DEX（最高各 +10），同時提升攻擊力、命中率與詠唱速度！'
  },
  AL_INCAGI: {
    id: 'AL_INCAGI',
    jobId: 'acolyte',
    nameZh: '加速術',
    nameEn: 'Increase AGI',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 18,
    spCostPerLv: 3,
    castTimeMs: 600,
    cooldownMs: 1000,
    element: 'neutral',
    isMagical: true,
    isSelfBuff: true,
    buffDurationMs: 60000,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '大幅提升 AGI（最高 +12）、移動速度 +25% 與 ASPD 攻速 +10%！'
  },

  // === 弓箭手 (Archer) ===
  AC_DOUBLE: {
    id: 'AC_DOUBLE',
    jobId: 'archer',
    nameZh: '二連矢',
    nameEn: 'Double Strafe',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 12,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 550,
    element: 'weapon',
    isMagical: false,
    hitCountBase: 2,
    atkMultiplierBase: 1.0,
    atkMultiplierPerLv: 0.1, // Lv10 每箭 190% * 2 = 380% 總傷
    description: '弓箭手神技！瞬間射出兩支高速箭矢，Lv.10 時造成 190% × 2 段（共 380%）遠程物理傷害。'
  },
  AC_SHOWER: {
    id: 'AC_SHOWER',
    jobId: 'archer',
    nameZh: '箭雨',
    nameEn: 'Arrow Shower',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 15,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 900,
    element: 'weapon',
    isMagical: false,
    isAoe: true,
    aoeRadiusPx: 160,
    atkMultiplierBase: 0.8,
    atkMultiplierPerLv: 0.05,
    description: '向目標區域傾瀉漫天箭雨，對範圍內所有魔物造成群體遠程傷害並擊退！'
  },
  AC_CONCENTRATION: {
    id: 'AC_CONCENTRATION',
    jobId: 'archer',
    nameZh: '心神凝聚',
    nameEn: 'Improve Concentration',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 25,
    spCostPerLv: 5,
    castTimeMs: 0,
    cooldownMs: 1200,
    element: 'neutral',
    isMagical: false,
    isSelfBuff: true,
    buffDurationMs: 60000,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '極致集中精神，依百分比大幅提升總 AGI 與總 DEX（最高 +12%），並看穿周遭隱藏氣息。'
  },

  // === 盜賊 (Thief) ===
  TF_DOUBLE: {
    id: 'TF_DOUBLE',
    jobId: 'thief',
    nameZh: '二刀連擊',
    nameEn: 'Double Attack',
    maxLevel: 10,
    isPassive: true,
    spCostBase: 0,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 0,
    element: 'neutral',
    isMagical: false,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '【被動】普攻時高達 (Lv × 5)% 機率（Lv.10 為 50% 機率）自動觸發華麗的黃字雙重連擊（200% 傷害）！'
  },
  TF_MISS: {
    id: 'TF_MISS',
    jobId: 'thief',
    nameZh: '殘影',
    nameEn: 'Improve Dodge',
    maxLevel: 10,
    isPassive: true,
    spCostBase: 0,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 0,
    element: 'neutral',
    isMagical: false,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '【被動】身法如鬼魅般留下一道殘影，永久增加 FLEE 迴避率 +(Lv × 3)，最高 +30 FLEE！'
  },
  TF_POISON: {
    id: 'TF_POISON',
    jobId: 'thief',
    nameZh: '施毒',
    nameEn: 'Envenom',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 12,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 600,
    element: 'poison',
    isMagical: false,
    atkMultiplierBase: 1.25,
    atkMultiplierPerLv: 0.15,
    description: '以塗滿劇毒的刀刃突刺敵人，造成毒屬性物理傷害並附加額外毒素侵蝕！'
  },

  // === 商人 (Merchant) ===
  MC_MAMMONITE: {
    id: 'MC_MAMMONITE',
    jobId: 'merchant',
    nameZh: '金錢攻擊',
    nameEn: 'Mammonite',
    maxLevel: 10,
    isPassive: false,
    spCostBase: 5,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 500,
    element: 'weapon',
    isMagical: false,
    zenyCostByLevel: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
    atkMultiplierBase: 1.5,
    atkMultiplierPerLv: 0.5, // Lv10 達驚人的 600% 物理傷害！
    description: '用金錢的力量砸扁敵人！每次施放消耗 100 × 技能等級 Zeny，Lv.10 時造成高達 600% ATK 的毀滅性單體重擊！'
  },
  MC_CARTREVOLUTION: {
    id: 'MC_CARTREVOLUTION',
    jobId: 'merchant',
    nameZh: '手推車攻擊',
    nameEn: 'Cart Revolution',
    maxLevel: 1,
    isPassive: false,
    spCostBase: 12,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 850,
    element: 'weapon',
    isMagical: false,
    isAoe: true,
    aoeRadiusPx: 140,
    atkMultiplierBase: 1.5,
    atkMultiplierPerLv: 0,
    description: '需要手推車，造成 150% + 100% × (車重/最大車重) 物理傷害。可在底座沙盒調整測試車重。'
  },
  MC_LOUD: {
    id: 'MC_LOUD',
    jobId: 'merchant',
    nameZh: '大聲吶喊',
    nameEn: 'Crazy Uproar',
    maxLevel: 1,
    isPassive: false,
    spCostBase: 8,
    spCostPerLv: 0,
    castTimeMs: 0,
    cooldownMs: 1000,
    element: 'neutral',
    isMagical: false,
    isSelfBuff: true,
    buffDurationMs: 60000,
    atkMultiplierBase: 1,
    atkMultiplierPerLv: 0,
    description: '氣勢如虹地大吼一聲，鼓舞自身士氣，使 STR 力量 +4，持續 60 秒！'
  }
};

export function getSkillsForJob(jobId: RoJobId): RoSkillDef[] {
  const noviceSkills = Object.values(RO_SKILLS).filter((s) => s.jobId === 'novice');
  if (jobId === 'novice') return noviceSkills;
  const classSkills = Object.values(RO_SKILLS).filter((s) => s.jobId === jobId);
  return [...noviceSkills, ...classSkills];
}

/** Costs and ratios shared by HUD, affordability checks, debit and damage.
 * Source: rAthena pre-re/skill_db.yml and the five skill implementation files.
 */
export function getSkillLevel(skill: RoSkillDef, level: number): number {
  if (!Number.isFinite(level)) throw new RangeError('Skill level must be finite');
  return Math.min(skill.maxLevel, Math.max(1, Math.trunc(level)));
}

export function getSkillCosts(skill: RoSkillDef, level: number): { sp: number; zeny: number } {
  const lv = getSkillLevel(skill, level);
  return {
    sp: skill.spCostByLevel?.[lv - 1] ?? Math.round(skill.spCostBase + (lv - 1) * skill.spCostPerLv),
    zeny: skill.zenyCostByLevel?.[lv - 1] ?? skill.zenyCost ?? 0
  };
}

export function getSkillMultiplier(
  skill: RoSkillDef, level: number, cartWeight = 0, cartMaxWeight = 8000
): number {
  const lv = getSkillLevel(skill, level);
  if (skill.id === 'MC_CARTREVOLUTION') {
    if (!Number.isFinite(cartWeight) || !Number.isFinite(cartMaxWeight) || cartMaxWeight <= 0) {
      throw new RangeError('Cart weight must be finite and capacity must be positive');
    }
    return (150 + Math.floor(100 * Math.min(cartMaxWeight, Math.max(0, cartWeight)) / cartMaxWeight)) / 100;
  }
  // Round integer percent to avoid floating point errors at e.g. Bash Lv10.
  return Math.round(100 * (skill.atkMultiplierBase + (lv - 1) * skill.atkMultiplierPerLv)) / 100;
}

