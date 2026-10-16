import { RoCardDef, RoEquipmentDef } from './types';

/**
 * 仙境傳說 (Ragnarok Online) 經典裝備與卡片插槽資料庫
 */
export const RO_EQUIPMENTS: Record<string, RoEquipmentDef> = {
  // === 武器 (Weapons) ===
  W_KNIFE: {
    id: 'W_KNIFE',
    nameZh: '短劍',
    nameEn: 'Knife',
    slot: 'weapon',
    weaponType: 'dagger',
    weaponLevel: 1,
    atk: 17,
    matkPercent: 0,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 3,
    allowedJobs: 'all',
    priceZeny: 50,
    description: '初心者入門必備的輕巧短劍，擁有 3 個卡片插槽 [3]，適合練習精煉與插卡組合。'
  },
  W_FALCHION: {
    id: 'W_FALCHION',
    nameZh: '厚刃劍',
    nameEn: 'Falchion',
    slot: 'weapon',
    weaponType: 'sword',
    weaponLevel: 1,
    atk: 42,
    matkPercent: 0,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 3,
    allowedJobs: ['novice', 'swordsman', 'thief', 'merchant'],
    priceZeny: 1500,
    description: '劍刃厚實的單手劍 [3]，對中型魔物具備 100% 體型修正。'
  },
  W_HAEDONGGUM: {
    id: 'W_HAEDONGGUM',
    nameZh: '海東劍',
    nameEn: 'Haedonggum',
    slot: 'weapon',
    weaponType: 'sword',
    weaponLevel: 3,
    atk: 120,
    matkPercent: 10,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 2,
    allowedJobs: ['swordsman', 'thief', 'merchant'],
    statBonus: { int: 3, str: 2 },
    priceZeny: 12000,
    description: '東方流傳的名劍 [2]（Lv3 武器），兼具高物理攻擊與 INT 加成，是一轉時期的夢幻逸品。'
  },
  W_TWOHAND_SWORD: {
    id: 'W_TWOHAND_SWORD',
    nameZh: '雙手巨劍',
    nameEn: 'Two-Handed Sword',
    slot: 'weapon',
    weaponType: 'twohand_sword',
    weaponLevel: 3,
    atk: 160,
    matkPercent: 0,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 2,
    allowedJobs: ['swordsman'],
    statBonus: { str: 3 },
    priceZeny: 15000,
    description: '劍士專屬的重型雙手大劍 [2]，對大型 MVP（如巴風特）擁有 100% 完整體型修正！'
  },
  W_ARC_WAND: {
    id: 'W_ARC_WAND',
    nameZh: '秘銀魔杖',
    nameEn: 'Arc Wand',
    slot: 'weapon',
    weaponType: 'rod',
    weaponLevel: 3,
    atk: 45,
    matkPercent: 25,
    def: 0,
    mdef: 5,
    element: 'neutral',
    maxSlots: 3,
    allowedJobs: ['magician', 'acolyte'],
    statBonus: { int: 4, dex: 2 },
    priceZeny: 8500,
    description: '吉芬高階法師愛用的魔杖 [3]，提供 MATK +25% 與 INT +4。'
  },
  W_FLAIL: {
    id: 'W_FLAIL',
    nameZh: '神聖鏈錘',
    nameEn: 'Holy Flail',
    slot: 'weapon',
    weaponType: 'mace',
    weaponLevel: 2,
    atk: 95,
    matkPercent: 15,
    def: 2,
    mdef: 0,
    element: 'holy',
    maxSlots: 3,
    allowedJobs: ['acolyte', 'swordsman', 'merchant'],
    statBonus: { str: 2, int: 3 },
    priceZeny: 7000,
    description: '附帶聖屬性祝福的鈍器 [3]，敲擊不死系與暗屬性惡魔（巴風特）造成額外神聖重創！'
  },
  W_ARBALEST: {
    id: 'W_ARBALEST',
    nameZh: '角弓',
    nameEn: 'Arbalest',
    slot: 'weapon',
    weaponType: 'bow',
    weaponLevel: 3,
    atk: 110,
    matkPercent: 0,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 2,
    allowedJobs: ['archer', 'thief'],
    statBonus: { dex: 4, agi: 2 },
    priceZeny: 9800,
    description: '斐揚弓手公會名弓 [2]，額外增加 DEX +4 與 AGI +2，大幅強化二連矢威力。'
  },
  W_DAMASCUS: {
    id: 'W_DAMASCUS',
    nameZh: '大馬士革短劍',
    nameEn: 'Damascus',
    slot: 'weapon',
    weaponType: 'dagger',
    weaponLevel: 3,
    atk: 118,
    matkPercent: 0,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 2,
    allowedJobs: ['swordsman', 'magician', 'archer', 'thief', 'merchant'],
    statBonus: { agi: 3, luk: 2 },
    priceZeny: 11000,
    description: '百鍊千錘的波紋短劍 [2]，極高攻速，是盜賊觸發二刀連擊的首選神兵。'
  },
  W_BATTLE_AXE: {
    id: 'W_BATTLE_AXE',
    nameZh: '狂戰巨斧',
    nameEn: 'Battle Axe',
    slot: 'weapon',
    weaponType: 'axe',
    weaponLevel: 3,
    atk: 145,
    matkPercent: 0,
    def: 0,
    mdef: 0,
    element: 'neutral',
    maxSlots: 4,
    allowedJobs: ['swordsman', 'merchant'],
    statBonus: { str: 4 },
    priceZeny: 10500,
    description: '擁有 4 個卡片插槽 [4] 的重型戰斧，插滿 4 張卡片後能讓「金錢攻擊」爆發驚人倍率！'
  },
  W_BAPHOMET_SCYTHE: {
    id: 'W_BAPHOMET_SCYTHE',
    nameZh: '巴風特死神之鐮',
    nameEn: 'Crescent Scythe',
    slot: 'weapon',
    weaponType: 'twohand_sword',
    weaponLevel: 4,
    atk: 195,
    matkPercent: 20,
    def: 0,
    mdef: 0,
    element: 'shadow',
    maxSlots: 2,
    allowedJobs: 'all',
    statBonus: { str: 5, agi: 5, luk: 10 },
    priceZeny: 99999,
    description: '【MVP 傳說武器】擊敗迷藏森林霸主巴風特掉落的魔鎌 [2]（Lv4 武器），全職業皆可揮舞，暴擊與力量大幅躍升！'
  },

  // === 防具、頭飾與飾品 (Armors / Shields / Headgears / Accessories) ===
  A_ADVENTURER_SUIT: {
    id: 'A_ADVENTURER_SUIT',
    nameZh: '冒險衣',
    nameEn: 'Adventurer Suit',
    slot: 'armor',
    atk: 0,
    matkPercent: 0,
    def: 15,
    mdef: 2,
    element: 'neutral',
    maxSlots: 1,
    allowedJobs: 'all',
    priceZeny: 1000,
    description: '輕便耐穿的冒險者皮甲 [1]，可插入波利卡、綠棉蟲卡、馬克卡或幽靈波利卡。'
  },
  A_SAINT_ROBE: {
    id: 'A_SAINT_ROBE',
    nameZh: '聖職之衣',
    nameEn: 'Saint Robe',
    slot: 'armor',
    atk: 0,
    matkPercent: 0,
    def: 32,
    mdef: 10,
    element: 'neutral',
    maxSlots: 1,
    allowedJobs: 'all',
    statBonus: { vit: 2, int: 2 },
    priceZeny: 8000,
    description: '附有神聖祈禱紋章的高階長袍 [1]，提供優異的物理與魔法防禦。'
  },
  S_GUARD: {
    id: 'S_GUARD',
    nameZh: '圓盾',
    nameEn: 'Guard',
    slot: 'shield',
    atk: 0,
    matkPercent: 0,
    def: 18,
    mdef: 3,
    element: 'neutral',
    maxSlots: 1,
    allowedJobs: 'all',
    priceZeny: 1200,
    description: '堅固的防禦圓盾 [1]，可插入黃金蟲卡。'
  },
  H_APPLE_ARCHER: {
    id: 'H_APPLE_ARCHER',
    nameZh: '蘋果頭飾',
    nameEn: 'Apple of Archer',
    slot: 'headgear',
    atk: 0,
    matkPercent: 0,
    def: 5,
    mdef: 0,
    element: 'neutral',
    maxSlots: 1,
    allowedJobs: 'all',
    statBonus: { dex: 3 },
    priceZeny: 6000,
    description: 'RO 最具代表性的經典頭飾 [1]，頂著一顆紅蘋果並插著箭矢，DEX +3！'
  },
  H_MAJESTIC_GOAT: {
    id: 'H_MAJESTIC_GOAT',
    nameZh: '巴風特角',
    nameEn: 'Majestic Goat',
    slot: 'headgear',
    atk: 15,
    matkPercent: 10,
    def: 12,
    mdef: 5,
    element: 'neutral',
    maxSlots: 1,
    allowedJobs: 'all',
    statBonus: { str: 5, int: 3 },
    priceZeny: 50000,
    description: '【MVP 尊榮頭飾】象徵擊敗迷藏森林魔王的巨大山羊角頭盔 [1]，STR +5、INT +3、ATK +15！'
  },
  ACC_CLIP: {
    id: 'ACC_CLIP',
    nameZh: '髮夾',
    nameEn: 'Clip',
    slot: 'accessory',
    atk: 0,
    matkPercent: 0,
    def: 2,
    mdef: 2,
    element: 'neutral',
    maxSlots: 1,
    allowedJobs: 'all',
    statBonus: { luk: 2, agi: 2 },
    priceZeny: 3500,
    description: '附有 1 個卡片插槽 [1] 的魔法髮夾，額外增加 LUK +2 與 AGI +2。'
  }
};

/**
 * 仙境傳說 (Ragnarok Online) 10 張代表性魔物與 MVP 卡片資料庫
 */
export const RO_CARDS: Record<string, RoCardDef> = {
  CARD_PORING: {
    id: 'CARD_PORING',
    nameZh: '波利卡片',
    nameEn: 'Poring Card',
    targetSlot: 'armor',
    prefixOrSuffixZh: '幸運的',
    prefixOrSuffixEn: 'Lucky',
    rarity: 'common',
    modifiers: {
      statBonus: { luk: 2 },
      perfectDodgeFlat: 1
    },
    description: '【鎧甲插槽】LUK +2、完全迴避 (Perfect Dodge) +1。賦予裝備「幸運的 (Lucky)」前綴。'
  },
  CARD_FABRE: {
    id: 'CARD_FABRE',
    nameZh: '綠棉蟲卡片',
    nameEn: 'Fabre Card',
    targetSlot: 'weapon',
    prefixOrSuffixZh: '體力的',
    prefixOrSuffixEn: 'Vital',
    rarity: 'common',
    modifiers: {
      statBonus: { vit: 1 },
      maxHpFlat: 100
    },
    description: '【武器插槽】VIT +1、MaxHP +100。新手劍士撐血量的經典卡片（可插 4 張變 +400 HP！）。'
  },
  CARD_LUNATIC: {
    id: 'CARD_LUNATIC',
    nameZh: '瘋兔卡片',
    nameEn: 'Lunatic Card',
    targetSlot: 'weapon',
    prefixOrSuffixZh: '幸運草的',
    prefixOrSuffixEn: 'Lucky',
    rarity: 'common',
    modifiers: {
      statBonus: { luk: 1 },
      criFlat: 1,
      perfectDodgeFlat: 1
    },
    description: '【武器插槽】LUK +1、CRI 暴擊率 +1、完全迴避 +1。'
  },
  CARD_HYDRA: {
    id: 'CARD_HYDRA',
    nameZh: '海葵卡片',
    nameEn: 'Hydra Card',
    targetSlot: 'weapon',
    prefixOrSuffixZh: '血腥的',
    prefixOrSuffixEn: 'Bloody',
    rarity: 'rare',
    modifiers: {
      raceDamageMod: { demihuman: 0.2, undead: 0.15 },
      atkFlat: 8
    },
    description: '【武器插槽】對人形系魔物傷害 +20%、不死系 +15%、ATK +8。賦予「血腥的 (Bloody)」前綴。'
  },
  CARD_SOLDIER_SKELETON: {
    id: 'CARD_SOLDIER_SKELETON',
    nameZh: '邪骸士兵卡片',
    nameEn: 'Soldier Skeleton Card',
    targetSlot: 'weapon',
    prefixOrSuffixZh: '暴擊的',
    prefixOrSuffixEn: 'Critical',
    rarity: 'rare',
    modifiers: {
      criFlat: 9
    },
    description: '【武器插槽】CRI 暴擊率 +9%！插滿 3 張即可增加 +27% 暴擊率，刀刀紅底星芒暴擊！'
  },
  CARD_MINOROUS: {
    id: 'CARD_MINOROUS',
    nameZh: '米洛斯卡片',
    nameEn: 'Minorous Card',
    targetSlot: 'weapon',
    prefixOrSuffixZh: '巨大的',
    prefixOrSuffixEn: 'Titan',
    rarity: 'rare',
    modifiers: {
      sizeDamageMod: { large: 0.15 },
      atkFlat: 5
    },
    description: '【武器插槽】對大型魔物（如 MVP 巴風特、月夜貓）傷害 +15%、ATK +5。討伐巨型 Boss 必備！'
  },
  CARD_MARC: {
    id: 'CARD_MARC',
    nameZh: '馬克卡片',
    nameEn: 'Marc Card',
    targetSlot: 'armor',
    prefixOrSuffixZh: '不凍的',
    prefixOrSuffixEn: 'Unfrozen',
    rarity: 'rare',
    modifiers: {
      immuneFreeze: true,
      maxHpPercent: 0.05
    },
    description: '【鎧甲插槽】絕對不會陷入冰凍狀態，且 MaxHP +5%。賦予「不凍的 (Unfrozen)」前綴。'
  },
  CARD_GHOSTRING: {
    id: 'CARD_GHOSTRING',
    nameZh: '幽靈波利卡片',
    nameEn: 'Ghostring Card',
    targetSlot: 'armor',
    prefixOrSuffixZh: '幽靈的',
    prefixOrSuffixEn: 'Ghost',
    rarity: 'mvp',
    modifiers: {
      armorElementChange: 'ghost'
    },
    description: '【鎧甲插槽】將自身防具屬性永久轉為「念屬性 Lv1」，使所有無屬性物理攻擊對你只造成 25% 傷害！'
  },
  CARD_GTB: {
    id: 'CARD_GTB',
    nameZh: '黃金蟲卡片',
    nameEn: 'Golden Thief Bug Card',
    targetSlot: 'shield',
    prefixOrSuffixZh: '黃金蟲的',
    prefixOrSuffixEn: 'Of Golden Thief Bug',
    isSuffix: true,
    rarity: 'mvp',
    modifiers: {
      immuneMagicReflect: true,
      maxSpFlat: 80,
      fleeFlat: 15
    },
    description: '【盾牌插槽 / MVP 卡】傳說中的黃金蟲卡！提供強大魔力護盾、MaxSP +80、FLEE +15。'
  },
  CARD_BAPHOMET: {
    id: 'CARD_BAPHOMET',
    nameZh: '巴風特卡片',
    nameEn: 'Baphomet Card',
    targetSlot: 'weapon',
    prefixOrSuffixZh: '死神之鐮的',
    prefixOrSuffixEn: 'Scythe-like',
    rarity: 'mvp',
    modifiers: {
      hitFlat: -10,
      atkFlat: 25,
      splashAttackRadiusPx: 135
    },
    description: '【武器插槽 / 終極 MVP 卡】HIT -10, ATK +25，使所有普通攻擊化為「九宮格範圍擴散濺射傷害 (Splash Attack)」！'
  }
};
