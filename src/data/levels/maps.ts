/**
 * 仙境傳說 (Ragnarok Online) 單機核心底座 — 四大經典區域地圖與傳送陣配置
 * 1. prt_city   : 普隆德拉王都 (中央噴水池、卡普拉、精煉鐵匠霍爾格倫、轉職大廳)
 * 2. prt_fild08 : 普隆德拉南門原野 (波利、綠棉蟲、瘋兔、天使波利、黃金蟲 MVP)
 * 3. payon      : 斐揚山城與古洞窟 (弓箭手轉職官、腐屍、邪骸弓箭手、月夜貓 MVP)
 * 4. prt_maze03 : 迷藏森林深處祭壇 (吉芬魔法師考官、迷宮交叉傳送陣、小巴風特、終極 MVP 巴風特)
 */

export interface RoNpcPlacement {
  id: string;
  nameZh: string;
  roleBadge: string;
  x: number;
  y: number;
  color: string;
  dialogueRootId: string;
  portraitUrl?: string;
}

export interface RoWarpPortal {
  id: string;
  labelZh: string;
  x: number;
  y: number;
  targetMapId: string;
  targetX: number;
  targetY: number;
}

export interface RoMonsterSpawnRule {
  monsterId: string;
  count: number;
  respawnMs: number;
}

export interface RoMapDef {
  id: string;
  nameZh: string;
  codeName: string;
  bgmTheme: 'prontera' | 'field' | 'payon' | 'maze';
  bgGradientTop: string;
  bgGradientBottom: string;
  gridColor: string;
  decorType: 'castle_plaza' | 'sunny_meadow' | 'bamboo_cave' | 'labyrinth_altar';
  spawnX: number;
  spawnY: number;
  npcs: RoNpcPlacement[];
  portals: RoWarpPortal[];
  spawns: RoMonsterSpawnRule[];
}

export const RO_MAPS: Record<string, RoMapDef> = {
  prt_city: {
    id: 'prt_city',
    nameZh: '盧恩米德加茲王都 普隆德拉',
    codeName: 'prt_city',
    bgmTheme: 'prontera',
    bgGradientTop: '#d7e6f5',
    bgGradientBottom: '#b9cde3',
    gridColor: 'rgba(65, 105, 165, 0.14)',
    decorType: 'castle_plaza',
    spawnX: 640,
    spawnY: 380,
    npcs: [
      {
        id: 'NPC_KAFRA',
        nameZh: '卡普拉服務人員 克拉拉',
        roleBadge: 'Kafra 傳送/恢復',
        x: 640,
        y: 260,
        color: '#3b82f6',
        dialogueRootId: 'DLG_KAFRA_ROOT',
        portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png'
      },
      {
        id: 'NPC_HOLLGREHENN',
        nameZh: '精煉鐵匠 霍爾格倫',
        roleBadge: '武器防具精煉 +1~+10',
        x: 840,
        y: 290,
        color: '#d97706',
        dialogueRootId: 'DLG_REFINER_ROOT'
      },
      {
        id: 'NPC_JOB_SWORDSMAN',
        nameZh: '劍士工會考官 雷恩',
        roleBadge: '劍士轉職',
        x: 340,
        y: 210,
        color: '#dc2626',
        dialogueRootId: 'DLG_JOB_SWORDSMAN'
      },
      {
        id: 'NPC_JOB_ACOLYTE',
        nameZh: '大教堂馬雷神父',
        roleBadge: '服事轉職',
        x: 940,
        y: 210,
        color: '#eab308',
        dialogueRootId: 'DLG_JOB_ACOLYTE'
      },
      {
        id: 'NPC_JOB_THIEF',
        nameZh: '盜賊公會特使 魅影',
        roleBadge: '盜賊轉職',
        x: 340,
        y: 470,
        color: '#7c3aed',
        dialogueRootId: 'DLG_JOB_THIEF'
      },
      {
        id: 'NPC_JOB_MERCHANT',
        nameZh: '商人工會長 曼蒙',
        roleBadge: '商人轉職',
        x: 940,
        y: 470,
        color: '#b45309',
        dialogueRootId: 'DLG_JOB_MERCHANT'
      }
    ],
    portals: [
      {
        id: 'PORTAL_PRT_TO_SOUTH',
        labelZh: '▼ 往 普隆德拉南門波利原野 (prt_fild08)',
        x: 640,
        y: 650,
        targetMapId: 'prt_fild08',
        targetX: 640,
        targetY: 120
      },
      {
        id: 'PORTAL_PRT_TO_MAZE',
        labelZh: '▲ 往 北方迷藏森林深處 (prt_maze03)',
        x: 640,
        y: 80,
        targetMapId: 'prt_maze03',
        targetX: 640,
        targetY: 610
      },
      {
        id: 'PORTAL_PRT_TO_PAYON',
        labelZh: '▶ 往 斐揚山城與古洞窟 (payon)',
        x: 1190,
        y: 360,
        targetMapId: 'payon',
        targetX: 140,
        targetY: 360
      }
    ],
    spawns: [
      // 王都南側訓練木人區有溫馴波利供新手直接測試公式
      { monsterId: 'PORING', count: 3, respawnMs: 4000 }
    ]
  },

  prt_fild08: {
    id: 'prt_fild08',
    nameZh: '普隆德拉南門 波利原野',
    codeName: 'prt_fild08',
    bgmTheme: 'field',
    bgGradientTop: '#b8e994',
    bgGradientBottom: '#78e08f',
    gridColor: 'rgba(34, 120, 60, 0.14)',
    decorType: 'sunny_meadow',
    spawnX: 640,
    spawnY: 130,
    npcs: [
      {
        id: 'NPC_SOUTH_GUIDE',
        nameZh: '南門初心者教官 蕾娜',
        roleBadge: '戰鬥與轉職指導',
        x: 520,
        y: 125,
        color: '#2563eb',
        dialogueRootId: 'DLG_SOUTH_GUIDE',
        portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png'
      }
    ],
    portals: [
      {
        id: 'PORTAL_SOUTH_TO_PRT',
        labelZh: '▲ 返回 普隆德拉王都 (prt_city)',
        x: 640,
        y: 65,
        targetMapId: 'prt_city',
        targetX: 640,
        targetY: 580
      },
      {
        id: 'PORTAL_SOUTH_TO_PAYON',
        labelZh: '▶ 往 斐揚山城與古洞窟 (payon)',
        x: 1190,
        y: 360,
        targetMapId: 'payon',
        targetX: 140,
        targetY: 360
      }
    ],
    spawns: [
      { monsterId: 'PORING', count: 6, respawnMs: 3500 },
      { monsterId: 'FABRE', count: 4, respawnMs: 4000 },
      { monsterId: 'LUNATIC', count: 4, respawnMs: 4000 },
      { monsterId: 'POPORING', count: 3, respawnMs: 6000 },
      { monsterId: 'ANGELING', count: 1, respawnMs: 18000 },
      { monsterId: 'MVP_GTB', count: 1, respawnMs: 25000 }
    ]
  },

  payon: {
    id: 'payon',
    nameZh: '斐揚弓手村與古洞窟',
    codeName: 'payon',
    bgmTheme: 'payon',
    bgGradientTop: '#4a3f55',
    bgGradientBottom: '#2b2435',
    gridColor: 'rgba(212, 163, 115, 0.12)',
    decorType: 'bamboo_cave',
    spawnX: 180,
    spawnY: 360,
    npcs: [
      {
        id: 'NPC_JOB_ARCHER',
        nameZh: '斐揚弓箭手公會長 韓蒼',
        roleBadge: '弓箭手轉職',
        x: 240,
        y: 200,
        color: '#10b981',
        dialogueRootId: 'DLG_JOB_ARCHER'
      },
      {
        id: 'NPC_PAYON_KAFRA',
        nameZh: '斐揚卡普拉 美優',
        roleBadge: 'Kafra 傳送/恢復',
        x: 240,
        y: 500,
        color: '#3b82f6',
        dialogueRootId: 'DLG_KAFRA_ROOT',
        portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png'
      }
    ],
    portals: [
      {
        id: 'PORTAL_PAYON_TO_PRT',
        labelZh: '◀ 返回 普隆德拉王都 (prt_city)',
        x: 75,
        y: 360,
        targetMapId: 'prt_city',
        targetX: 1100,
        targetY: 360
      },
      {
        id: 'PORTAL_PAYON_TO_MAZE',
        labelZh: '▲ 密道往 迷藏森林深處 (prt_maze03)',
        x: 640,
        y: 70,
        targetMapId: 'prt_maze03',
        targetX: 640,
        targetY: 610
      }
    ],
    spawns: [
      { monsterId: 'ZOMBIE', count: 5, respawnMs: 5000 },
      { monsterId: 'ARCHER_SKELETON', count: 4, respawnMs: 6000 },
      { monsterId: 'MVP_MOONLIGHT', count: 1, respawnMs: 25000 }
    ]
  },

  prt_maze03: {
    id: 'prt_maze03',
    nameZh: '迷藏森林 3F 巴風特祭壇',
    codeName: 'prt_maze03',
    bgmTheme: 'maze',
    bgGradientTop: '#1f1638',
    bgGradientBottom: '#0f0a1c',
    gridColor: 'rgba(168, 85, 247, 0.14)',
    decorType: 'labyrinth_altar',
    spawnX: 640,
    spawnY: 600,
    npcs: [
      {
        id: 'NPC_JOB_MAGICIAN',
        nameZh: '吉芬大魔導考官 賽莉亞',
        roleBadge: '魔法師轉職',
        x: 420,
        y: 590,
        color: '#60a5fa',
        dialogueRootId: 'DLG_JOB_MAGICIAN'
      },
      {
        id: 'NPC_MAZE_MONUMENT',
        nameZh: '迷藏森林古老石碑',
        roleBadge: '迷宮秘錄 & 巴風特召喚',
        x: 860,
        y: 590,
        color: '#c084fc',
        dialogueRootId: 'DLG_MAZE_MONUMENT',
        portraitUrl: '/assets/illustrations/portraits/baphomet_mvp.png'
      }
    ],
    portals: [
      {
        id: 'PORTAL_MAZE_TO_PRT',
        labelZh: '▼ 返回 普隆德拉王都 (prt_city)',
        x: 640,
        y: 665,
        targetMapId: 'prt_city',
        targetX: 640,
        targetY: 140
      },
      {
        id: 'PORTAL_MAZE_WARP_WEST',
        labelZh: '🌀 迷宮折躍陣 (西 -> 東北角祭壇)',
        x: 130,
        y: 360,
        targetMapId: 'prt_maze03',
        targetX: 1050,
        targetY: 160
      },
      {
        id: 'PORTAL_MAZE_WARP_EAST',
        labelZh: '🌀 迷宮折躍陣 (東 -> 中央巴風特王座)',
        x: 1150,
        y: 360,
        targetMapId: 'prt_maze03',
        targetX: 640,
        targetY: 260
      }
    ],
    spawns: [
      { monsterId: 'BAPHOMET_JR', count: 5, respawnMs: 6500 },
      { monsterId: 'MVP_BAPHOMET', count: 1, respawnMs: 30000 }
    ]
  }
};
