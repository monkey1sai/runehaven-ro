import { RoMonsterDef } from './types';
import { MONSTER_STATS } from '../generated/rathenaPreRe';

/**
 * 仙境傳說 (Ragnarok Online) 經典魔物與 MVP Boss 資料庫
 */
// Canvas presentation and sandbox loot only; combat fields are imported below.
const MONSTER_PRESENTATION: Record<string, Pick<RoMonsterDef,
  'id' | 'nameZh' | 'nameEn' | 'moveSpeed' | 'attackRangePx' |
  'colorPrimary' | 'colorSecondary' | 'radiusPx' | 'drops' | 'isMvp' | 'isMiniBoss' | 'signatureSkillName'>> = {
  PORING: {
    id: 'PORING',
    nameZh: '波利',
    nameEn: 'Poring',
    moveSpeed: 65,
    attackRangePx: 42,
    colorPrimary: '#ff8fb8',
    colorSecondary: '#ffd1e3',
    radiusPx: 20,
    drops: [
      { kind: 'card', id: 'CARD_PORING', chance: 0.22 },
      { kind: 'equip', id: 'H_APPLE_ARCHER', chance: 0.12 }
    ]
  },
  FABRE: {
    id: 'FABRE',
    nameZh: '綠棉蟲',
    nameEn: 'Fabre',
    moveSpeed: 60,
    attackRangePx: 40,
    colorPrimary: '#72cf5f',
    colorSecondary: '#b8f2a6',
    radiusPx: 17,
    drops: [
      { kind: 'card', id: 'CARD_FABRE', chance: 0.25 },
      { kind: 'equip', id: 'W_KNIFE', chance: 0.15 }
    ]
  },
  LUNATIC: {
    id: 'LUNATIC',
    nameZh: '瘋兔',
    nameEn: 'Lunatic',
    moveSpeed: 82,
    attackRangePx: 42,
    colorPrimary: '#f2ece4',
    colorSecondary: '#ff9eb5',
    radiusPx: 18,
    drops: [
      { kind: 'card', id: 'CARD_LUNATIC', chance: 0.25 },
      { kind: 'equip', id: 'ACC_CLIP', chance: 0.15 }
    ]
  },
  POPORING: {
    id: 'POPORING',
    nameZh: '波波利',
    nameEn: 'Poporing',
    moveSpeed: 75,
    attackRangePx: 45,
    colorPrimary: '#5cd66f',
    colorSecondary: '#a9f5b5',
    radiusPx: 22,
    drops: [
      { kind: 'card', id: 'CARD_PORING', chance: 0.25 },
      { kind: 'equip', id: 'W_FALCHION', chance: 0.22 }
    ]
  },
  ANGELING: {
    id: 'ANGELING',
    nameZh: '天使波利',
    nameEn: 'Angeling',
    isMiniBoss: true,
    moveSpeed: 95,
    attackRangePx: 50,
    colorPrimary: '#ffe380',
    colorSecondary: '#ffffff',
    radiusPx: 27,
    signatureSkillName: '聖靈召喚',
    drops: [
      { kind: 'equip', id: 'A_SAINT_ROBE', chance: 0.45 },
      { kind: 'card', id: 'CARD_GHOSTRING', chance: 0.35 }
    ]
  },
  ZOMBIE: {
    id: 'ZOMBIE',
    nameZh: '腐屍',
    nameEn: 'Zombie',
    moveSpeed: 55,
    attackRangePx: 45,
    colorPrimary: '#6d8a74',
    colorSecondary: '#3b4f41',
    radiusPx: 21,
    drops: [
      { kind: 'card', id: 'CARD_HYDRA', chance: 0.28 },
      { kind: 'equip', id: 'W_FLAIL', chance: 0.25 }
    ]
  },
  ARCHER_SKELETON: {
    id: 'ARCHER_SKELETON',
    nameZh: '邪骸弓箭手',
    nameEn: 'Archer Skeleton',
    moveSpeed: 78,
    attackRangePx: 195,
    colorPrimary: '#d8d2c5',
    colorSecondary: '#a63a3a',
    radiusPx: 21,
    signatureSkillName: '二連矢',
    drops: [
      { kind: 'card', id: 'CARD_SOLDIER_SKELETON', chance: 0.35 },
      { kind: 'equip', id: 'W_ARBALEST', chance: 0.3 },
      { kind: 'equip', id: 'H_APPLE_ARCHER', chance: 0.25 }
    ]
  },
  BAPHOMET_JR: {
    id: 'BAPHOMET_JR',
    nameZh: '小巴風特',
    nameEn: 'Baphomet Jr.',
    moveSpeed: 125,
    attackRangePx: 52,
    colorPrimary: '#8c52ff',
    colorSecondary: '#ff5277',
    radiusPx: 21,
    drops: [
      { kind: 'card', id: 'CARD_MINOROUS', chance: 0.35 },
      { kind: 'card', id: 'CARD_MARC', chance: 0.3 },
      { kind: 'equip', id: 'W_HAEDONGGUM', chance: 0.28 },
      { kind: 'equip', id: 'W_DAMASCUS', chance: 0.28 }
    ]
  },
  MVP_GTB: {
    id: 'MVP_GTB',
    nameZh: '黃金蟲',
    nameEn: 'Golden Thief Bug',
    isMvp: true,
    moveSpeed: 105,
    attackRangePx: 58,
    colorPrimary: '#ffd700',
    colorSecondary: '#ff8c00',
    radiusPx: 32,
    signatureSkillName: '黃金烈焰衝擊',
    drops: [
      { kind: 'card', id: 'CARD_GTB', chance: 0.65 },
      { kind: 'equip', id: 'W_BATTLE_AXE', chance: 0.5 },
      { kind: 'equip', id: 'S_GUARD', chance: 0.6 }
    ]
  },
  MVP_MOONLIGHT: {
    id: 'MVP_MOONLIGHT',
    nameZh: '月夜貓',
    nameEn: 'Moonlight Flower',
    isMvp: true,
    moveSpeed: 130,
    attackRangePx: 65,
    colorPrimary: '#ff9e44',
    colorSecondary: '#ffe57f',
    radiusPx: 30,
    signatureSkillName: '九尾業火陣',
    drops: [
      { kind: 'equip', id: 'W_ARC_WAND', chance: 0.6 },
      { kind: 'card', id: 'CARD_MARC', chance: 0.55 },
      { kind: 'card', id: 'CARD_SOLDIER_SKELETON', chance: 0.55 }
    ]
  },
  MVP_BAPHOMET: {
    id: 'MVP_BAPHOMET',
    nameZh: '巴風特',
    nameEn: 'Baphomet',
    isMvp: true,
    moveSpeed: 135,
    attackRangePx: 78,
    colorPrimary: '#5e17eb',
    colorSecondary: '#ff1e56',
    radiusPx: 38,
    signatureSkillName: '怒雷強擊 (Lord of Vermilion)',
    drops: [
      { kind: 'card', id: 'CARD_BAPHOMET', chance: 0.85 },
      { kind: 'equip', id: 'W_BAPHOMET_SCYTHE', chance: 0.85 },
      { kind: 'equip', id: 'H_MAJESTIC_GOAT', chance: 0.85 }
    ]
  }
};

export const RO_MONSTERS: Record<string, RoMonsterDef> = Object.fromEntries(
  Object.entries(MONSTER_PRESENTATION).map(([id, presentation]) => [
    id, { ...presentation, ...MONSTER_STATS[id as keyof typeof MONSTER_STATS] }
  ])
);

