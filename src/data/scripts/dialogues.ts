import { RoJobId } from '../stats/types';

/**
 * 仙境傳說 (Ragnarok Online) 經典劇本與六大職業轉職任務對話系統
 */

export type DialogueAction =
  | { type: 'heal_full' }
  | { type: 'warp_map'; mapId: string; x: number; y: number }
  | { type: 'refine_weapon' }
  | { type: 'job_change'; targetJob: RoJobId; rewardEquipId: string }
  | { type: 'grant_job10_ready' }
  | { type: 'spawn_baphomet_now' };

export interface RoDialogueChoice {
  label: string;
  nextId?: string;
  action?: DialogueAction;
}

export interface RoDialogueNode {
  id: string;
  speakerName: string;
  portraitUrl?: string;
  text: string;
  choices: RoDialogueChoice[];
}

export const RO_DIALOGUES: Record<string, RoDialogueNode> = {
  // === 卡普拉服務人員 (Kafra Service) ===
  DLG_KAFRA_ROOT: {
    id: 'DLG_KAFRA_ROOT',
    speakerName: '卡普拉服務人員 克拉拉',
    portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png',
    text: '歡迎光臨「卡普拉服務股份有限公司」～卡普拉永遠陪伴在您身邊！請問今天需要什麼服務呢？（我們提供免費 HP/SP 完全恢復與各大經典區域傳送服務喔！）',
    choices: [
      {
        label: '💖 住宿休息（立即完全恢復 HP 與 SP）',
        action: { type: 'heal_full' },
        nextId: 'DLG_KAFRA_HEALED'
      },
      {
        label: '🏰 傳送至：普隆德拉王都廣場 (prt_city)',
        action: { type: 'warp_map', mapId: 'prt_city', x: 640, y: 360 }
      },
      {
        label: '🌱 傳送至：普隆德拉南門波利原野 (prt_fild08)',
        action: { type: 'warp_map', mapId: 'prt_fild08', x: 640, y: 140 }
      },
      {
        label: '🏹 傳送至：斐揚弓手村與古洞窟 (payon)',
        action: { type: 'warp_map', mapId: 'payon', x: 180, y: 360 }
      },
      {
        label: '🔮 傳送至：北方迷藏森林 3F 巴風特祭壇 (prt_maze03)',
        action: { type: 'warp_map', mapId: 'prt_maze03', x: 640, y: 600 }
      },
      { label: '結束對話' }
    ]
  },
  DLG_KAFRA_HEALED: {
    id: 'DLG_KAFRA_HEALED',
    speakerName: '卡普拉服務人員 克拉拉',
    portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png',
    text: '✨ 已為您施展卡普拉元氣回復！您的 HP 與 SP 已經完全補滿囉，祝您旅途愉快、打寶掉卡運氣滿滿！',
    choices: [{ label: '謝謝卡普拉姊姊！' }]
  },

  // === 普隆德拉精煉鐵匠 霍爾格倫 (Hollgrehenn) ===
  DLG_REFINER_ROOT: {
    id: 'DLG_REFINER_ROOT',
    speakerName: '精煉鐵匠 霍爾格倫',
    text: '鏗！鏗！我是普隆德拉最出名的精煉鐵匠霍爾格倫！只要花費 200 Zeny，我就能幫你把手中穿戴的武器精煉提升 +1（最高 +10，+7 以上還有額外精煉暴衝 ATK 加成）！在本單機底座中，我保證不爆裝！要敲一下嗎？',
    choices: [
      {
        label: '🔨 精煉當前武器 (+1 精煉等級，消耗 200 Zeny)',
        action: { type: 'refine_weapon' },
        nextId: 'DLG_REFINER_DONE'
      },
      { label: '下次再來找你敲武器' }
    ]
  },
  DLG_REFINER_DONE: {
    id: 'DLG_REFINER_DONE',
    speakerName: '精煉鐵匠 霍爾格倫',
    text: '噹噹——！！好極了！聽這清脆的金屬共鳴聲，你的武器光芒又更耀眼了！還要繼續往上敲嗎？',
    choices: [
      {
        label: '🔨 再敲一下！繼續精煉當前武器 (+1)',
        action: { type: 'refine_weapon' },
        nextId: 'DLG_REFINER_DONE'
      },
      { label: '太棒了，我去試試刀！' }
    ]
  },

  // === 南門初心者教官 ===
  DLG_SOUTH_GUIDE: {
    id: 'DLG_SOUTH_GUIDE',
    speakerName: '南門初心者教官 蕾娜',
    portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png',
    text: '嗨，年輕的冒險者！這裡是普隆德拉南門外的波利原野。只要點擊魔物就能自動普攻，按數字鍵 1~6 可施放技能！當你的 Job Lv 達到 10 時，就能回普隆德拉或前往斐揚、迷藏森林轉職為六大一轉職業！想立刻保送 Job Lv.10 體驗轉職嗎？',
    choices: [
      {
        label: '⚡ 教官特訓：立即將 Job Lv 提升至 10 並點滿基本技能！',
        action: { type: 'grant_job10_ready' },
        nextId: 'DLG_SOUTH_GUIDE_DONE'
      },
      { label: '我想自己先打波利練功體驗掉卡！' }
    ]
  },
  DLG_SOUTH_GUIDE_DONE: {
    id: 'DLG_SOUTH_GUIDE_DONE',
    speakerName: '南門初心者教官 蕾娜',
    portraitUrl: '/assets/illustrations/portraits/kafra_portrait.png',
    text: '🎉 特訓完成！你的 Job Lv 已達 10 且「基本技能」已達 Lv.9！現在你可以隨時返回北邊的普隆德拉王都找六大職業轉職考官轉職囉！',
    choices: [
      {
        label: '🏰 立即傳送回普隆德拉王都轉職大廳',
        action: { type: 'warp_map', mapId: 'prt_city', x: 640, y: 360 }
      },
      { label: '好的，謝謝教官！' }
    ]
  },

  // === 1. 劍士轉職考官 ===
  DLG_JOB_SWORDSMAN: {
    id: 'DLG_JOB_SWORDSMAN',
    speakerName: '劍士工會考官 雷恩',
    text: '喝啊！歡迎來到劍士工會！真正的劍士是隊伍最堅實的盾與最鋒利的刃，以高 STR 與高 VIT 施展「狂擊 (Bash)」、「怒爆 (Magnum Break)」與「霸體 (Endure)」。你準備好接受劍士之道了嗎？',
    choices: [
      {
        label: '⚔️ 我要轉職成為「劍士 (Swordsman)」！（贈送：海東劍 [2]）',
        action: { type: 'job_change', targetJob: 'swordsman', rewardEquipId: 'W_HAEDONGGUM' }
      },
      { label: '我再考慮看看其他職業' }
    ]
  },

  // === 2. 魔法師轉職考官 ===
  DLG_JOB_MAGICIAN: {
    id: 'DLG_JOB_MAGICIAN',
    speakerName: '吉芬大魔導考官 賽莉亞',
    text: '星辰與四大元素的低語，你聽見了嗎？身為魔法師，我們以高 INT 提升 MATK，並以高 DEX 縮減詠唱時間，駕馭「火箭術」、「冰箭術」、「雷擊術」與念屬性「心靈爆破」！要加入吉芬魔法學院嗎？',
    choices: [
      {
        label: '🔮 我要轉職成為「魔法師 (Magician)」！（贈送：秘銀魔杖 [3]）',
        action: { type: 'job_change', targetJob: 'magician', rewardEquipId: 'W_ARC_WAND' }
      },
      { label: '我再考慮看看' }
    ]
  },

  // === 3. 服事轉職考官 ===
  DLG_JOB_ACOLYTE: {
    id: 'DLG_JOB_ACOLYTE',
    speakerName: '大教堂馬雷神父',
    text: '願奧丁神的光輝照耀你，孩子。服事不僅能以「治癒術」、「天使之賜福」與「加速術」守護生命，面對斐揚洞窟的不死系腐屍與邪骸戰士時，神聖的治癒之光更能化為淨化魔物的利刃！你願立下神聖誓言嗎？',
    choices: [
      {
        label: '✨ 我要轉職成為「服事 (Acolyte)」！（贈送：神聖鏈錘 [3]）',
        action: { type: 'job_change', targetJob: 'acolyte', rewardEquipId: 'W_FLAIL' }
      },
      { label: '願神祝福您，我再想想' }
    ]
  },

  // === 4. 弓箭手轉職考官 ===
  DLG_JOB_ARCHER: {
    id: 'DLG_JOB_ARCHER',
    speakerName: '斐揚弓箭手公會長 韓蒼',
    text: '聽見竹林間的風聲了嗎？斐揚弓箭手的箭矢從不虛發。我們的攻擊力完全取決於靈巧 (DEX)，搭配高敏捷 (AGI) 的攻速，能瞬間傾瀉「二連矢 (Double Strafe)」與「箭雨 (Arrow Shower)」！想成為神射手嗎？',
    choices: [
      {
        label: '🏹 我要轉職成為「弓箭手 (Archer)」！（贈送：角弓 [2]）',
        action: { type: 'job_change', targetJob: 'archer', rewardEquipId: 'W_ARBALEST' }
      },
      { label: '我先去斐揚洞窟逛逛' }
    ]
  },

  // === 5. 盜賊轉職考官 ===
  DLG_JOB_THIEF: {
    id: 'DLG_JOB_THIEF',
    speakerName: '盜賊公會特使 魅影',
    text: '嘿，腳步挺輕的嘛。我們夢羅克盜賊不講究笨重的盔甲，靠的是極致的迴避 (FLEE) 與攻速 (ASPD)！被動技能「二刀連擊」能讓普攻高達 50% 機率爆出雙倍黃字連擊，搭配「殘影」與「施毒」，連 MVP 都摸不到你的衣角！',
    choices: [
      {
        label: '🗡️ 我要轉職成為「盜賊 (Thief)」！（贈送：大馬士革短劍 [2]）',
        action: { type: 'job_change', targetJob: 'thief', rewardEquipId: 'W_DAMASCUS' }
      },
      { label: '我再考慮看看' }
    ]
  },

  // === 6. 商人轉職考官 ===
  DLG_JOB_MERCHANT: {
    id: 'DLG_JOB_MERCHANT',
    speakerName: '商人工會長 曼蒙',
    text: '哈哈！在這個世界上，沒有什麼問題是 Zeny 解決不了的！成為商人後，你不僅能「大聲吶喊」增加 STR +4，還能揮舞「手推車攻擊」撞飛群怪，更可用高達 600% 倍率的「金錢攻擊 (Mammonite)」秒殺對手！入會嗎？',
    choices: [
      {
        label: '💰 我要轉職成為「商人 (Merchant)」！（贈送：狂戰巨斧 [4]）',
        action: { type: 'job_change', targetJob: 'merchant', rewardEquipId: 'W_BATTLE_AXE' }
      },
      { label: '我再考慮看看' }
    ]
  },

  // === 迷藏森林古老石碑與 MVP 巴風特祭壇 ===
  DLG_MAZE_MONUMENT: {
    id: 'DLG_MAZE_MONUMENT',
    speakerName: '迷藏森林古老石碑',
    portraitUrl: '/assets/illustrations/portraits/baphomet_mvp.png',
    text: '【迷藏森林秘錄】此地為普隆德拉北方交錯扭曲的迷藏森林第 3 層祭壇。羊角魔王「MVP 巴風特 (Baphomet, Lv.81 大型/惡魔/暗3)」盤踞於此，擊敗牠將有機會獲得傳說中的「巴風特卡片（九宮格範圍濺射普攻）」、「巴風特死神之鐮 [2]」與「巴風特角」！',
    choices: [
      {
        label: '🔥 敲響祭壇魔鐘：立即召喚 MVP 巴風特降臨！',
        action: { type: 'spawn_baphomet_now' }
      },
      { label: '謹慎觀察祭壇四周' }
    ]
  }
};
