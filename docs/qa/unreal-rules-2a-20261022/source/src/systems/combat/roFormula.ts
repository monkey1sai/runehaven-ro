import {
  RoBaseStats,
  RoCardDef,
  RoDamageResult,
  RoDerivedStats,
  RoElement,
  RoEquipmentDef,
  RoEquipmentInstance,
  RoJobDef,
  RoMonsterDef,
  RoRace,
  RoSize,
  RoSkillDef,
  RoStatKey,
  RoWeaponType
} from '../../data/stats/types';

import { ELEMENT_TABLE, WEAPON_SIZE_PENALTY } from '../../data/generated/rathenaPreRe';
import { getJobBonusStats, getJobBasePoints, getJobAttackDelay } from '../../data/stats/jobs';
import { getSkillMultiplier, getSkillLevel } from '../../data/stats/skills';
export { WEAPON_SIZE_PENALTY };

/**
 * rAthena Pre-Renewal scoped combat adapter. See docs/gdd/02_pre_re_calibration.md.
 * This browser foundation does not implement every server battle modifier.
 * 純函數設計，可獨立進行單元測試與擴充
 */

/**
 * 計算提升某項基礎素質 1 點所需的 Status Points
 * RO 經典公式：1~10 需 2 點, 11~20 需 3 點 ... floor((currentVal - 1) / 10) + 2
 */
export function getStatPointCost(currentVal: number): number {
  if (currentVal >= 99) return 999;
  return Math.floor((Math.max(1, currentVal) - 1) / 10) + 2;
}

/**
 * 計算 Base Level 升級時獲得的素質點數
 * RO 經典公式：floor(BaseLv / 5) + 3
 */
export function getStatPointsGainedOnLevelUp(newBaseLv: number): number {
  return Math.floor(newBaseLv / 5) + 3;
}

/** Exact attack → defense lookup; includes zero and negative absorption entries. */
export function getElementMultiplier(
  atkElement: RoElement,
  defElement: RoElement,
  defElementLv: 1 | 2 | 3 | 4 = 1
): number {
  return ELEMENT_TABLE[defElementLv][atkElement][defElement];
}

/** rAthena status.cpp: CRI and Flee2 use per-mille units, exposed here as percent. */
export function getCriticalChance(cri: number, targetLuk: number): number {
  return Math.min(100, Math.max(0, cri - targetLuk * 0.2));
}

export function getPhysicalHitChance(hit: number, flee: number, bashLevel = 0): number {
  let rate = 80 + hit - flee;
  rate += Math.trunc(rate * 5 * bashLevel / 100);
  return Math.min(100, Math.max(5, rate));
}

/** Base status Def2 is VIT; battle.cpp applies a separate random damage reduction. */
export function getSoftDefReduction(vit: number, isPlayer: boolean, rng = Math.random): number {
  if (isPlayer) {
    const low = Math.floor(3 * vit / 10);
    const range = Math.max(0, Math.floor(vit * vit / 150) - low - 1);
    return low + Math.floor(rng() * (range + 1)) + Math.floor(vit / 2);
  }
  const range = Math.floor(vit / 20) ** 2;
  return vit + (range > 0 ? Math.floor(rng() * range) : 0);
}

/**
 * 組合裝備的精煉等級與鑲嵌卡片前後綴名稱
 * 例如：+7 武器插入 2 張海葵卡 -> "+7 Double Bloody 海東劍 [2]" / "+7 雙倍 血腥的 海東劍"
 */
export function formatEquipmentDisplayName(
  equipDef: RoEquipmentDef,
  instance: RoEquipmentInstance,
  cardLookup: Record<string, RoCardDef>
): string {
  const refinePrefix = instance.refineLevel > 0 ? `+${instance.refineLevel} ` : '';
  const countByCardId: Record<string, number> = {};
  for (const cid of instance.insertedCardIds) {
    countByCardId[cid] = (countByCardId[cid] ?? 0) + 1;
  }

  const multiplierWordZh = (count: number): string => {
    if (count === 2) return '雙倍';
    if (count === 3) return '三倍';
    if (count >= 4) return '四倍';
    return '';
  };

  const prefixes: string[] = [];
  const suffixes: string[] = [];

  for (const [cid, count] of Object.entries(countByCardId)) {
    const card = cardLookup[cid];
    if (!card) continue;
    const mult = multiplierWordZh(count);
    const label = `${mult}${card.prefixOrSuffixZh}`;
    if (card.isSuffix) {
      suffixes.push(label);
    } else {
      prefixes.push(label);
    }
  }

  const prefixStr = prefixes.length > 0 ? `${prefixes.join('')} ` : '';
  const suffixStr = suffixes.length > 0 ? ` ${suffixes.join('')}` : '';
  const slotStr = equipDef.maxSlots > 0 ? ` [${instance.insertedCardIds.length}/${equipDef.maxSlots}]` : '';
  return `${refinePrefix}${prefixStr}${equipDef.nameZh}${suffixStr}${slotStr}`;
}

/**
 * 計算角色的完整衍生戰鬥屬性 (RO Status & Equipment & Card Formula)
 */
export function calculateDerivedStats(params: {
  baseLv: number;
  jobLv: number;
  baseStats: RoBaseStats;
  jobDef: RoJobDef;
  equippedItems: Array<{ def: RoEquipmentDef; instance: RoEquipmentInstance }>;
  cardLookup: Record<string, RoCardDef>;
  activeBuffs?: {
    blessingLv?: number;      // 天使之賜福: STR/INT/DEX +Lv
    incAgiLv?: number;        // 加速術: AGI +(Lv+2), ASPD +10%
    concentrationLv?: number; // 心神凝聚: AGI/DEX 百分比加成
    loudExclamation?: boolean;// 大聲吶喊: STR +4
    owlEyeLv?: number;        // 鶚梟之眼: DEX +Lv
    dodgePassiveLv?: number;  // 盜賊殘影: FLEE +(Lv*3)
    hpRecoveryPassiveLv?: number;
  };
}): RoDerivedStats {
  const { baseLv, jobLv, baseStats, jobDef, equippedItems, cardLookup, activeBuffs } = params;

  // Job bonus events accumulate at their actual levels (never interpolate).
  const bonusStats = getJobBonusStats(jobDef.id, jobLv);

  let maxHpFlat = 0;
  let maxHpPercent = 0;
  let maxSpFlat = 0;
  let cardAtkFlat = 0;
  let matkPercent = 0;
  let hitFlat = 0;
  let fleeFlat = 0;
  let criFlat = 0;
  let perfectDodgeFlat = 0;
  let aspdPercent = 0;
  let hardDef = 0;
  let hardMdef = 0;
  let weaponAtk = 0;
  let weaponLevel = 0;
  let refineAtk = 0;
  let weaponType: RoWeaponType = 'barehand';
  let weaponElement: RoElement = 'neutral';
  let armorElement: RoElement = 'neutral';
  let splashAttackRadiusPx = 0;

  const raceDamageMods: Partial<Record<RoRace, number>> = {};
  const sizeDamageMods: Partial<Record<RoSize, number>> = {};
  const elementDamageMods: Partial<Record<RoElement, number>> = {};

  // 2. 彙整裝備與鑲嵌卡片加成
  for (const { def, instance } of equippedItems) {
    // 裝備自身素質加成
    if (def.statBonus) {
      for (const k of Object.keys(def.statBonus) as RoStatKey[]) {
        bonusStats[k] += def.statBonus[k] ?? 0;
      }
    }

    if (def.slot === 'weapon') {
      weaponAtk += def.atk;
      weaponType = def.weaponType ?? 'barehand';
      weaponElement = def.element;
      matkPercent += def.matkPercent;
      // RO 武器精煉加成：Lv1(+2), Lv2(+3), Lv3(+5), Lv4(+7)，超過安全值 (+7以上) 額外暴衝加成
      const wLv = def.weaponLevel ?? 1;
      weaponLevel = wLv;
      const perRefine = wLv === 1 ? 2 : wLv === 2 ? 3 : wLv === 3 ? 5 : 7;
      refineAtk += instance.refineLevel * perRefine;
      if (instance.refineLevel > 7) {
        refineAtk += (instance.refineLevel - 7) * (perRefine + 3);
      }
    } else {
      hardDef += def.def + Math.floor(instance.refineLevel * 0.8);
      hardMdef += def.mdef;
      if (def.slot === 'armor' && def.element !== 'neutral') {
        armorElement = def.element;
      }
    }

    // 卡片加成
    for (const cardId of instance.insertedCardIds) {
      const card = cardLookup[cardId];
      if (!card) continue;
      const m = card.modifiers;
      if (m.statBonus) {
        for (const k of Object.keys(m.statBonus) as RoStatKey[]) {
          bonusStats[k] += m.statBonus[k] ?? 0;
        }
      }
      maxHpFlat += m.maxHpFlat ?? 0;
      maxHpPercent += m.maxHpPercent ?? 0;
      maxSpFlat += m.maxSpFlat ?? 0;
      cardAtkFlat += m.atkFlat ?? 0;
      matkPercent += m.matkPercent ?? 0;
      hitFlat += m.hitFlat ?? 0;
      fleeFlat += m.fleeFlat ?? 0;
      criFlat += m.criFlat ?? 0;
      perfectDodgeFlat += m.perfectDodgeFlat ?? 0;
      aspdPercent += m.aspdPercent ?? 0;
      if (m.armorElementChange) {
        armorElement = m.armorElementChange;
      }
      if (m.splashAttackRadiusPx && m.splashAttackRadiusPx > splashAttackRadiusPx) {
        splashAttackRadiusPx = m.splashAttackRadiusPx;
      }
      if (m.raceDamageMod) {
        for (const [r, val] of Object.entries(m.raceDamageMod)) {
          const rk = r as RoRace;
          raceDamageMods[rk] = (raceDamageMods[rk] ?? 0) + (val ?? 0);
        }
      }
      if (m.sizeDamageMod) {
        for (const [s, val] of Object.entries(m.sizeDamageMod)) {
          const sk = s as RoSize;
          sizeDamageMods[sk] = (sizeDamageMods[sk] ?? 0) + (val ?? 0);
        }
      }
      if (m.elementDamageMod) {
        for (const [el, val] of Object.entries(m.elementDamageMod)) {
          const ek = el as RoElement;
          elementDamageMods[ek] = (elementDamageMods[ek] ?? 0) + (val ?? 0);
        }
      }
    }
  }

  // 3. 技能與狀態 Buff 加成
  if (activeBuffs) {
    if (activeBuffs.blessingLv) {
      bonusStats.str += activeBuffs.blessingLv;
      bonusStats.int += activeBuffs.blessingLv;
      bonusStats.dex += activeBuffs.blessingLv;
    }
    if (activeBuffs.incAgiLv) {
      bonusStats.agi += activeBuffs.incAgiLv + 2;
      aspdPercent += 0.1;
    }
    if (activeBuffs.loudExclamation) {
      bonusStats.str += 4;
    }
    if (activeBuffs.owlEyeLv) {
      bonusStats.dex += activeBuffs.owlEyeLv;
    }
    if (activeBuffs.dodgePassiveLv) {
      fleeFlat += activeBuffs.dodgePassiveLv * 3;
    }
    if (activeBuffs.concentrationLv) {
      const rate = 0.02 + activeBuffs.concentrationLv * 0.01;
      bonusStats.agi += Math.floor((baseStats.agi + bonusStats.agi) * rate);
      bonusStats.dex += Math.floor((baseStats.dex + bonusStats.dex) * rate);
    }
  }

  const totalStats: RoBaseStats = {
    str: baseStats.str + bonusStats.str,
    agi: baseStats.agi + bonusStats.agi,
    vit: baseStats.vit + bonusStats.vit,
    int: baseStats.int + bonusStats.int,
    dex: baseStats.dex + bonusStats.dex,
    luk: baseStats.luk + bonusStats.luk
  };

  // 4. MaxHP 與 MaxSP 公式
  const rawHp = Math.floor(getJobBasePoints(jobDef.id, baseLv).hp * (1 + totalStats.vit * 0.01)) + maxHpFlat;
  const maxHp = Math.floor(rawHp * (1 + maxHpPercent));
  const maxSp = Math.floor(getJobBasePoints(jobDef.id, baseLv).sp * (1 + totalStats.int * 0.01)) + maxSpFlat;

  // 5. Status ATK 經典 RO 十位數平方加成公式
  // 近戰：STR + (floor(STR / 10))^2 + floor(DEX / 5) + floor(LUK / 5)
  // 遠程 (弓箭手/弓)：DEX + (floor(DEX / 10))^2 + floor(STR / 5) + floor(LUK / 5)
  const isRanged = weaponType === 'bow';
  const mainStat = isRanged ? totalStats.dex : totalStats.str;
  const subStat = isRanged ? totalStats.str : totalStats.dex;
  const statusAtk =
    mainStat +
    Math.pow(Math.floor(mainStat / 10), 2) +
    Math.floor(subStat / 5) +
    Math.floor(totalStats.luk / 5);

  // 6. MATK 經典 RO 最小~最大魔攻公式：INT + (floor(INT/7))^2 ~ INT + (floor(INT/5))^2
  const baseMatkMin = totalStats.int + Math.pow(Math.floor(totalStats.int / 7), 2);
  const baseMatkMax = totalStats.int + Math.pow(Math.floor(totalStats.int / 5), 2);
  const matkScale = 1 + matkPercent / 100;
  const matkMin = Math.max(1, Math.floor(baseMatkMin * matkScale));
  const matkMax = Math.max(matkMin, Math.floor(baseMatkMax * matkScale));

  // 7. DEF 與 MDEF
  const softDef = totalStats.vit;
  const softMdef = totalStats.int + Math.floor(totalStats.vit / 2);

  // 8. HIT, FLEE, Perfect Dodge, CRI
  const hit = baseLv + totalStats.dex + hitFlat;
  const flee = baseLv + totalStats.agi + fleeFlat;
  const perfectDodge = (totalStats.luk + 10) / 10 + perfectDodgeFlat;
  const cri = (10 + Math.floor(totalStats.luk * 10 / 3)) / 10 + criFlat;

  // status.cpp Pre-RE: weapon delay minus trunc(delay*(4*AGI+DEX)/1000).
  const baseDelay = getJobAttackDelay(jobDef.id, weaponType);
  const statDelay = baseDelay - Math.trunc(baseDelay * (4 * totalStats.agi + totalStats.dex) / 1000);
  const attackIntervalMs = Math.max(200, Math.trunc(statDelay * (1 - aspdPercent)));
  const aspd = 200 - attackIntervalMs / 20;

  // 10. 詠唱縮減比例 (DEX 150 達成無詠唱 Instant Cast!)
  const castTimeReductionRatio = Math.min(1, totalStats.dex / 150);

  return {
    totalStats,
    bonusStats,
    maxHp,
    maxSp,
    statusAtk,
    weaponAtk,
    weaponLevel,
    refineAtk,
    cardAtkFlat,
    matkMin,
    matkMax,
    hardDef,
    softDef,
    hardMdef,
    softMdef,
    hit,
    flee,
    perfectDodge,
    cri,
    aspd,
    attackIntervalMs,
    castTimeReductionRatio,
    armorElement,
    weaponElement,
    splashAttackRadiusPx,
    raceDamageMods,
    sizeDamageMods,
    elementDamageMods
  };
}

/**
 * 計算玩家對魔物的傷害 (支援普攻、暴擊、多段物理技能、元素魔法、治癒術轟不死系)
 */
export function calculatePlayerToMonsterDamage(params: {
  attacker: RoDerivedStats;
  weaponType: RoWeaponType;
  defender: RoMonsterDef;
  skill?: {
    def: RoSkillDef;
    level: number;
    cartWeight?: number;
    cartMaxWeight?: number;
  };
  rng?: () => number; // 可注入確定性隨機數供單元測試驗證
}): RoDamageResult {
  const { attacker, weaponType, defender, skill, rng = Math.random } = params;

  const isMagical = skill?.def.isMagical ?? false;
  const atkElement: RoElement = skill && skill.def.element !== 'weapon' ? skill.def.element : attacker.weaponElement;

  // 特殊規則：服事「治癒術 (AL_HEAL)」施放在不死屬性魔物上時，轉為無視迴避的聖屬性魔法重創！
  if (skill?.def.isHeal) {
    const healLv = skill.level;
    const baseLvFactor = Math.floor((attacker.totalStats.int + 40) / 8);
    const healAmount = (4 + healLv * 8) * Math.max(1, baseLvFactor) + attacker.matkMax;
    const elemMult = getElementMultiplier('holy', defender.element, defender.elementLv);
    const dmg = Math.max(1, Math.floor(healAmount * Math.max(1, elemMult)));
    return {
      isMiss: false,
      isPerfectDodge: false,
      isCritical: false,
      totalDamage: dmg,
      hitDamages: [dmg],
      elementMultiplier: elemMult,
      sizeMultiplier: 1.0,
      raceCardMultiplier: 1.0,
      sizeCardMultiplier: 1.0
    };
  }

  // 1. 暴擊與命中判定 (魔法必中；物理普攻可觸發暴擊，暴擊必中且無視迴避！)
  let isCritical = false;
  if (!isMagical && !skill) {
    if (rng() * 100 < getCriticalChance(attacker.cri, defender.baseStats.luk)) {
      isCritical = true;
    }
  }

  if (!isMagical && !isCritical) {
    // 命中率 = clamp(80 + AttackerHIT - DefenderFLEE, 5, 100)
    const hitChance = getPhysicalHitChance(attacker.hit, defender.flee,
      skill?.def.id === 'SM_BASH' ? getSkillLevel(skill.def, skill.level) : 0);
    if (rng() * 100 >= hitChance) {
      return {
        isMiss: true,
        isPerfectDodge: false,
        isCritical: false,
        totalDamage: 0,
        hitDamages: [],
        elementMultiplier: 1,
        sizeMultiplier: 1,
        raceCardMultiplier: 1,
        sizeCardMultiplier: 1
      };
    }
  }

  // 2. 屬性相剋與體型修正
  const weaponElementMultiplier = getElementMultiplier(atkElement, defender.element, defender.elementLv);
  // battle.cpp:3681-3700: Cart gains weapon element, then a forced Neutral pass.
  const neutralPass = skill?.def.id === 'MC_CARTREVOLUTION'
    ? getElementMultiplier('neutral', defender.element, defender.elementLv) : 1;
  const elementMultiplier = weaponElementMultiplier * neutralPass;
  if (elementMultiplier === 0) {
    return {
      isMiss: true,
      isPerfectDodge: false,
      isCritical: false,
      totalDamage: 0,
      hitDamages: [],
      elementMultiplier,
      sizeMultiplier: 1,
      raceCardMultiplier: 1,
      sizeCardMultiplier: 1
    };
  }

  const sizeMultiplier = isMagical ? 1.0 : (WEAPON_SIZE_PENALTY[weaponType]?.[defender.size] ?? 1.0);
  const raceCardMultiplier = 1 + (attacker.raceDamageMods[defender.race] ?? 0);
  const sizeCardMultiplier = 1 + (attacker.sizeDamageMods[defender.size] ?? 0);
  const elemCardMultiplier = 1 + (attacker.elementDamageMods[defender.element] ?? 0);

  // 3. 計算技能倍率與段數
  let skillMult = 1.0;
  let hitCount = 1;
  if (skill) {
    skillMult = getSkillMultiplier(skill.def, skill.level, skill.cartWeight, skill.cartMaxWeight);
    if (skill.def.hitPerLevel) {
      hitCount = getSkillLevel(skill.def, skill.level); // 火箭術/冰箭術/雷擊術 Lv 幾就打幾段！
    } else {
      hitCount = skill.def.hitCountBase ?? 1;
    }
  }

  // 4. 基礎傷害與防禦減免
  let singleHitRaw = 0;
  if (isMagical) {
    const matkRoll =
      attacker.matkMin + rng() * Math.max(0, attacker.matkMax - attacker.matkMin);
    const afterMdef = matkRoll * (1 - Math.min(0.8, defender.mdef / 100));
    singleHitRaw = afterMdef * skillMult * elementMultiplier;
  } else {
    // battle.cpp base weapon roll: upper bound exclusive for normal attacks.
    let weaponMax = attacker.weaponAtk;
    let weaponMin = Math.min(weaponMax, Math.trunc(attacker.totalStats.dex * (80 + attacker.weaponLevel * 20) / 100));
    if (weaponType === 'bow') {
      weaponMin = Math.trunc(weaponMin * weaponMax / 100);
      weaponMax = Math.max(weaponMin, weaponMax);
    }
    const weaponRoll = isCritical ? weaponMax : weaponMin + Math.floor(rng() * Math.max(0, weaponMax - weaponMin));
    const weaponSized = Math.trunc(weaponRoll * sizeMultiplier) + attacker.refineAtk;
    const totalBaseAtk = attacker.statusAtk + weaponSized + attacker.cardAtkFlat;
    const afterCardMods =
      totalBaseAtk *
      raceCardMultiplier *
      sizeCardMultiplier *
      elemCardMultiplier;

    // Pre-RE critical ignores DEF and uses maximum weapon roll; no Renewal 1.4x.
    const defReduction = isCritical ? 1 : (100 - Math.min(100, defender.def)) / 100;
    const vitDef = isCritical ? 0 : getSoftDefReduction(defender.baseStats.vit, false, rng);
    singleHitRaw = Math.trunc((Math.trunc(afterCardMods * skillMult * defReduction) - vitDef) * weaponElementMultiplier) * neutralPass;
  }

  // Stock attribute_recover=1 allows negative elemental damage to restore HP.
  const singleHitFinal = elementMultiplier < 0
    ? Math.min(0, Math.trunc(singleHitRaw)) : Math.max(1, Math.trunc(singleHitRaw));
  const hitDamages: number[] = [];
  let totalDamage = 0;
  for (let i = 0; i < hitCount; i++) {
    hitDamages.push(singleHitFinal);
    totalDamage += singleHitFinal;
  }

  return {
    isMiss: false,
    isPerfectDodge: false,
    isCritical,
    totalDamage,
    hitDamages,
    elementMultiplier,
    sizeMultiplier,
    raceCardMultiplier,
    sizeCardMultiplier
  };
}

/**
 * 計算魔物對玩家的傷害 (含完全迴避 Perfect Dodge、FLEE 迴避、鎧甲屬性與硬防/VIT軟防減傷)
 */
export function calculateMonsterToPlayerDamage(params: {
  monster: RoMonsterDef;
  player: RoDerivedStats;
  endureActive?: boolean;
  rng?: () => number;
}): RoDamageResult {
  const { monster, player, rng = Math.random } = params;

  // 1. LUK 完全迴避判定 (Lucky Dodge!)
  if (rng() * 100 < player.perfectDodge) {
    return {
      isMiss: true,
      isPerfectDodge: true,
      isCritical: false,
      totalDamage: 0,
      hitDamages: [],
      elementMultiplier: 1,
      sizeMultiplier: 1,
      raceCardMultiplier: 1,
      sizeCardMultiplier: 1
    };
  }

  // 2. 一般 FLEE 迴避判定
  const hitChance = getPhysicalHitChance(monster.hit, player.flee);
  if (rng() * 100 >= hitChance) {
    return {
      isMiss: true,
      isPerfectDodge: false,
      isCritical: false,
      totalDamage: 0,
      hitDamages: [],
      elementMultiplier: 1,
      sizeMultiplier: 1,
      raceCardMultiplier: 1,
      sizeCardMultiplier: 1
    };
  }

  // 3. 計算魔物 ATK 與玩家 Hard DEF (%) + Soft DEF (VIT) 減免
  const rawAtk = monster.atkMin + Math.floor(rng() * (monster.atkMax - monster.atkMin + 1));
  // battle.cpp default attack_attr_none=~BL_PC: mob basic attacks are non-elemental.
  // Monster defense element is not a basic-attack endow; elemental skills need their own path.
  const elemMult = 1;
  const hardDefMult = (100 - Math.min(100, player.hardDef)) / 100;
  const finalDmg = elemMult <= 0 ? 0 : Math.max(
    1,
    Math.trunc((Math.trunc(rawAtk * hardDefMult) - getSoftDefReduction(player.softDef, true, rng)) * elemMult)
  );

  return {
    isMiss: false,
    isPerfectDodge: false,
    isCritical: false,
    totalDamage: finalDmg,
    hitDamages: [finalDmg],
    elementMultiplier: elemMult,
    sizeMultiplier: 1,
    raceCardMultiplier: 1,
    sizeCardMultiplier: 1
  };
}
