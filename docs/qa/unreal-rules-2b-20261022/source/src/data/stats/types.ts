/**
 * 仙境傳說 (Ragnarok Online) 單機核心底座 — 全域型別契約
 * 遵循資料驅動 (Data-Driven) 與擴充鉤子 (Extensible Hooks) 原則
 */

export type RoStatKey = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';

export interface RoBaseStats {
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
}

export type RoElement =
  | 'neutral'
  | 'water'
  | 'earth'
  | 'fire'
  | 'wind'
  | 'poison'
  | 'holy'
  | 'shadow'
  | 'ghost'
  | 'undead';

export type RoRace =
  | 'formless'
  | 'undead'
  | 'brute'
  | 'plant'
  | 'insect'
  | 'fish'
  | 'demon'
  | 'demihuman'
  | 'angel'
  | 'dragon';

export type RoSize = 'small' | 'medium' | 'large';

export type RoJobId =
  | 'novice'
  | 'swordsman'
  | 'magician'
  | 'acolyte'
  | 'archer'
  | 'thief'
  | 'merchant';

export type RoWeaponType =
  | 'barehand'
  | 'dagger'
  | 'sword'
  | 'twohand_sword'
  | 'rod'
  | 'mace'
  | 'bow'
  | 'axe';

export type RoEquipSlotType = 'weapon' | 'armor' | 'shield' | 'headgear' | 'accessory';

export interface RoJobDef {
  id: RoJobId;
  nameZh: string;
  nameEn: string;
  badgeChar: string;
  color: string;
  /** Legacy UI metadata; runtime HP/SP comes from imported level tables. */
  hpBaseFactor: number;
  spBaseFactor: number;
  baseAspdByWeapon: Record<RoWeaponType, number>;
  /** Job Lv 10 / 50 滿級時的職業素質加成 */
  jobBonus: RoBaseStats;
  isRangedMain?: boolean;
  description: string;
}

export interface RoSkillDef {
  id: string;
  jobId: RoJobId;
  nameZh: string;
  nameEn: string;
  maxLevel: number;
  isPassive: boolean;
  spCostBase: number;
  spCostPerLv: number;
  castTimeMs: number;      // 基礎詠唱時間 (受 DEX 縮減)
  cooldownMs: number;      // 技能後延遲 / 冷卻
  element: RoElement | 'weapon';
  isMagical: boolean;
  isHeal?: boolean;
  isSelfBuff?: boolean;
  isAoe?: boolean;
  aoeRadiusPx?: number;
  hitCountBase?: number;   // 例如二連矢 2 段、火箭術 Lv 決定段數
  hitPerLevel?: boolean;   // 火箭/冰箭/雷擊術：Lv 幾就打幾段
  atkMultiplierBase: number;   // Lv1 倍率 (例如 1.3 = 130%)
  atkMultiplierPerLv: number;  // 每級增加倍率
  zenyCost?: number;       // 金錢攻擊消耗 Zeny
  spCostByLevel?: number[];
  zenyCostByLevel?: number[];
  buffDurationMs?: number;
  description: string;
}

export interface RoCardModifiers {
  statBonus?: Partial<RoBaseStats>;
  maxHpFlat?: number;
  maxHpPercent?: number;
  maxSpFlat?: number;
  atkFlat?: number;
  matkPercent?: number;
  hitFlat?: number;
  fleeFlat?: number;
  criFlat?: number;
  perfectDodgeFlat?: number;
  aspdPercent?: number;
  raceDamageMod?: Partial<Record<RoRace, number>>;     // 例如海葵卡對 demihuman +0.20
  sizeDamageMod?: Partial<Record<RoSize, number>>;     // 例如米洛斯卡對 large +0.15
  elementDamageMod?: Partial<Record<RoElement, number>>;
  armorElementChange?: RoElement;                      // 例如幽靈波利卡將鎧甲轉為念屬性
  splashAttackRadiusPx?: number;                       // 巴風特卡：九宮格範圍濺射普攻！
  immuneFreeze?: boolean;                              // 馬克卡：防冰凍
  immuneMagicReflect?: boolean;                        // 黃金蟲卡
}

export interface RoCardDef {
  id: string;
  nameZh: string;
  nameEn: string;
  targetSlot: RoEquipSlotType;
  prefixOrSuffixZh: string; // 例如「幸運的」、「血腥的」、「死神之鐮的」
  prefixOrSuffixEn: string; // e.g., "Lucky", "Of Blood", "Scythe-like"
  isSuffix?: boolean;
  rarity: 'common' | 'rare' | 'mvp';
  modifiers: RoCardModifiers;
  description: string;
}

export interface RoEquipmentDef {
  id: string;
  nameZh: string;
  nameEn: string;
  slot: RoEquipSlotType;
  weaponType?: RoWeaponType;
  weaponLevel?: 1 | 2 | 3 | 4;
  atk: number;
  matkPercent: number;
  def: number;
  mdef: number;
  element: RoElement;
  maxSlots: number;        // 卡片插槽數 [0] ~ [4]
  allowedJobs: RoJobId[] | 'all';
  statBonus?: Partial<RoBaseStats>;
  priceZeny: number;
  description: string;
}

export interface RoEquipmentInstance {
  uid: string;
  itemId: string;
  refineLevel: number;     // +0 ~ +10
  insertedCardIds: string[]; // 已插入的卡片 ID 清單 (長度 <= maxSlots)
}

export interface RoDerivedStats {
  totalStats: RoBaseStats;
  bonusStats: RoBaseStats;
  maxHp: number;
  maxSp: number;
  statusAtk: number;       // 素質 ATK
  weaponAtk: number;       // 武器 ATK
  weaponLevel: number;
  refineAtk: number;       // 精煉 ATK (+7/+10 額外加成)
  cardAtkFlat: number;     // 卡片固定 ATK
  matkMin: number;
  matkMax: number;
  hardDef: number;         // 裝備硬防 (% 減傷)
  softDef: number;         // VIT 軟防 (固定減傷)
  hardMdef: number;
  softMdef: number;
  hit: number;
  flee: number;
  perfectDodge: number;
  cri: number;
  aspd: number;            // 150 ~ 190
  attackIntervalMs: number;
  castTimeReductionRatio: number; // DEX / 150
  armorElement: RoElement;
  weaponElement: RoElement;
  splashAttackRadiusPx: number;
  raceDamageMods: Partial<Record<RoRace, number>>;
  sizeDamageMods: Partial<Record<RoSize, number>>;
  elementDamageMods: Partial<Record<RoElement, number>>;
}

export interface RoMonsterDrop {
  kind: 'card' | 'equip' | 'zeny';
  id: string;
  chance: number; // 0.0 ~ 1.0 (單機爽快調校倍率)
}

export interface RoMonsterDef {
  id: string;
  sourceId?: number;
  baseStats: RoBaseStats;
  nameZh: string;
  nameEn: string;
  level: number;
  isMvp?: boolean;
  isMiniBoss?: boolean;
  maxHp: number;
  atkMin: number;
  atkMax: number;
  def: number;
  mdef: number;
  hit: number;
  flee: number;
  moveSpeed: number;
  attackRangePx: number;
  attackIntervalMs: number;
  aggressive: boolean;
  race: RoRace;
  size: RoSize;
  element: RoElement;
  elementLv: 1 | 2 | 3 | 4;
  baseExp: number;
  jobExp: number;
  colorPrimary: string;
  colorSecondary: string;
  radiusPx: number;
  signatureSkillName?: string;
  drops: RoMonsterDrop[];
}

export interface RoDamageResult {
  isMiss: boolean;
  isPerfectDodge: boolean;
  isCritical: boolean;
  totalDamage: number;
  hitDamages: number[];
  elementMultiplier: number;
  sizeMultiplier: number;
  raceCardMultiplier: number;
  sizeCardMultiplier: number;
}
