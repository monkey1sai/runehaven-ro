import {
  RoBaseStats,
  RoDerivedStats,
  RoEquipSlotType,
  RoEquipmentDef,
  RoEquipmentInstance,
  RoJobId,
  RoMonsterDef,
  RoSkillDef,
  RoStatKey,
  RoWeaponType
} from './data/stats/types';
import { RO_JOBS } from './data/stats/jobs';
import { RO_SKILLS, getSkillsForJob, getSkillCosts } from './data/stats/skills';
import { RO_CARDS, RO_EQUIPMENTS } from './data/stats/items';
import { RO_MONSTERS } from './data/stats/monsters';
import { RO_MAPS, RoMapDef, RoNpcPlacement } from './data/levels/maps';
import { DialogueAction, RO_DIALOGUES, RoDialogueNode } from './data/scripts/dialogues';
import {
  calculateDerivedStats,
  calculateMonsterToPlayerDamage,
  calculatePlayerToMonsterDamage,
  formatEquipmentDisplayName,
  getStatPointCost,
  getStatPointsGainedOnLevelUp
} from './systems/combat/roFormula';
import { soundEngine } from './audio/roSoundEngine';

interface LiveMonster {
  uid: string;
  def: RoMonsterDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  lastAttackAt: number;
  hitFlashUntil: number;
  deadUntil: number; // >0 代表死亡等待重生時間戳
  wanderTargetX: number;
  wanderTargetY: number;
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'normal' | 'skill' | 'crit' | 'miss' | 'heal' | 'shout' | 'mvp';
  createdAt: number;
  durationMs: number;
}

interface VisualEffect {
  kind: 'slash' | 'firebolt' | 'coldbolt' | 'lightning' | 'heal' | 'magnum' | 'scythe_splash' | 'mvp_pillar';
  x: number;
  y: number;
  radius: number;
  createdAt: number;
  durationMs: number;
}

class RoFoundationGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  // 玩家核心狀態
  public charName = '初心者阿凱';
  public jobId: RoJobId = 'novice';
  public baseLv = 1;
  public baseExp = 0;
  public baseExpNext = 60;
  public jobLv = 1;
  public jobExp = 0;
  public jobExpNext = 40;
  public statPoints = 48;
  public skillPoints = 1;
  public zeny = 2500;
  // Explicit sandbox adapter until a cart inventory is implemented (RO weight units).
  public cartWeight = 0;
  public cartMaxWeight = 8000;

  public baseStats: RoBaseStats = {
    str: 9,
    agi: 9,
    vit: 9,
    int: 9,
    dex: 9,
    luk: 9
  };

  public learnedSkills: Record<string, number> = {
    NV_BASIC: 1,
    NV_FIRSTAID: 1
  };

  public hotkeySkillIds: Array<string | null> = ['NV_FIRSTAID', null, null, null, null, null];

  // 玩家位置與戰鬥狀態
  public currentMapId = 'prt_city';
  public playerX = 640;
  public playerY = 380;
  public moveTargetX: number | null = null;
  public moveTargetY: number | null = null;
  public hp = 60;
  public sp = 20;
  public targetMonsterUid: string | null = null;
  public lastNormalAttackAt = 0;

  // 詠唱狀態 (Cast Bar)
  public castingState: {
    skill: RoSkillDef;
    skillLv: number;
    targetUid: string | null;
    startedAt: number;
    durationMs: number;
  } | null = null;

  // Buff 狀態
  public activeBuffs: {
    blessingUntil: number;
    blessingLv: number;
    incAgiUntil: number;
    incAgiLv: number;
    concentrationUntil: number;
    concentrationLv: number;
    endureUntil: number;
    loudUntil: number;
  } = {
    blessingUntil: 0,
    blessingLv: 0,
    incAgiUntil: 0,
    incAgiLv: 0,
    concentrationUntil: 0,
    concentrationLv: 0,
    endureUntil: 0,
    loudUntil: 0
  };

  // 裝備與卡片背包
  public equippedBySlot: Partial<Record<RoEquipSlotType, RoEquipmentInstance>> = {};
  public equipmentInventory: RoEquipmentInstance[] = [];
  public cardInventory: Record<string, number> = {
    CARD_PORING: 1,
    CARD_FABRE: 1,
    CARD_LUNATIC: 1,
    CARD_SOLDIER_SKELETON: 1,
    CARD_HYDRA: 1,
    CARD_MINOROUS: 1
  };
  public selectedSlotForCard: RoEquipSlotType = 'weapon';

  // 衍生屬性快取
  public derived!: RoDerivedStats;

  // 當前地圖魔物、浮動文字與特效
  public monsters: LiveMonster[] = [];
  public floatingTexts: FloatingText[] = [];
  public vfxList: VisualEffect[] = [];
  private keysPressed: Set<string> = new Set();
  private lastFrameTime = performance.now();
  private lastRegenTime = performance.now();
  private screenShakeUntil = 0;
  private screenShakeIntensity = 0;
  private keyArtImage: HTMLImageElement | null = null;

  constructor() {
    const canvasEl = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    if (!canvasEl) throw new Error('Missing #game-canvas');
    this.canvas = canvasEl;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Cannot initialize 2D context');
    this.ctx = context;

    // 預載入主視覺插圖作為標題浮水印裝飾
    const img = new Image();
    img.src = '/assets/illustrations/key_art/ro_prontera_keyart.png';
    img.onload = () => {
      this.keyArtImage = img;
    };

    this.initStarterGear();
    this.recalcStats(true);
    this.loadMap('prt_city', 640, 380);
    this.bindDomEvents();
    this.renderAllPanels();
    this.appendLog(
      '✨ 歡迎來到《仙境傳說 RO》單機核心底座！您目前位於【普隆德拉王都 (prt_city)】。',
      'log-sys'
    );
    this.appendLog(
      '💡 提示：點擊魔物即可自動普攻；點擊 NPC（卡普拉、精煉鐵匠、六大轉職考官）可開啟劇本對話，或點擊右上【🛠️ 底座沙盒】快速測試全職業、全卡片與 MVP 巴風特！',
      'log-skill'
    );

    requestAnimationFrame((t) => this.gameLoop(t));
  }

  private initStarterGear(): void {
    const starterWeapon: RoEquipmentInstance = {
      uid: 'eq-starter-knife',
      itemId: 'W_KNIFE',
      refineLevel: 4,
      insertedCardIds: ['CARD_FABRE']
    };
    const starterArmor: RoEquipmentInstance = {
      uid: 'eq-starter-suit',
      itemId: 'A_ADVENTURER_SUIT',
      refineLevel: 2,
      insertedCardIds: ['CARD_PORING']
    };
    const starterShield: RoEquipmentInstance = {
      uid: 'eq-starter-guard',
      itemId: 'S_GUARD',
      refineLevel: 0,
      insertedCardIds: []
    };
    const starterHead: RoEquipmentInstance = {
      uid: 'eq-starter-apple',
      itemId: 'H_APPLE_ARCHER',
      refineLevel: 0,
      insertedCardIds: []
    };
    const starterAcc: RoEquipmentInstance = {
      uid: 'eq-starter-clip',
      itemId: 'ACC_CLIP',
      refineLevel: 0,
      insertedCardIds: []
    };

    this.equippedBySlot.weapon = starterWeapon;
    this.equippedBySlot.armor = starterArmor;
    this.equippedBySlot.shield = starterShield;
    this.equippedBySlot.headgear = starterHead;
    this.equippedBySlot.accessory = starterAcc;

    this.equipmentInventory = [
      starterWeapon,
      starterArmor,
      starterShield,
      starterHead,
      starterAcc,
      {
        uid: 'eq-falchion',
        itemId: 'W_FALCHION',
        refineLevel: 5,
        insertedCardIds: []
      }
    ];
  }

  public getWeaponType(): RoWeaponType {
    const wInst = this.equippedBySlot.weapon;
    if (!wInst) return 'barehand';
    const def = RO_EQUIPMENTS[wInst.itemId];
    return def?.weaponType ?? 'barehand';
  }

  public recalcStats(fillHpSp = false): void {
    const now = performance.now();
    const equippedItems: Array<{ def: RoEquipmentDef; instance: RoEquipmentInstance }> = [];
    for (const inst of Object.values(this.equippedBySlot)) {
      if (!inst) continue;
      const def = RO_EQUIPMENTS[inst.itemId];
      if (def) equippedItems.push({ def, instance: inst });
    }

    this.derived = calculateDerivedStats({
      baseLv: this.baseLv,
      jobLv: this.jobLv,
      baseStats: this.baseStats,
      jobDef: RO_JOBS[this.jobId],
      equippedItems,
      cardLookup: RO_CARDS,
      activeBuffs: {
        blessingLv: now < this.activeBuffs.blessingUntil ? this.activeBuffs.blessingLv : 0,
        incAgiLv: now < this.activeBuffs.incAgiUntil ? this.activeBuffs.incAgiLv : 0,
        concentrationLv:
          now < this.activeBuffs.concentrationUntil ? this.activeBuffs.concentrationLv : 0,
        loudExclamation: now < this.activeBuffs.loudUntil,
        dodgePassiveLv: this.learnedSkills.TF_MISS ?? 0
      }
    });

    if (fillHpSp) {
      this.hp = this.derived.maxHp;
      this.sp = this.derived.maxSp;
    } else {
      this.hp = Math.min(this.hp, this.derived.maxHp);
      this.sp = Math.min(this.sp, this.derived.maxSp);
    }
    this.updateTopHud();
  }

  public loadMap(mapId: string, spawnX?: number, spawnY?: number): void {
    const mapDef = RO_MAPS[mapId];
    if (!mapDef) return;
    this.currentMapId = mapId;
    this.playerX = spawnX ?? mapDef.spawnX;
    this.playerY = spawnY ?? mapDef.spawnY;
    this.moveTargetX = null;
    this.moveTargetY = null;
    this.targetMonsterUid = null;
    this.castingState = null;

    // 依地圖配置生成魔物
    this.monsters = [];
    let idx = 0;
    for (const rule of mapDef.spawns) {
      const mDef = RO_MONSTERS[rule.monsterId];
      if (!mDef) continue;
      for (let i = 0; i < rule.count; i++) {
        idx++;
        const pos = this.randomMapCoord(mapDef, mDef.isMvp);
        this.monsters.push({
          uid: `mob_${mapId}_${idx}_${mDef.id}`,
          def: mDef,
          x: pos.x,
          y: pos.y,
          vx: 0,
          vy: 0,
          hp: mDef.maxHp,
          maxHp: mDef.maxHp,
          lastAttackAt: 0,
          hitFlashUntil: 0,
          deadUntil: 0,
          wanderTargetX: pos.x,
          wanderTargetY: pos.y
        });
      }
    }

    soundEngine.startBgm(mapDef.bgmTheme);
    const mapInd = document.getElementById('ro-map-indicator');
    if (mapInd) {
      mapInd.textContent = `${mapDef.nameZh} (${mapDef.codeName})`;
    }
    this.appendLog(`🗺️ 進入區域：【${mapDef.nameZh} (${mapDef.codeName})】`, 'log-sys');
    this.renderQuestPanel();
  }

  private randomMapCoord(mapDef: RoMapDef, isMvp?: boolean): { x: number; y: number } {
    if (isMvp && mapDef.id === 'prt_maze03') {
      return { x: 640, y: 230 };
    }
    if (mapDef.id === 'prt_city') {
      // 普隆德拉訓練波利集中於南部草坪
      return {
        x: 360 + Math.random() * 560,
        y: 520 + Math.random() * 90
      };
    }
    return {
      x: 150 + Math.random() * 980,
      y: 150 + Math.random() * 440
    };
  }

  private bindDomEvents(): void {
    // 面板切換按鈕
    document.querySelectorAll<HTMLElement>('[data-toggle-panel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playUiClick();
        const targetId = btn.dataset.togglePanel;
        if (!targetId) return;
        const panel = document.getElementById(targetId);
        if (panel) {
          panel.classList.toggle('hidden');
          this.renderAllPanels();
        }
      });
    });

    document.querySelectorAll<HTMLElement>('[data-close-panel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playUiClick();
        const targetId = btn.dataset.closePanel;
        if (!targetId) return;
        document.getElementById(targetId)?.classList.add('hidden');
      });
    });

    document.getElementById('dlg-close-btn')?.addEventListener('click', () => {
      soundEngine.playUiClick();
      document.getElementById('npc-dialogue-modal')?.classList.add('hidden');
    });

    const audioBtn = document.getElementById('btn-audio-toggle');
    audioBtn?.addEventListener('click', () => {
      const on = soundEngine.toggleAudio();
      audioBtn.textContent = on ? '🔊 音訊: 開' : '🔇 音訊: 關';
    });

    // 畫布滑鼠點擊：點擊 NPC 對話、點擊魔物鎖定普攻、點擊傳送陣或地面移動
    this.canvas.addEventListener('mousedown', (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const clickX = (ev.clientX - rect.left) * scaleX;
      const clickY = (ev.clientY - rect.top) * scaleY;

      const mapDef = RO_MAPS[this.currentMapId];

      // 1. 檢查是否點擊了 NPC
      for (const npc of mapDef.npcs) {
        const dist = Math.hypot(clickX - npc.x, clickY - npc.y);
        if (dist <= 36) {
          soundEngine.playUiClick();
          this.openDialogue(npc.dialogueRootId, npc);
          return;
        }
      }

      // 2. 檢查是否點擊了活著的魔物
      for (const mob of this.monsters) {
        if (mob.deadUntil > 0) continue;
        const dist = Math.hypot(clickX - mob.x, clickY - mob.y);
        if (dist <= mob.def.radiusPx + 14) {
          this.targetMonsterUid = mob.uid;
          this.moveTargetX = null;
          this.moveTargetY = null;
          return;
        }
      }

      // 3. 否則移動到點擊座標
      this.targetMonsterUid = null;
      this.moveTargetX = Math.max(40, Math.min(this.canvas.width - 40, clickX));
      this.moveTargetY = Math.max(40, Math.min(this.canvas.height - 40, clickY));
    });

    // 鍵盤操作：WASD / 方向鍵移動、1~6 施放快捷列技能、Alt+A/S/Q/U 開關視窗、E 與鄰近 NPC 對話
    window.addEventListener('keydown', (ev) => {
      const key = ev.key.toLowerCase();
      this.keysPressed.add(key);

      if (['1', '2', '3', '4', '5', '6'].includes(ev.key)) {
        const slotIdx = Number(ev.key) - 1;
        const skillId = this.hotkeySkillIds[slotIdx];
        if (skillId) {
          this.castSkillById(skillId);
        }
      } else if (key === 'e') {
        const mapDef = RO_MAPS[this.currentMapId];
        const nearNpc = mapDef.npcs.find(
          (n) => Math.hypot(n.x - this.playerX, n.y - this.playerY) < 95
        );
        if (nearNpc) {
          this.openDialogue(nearNpc.dialogueRootId, nearNpc);
        }
      } else if (ev.altKey && key === 'a') {
        ev.preventDefault();
        document.getElementById('panel-stats')?.classList.toggle('hidden');
      } else if (ev.altKey && key === 's') {
        ev.preventDefault();
        document.getElementById('panel-skills')?.classList.toggle('hidden');
      } else if (ev.altKey && key === 'q') {
        ev.preventDefault();
        document.getElementById('panel-equip')?.classList.toggle('hidden');
      } else if (ev.altKey && key === 'u') {
        ev.preventDefault();
        document.getElementById('panel-quest')?.classList.toggle('hidden');
      }
    });

    window.addEventListener('keyup', (ev) => {
      this.keysPressed.delete(ev.key.toLowerCase());
    });
  }

  // === 劇本對話與轉職任務執行器 ===
  public openDialogue(nodeId: string, npc?: RoNpcPlacement): void {
    const node: RoDialogueNode | undefined = RO_DIALOGUES[nodeId];
    if (!node) return;
    const modal = document.getElementById('npc-dialogue-modal');
    const titleEl = document.getElementById('dlg-speaker-title');
    const nameEl = document.getElementById('dlg-speaker-name');
    const textEl = document.getElementById('dlg-text');
    const choicesEl = document.getElementById('dlg-choices');
    const imgEl = document.getElementById('dlg-portrait-img') as HTMLImageElement | null;
    const fallbackEl = document.getElementById('dlg-portrait-fallback');

    if (!modal || !titleEl || !nameEl || !textEl || !choicesEl) return;
    modal.classList.remove('hidden');

    titleEl.textContent = `NPC DIALOGUE — ${node.speakerName}`;
    nameEl.textContent = node.speakerName;
    textEl.textContent = node.text;

    const portraitUrl = node.portraitUrl ?? npc?.portraitUrl;
    if (imgEl && fallbackEl) {
      if (portraitUrl) {
        imgEl.src = portraitUrl;
        imgEl.style.display = 'block';
        fallbackEl.style.display = 'none';
      } else {
        imgEl.style.display = 'none';
        fallbackEl.style.display = 'flex';
        fallbackEl.textContent = node.speakerName.slice(0, 2);
      }
    }

    choicesEl.innerHTML = '';
    for (const ch of node.choices) {
      const btn = document.createElement('button');
      btn.className = 'ro-btn';
      btn.style.textAlign = 'left';
      btn.textContent = ch.label;
      btn.addEventListener('click', () => {
        soundEngine.playUiClick();
        if (ch.action) {
          const keepOpen = this.executeDialogueAction(ch.action);
          if (!keepOpen && !ch.nextId) {
            modal.classList.add('hidden');
            return;
          }
        }
        if (ch.nextId) {
          this.openDialogue(ch.nextId, npc);
        } else {
          modal.classList.add('hidden');
        }
      });
      choicesEl.appendChild(btn);
    }
  }

  private executeDialogueAction(action: DialogueAction): boolean {
    switch (action.type) {
      case 'heal_full': {
        this.recalcStats(true);
        soundEngine.playSkillCast(true);
        this.spawnFloatingText('HP/SP FULL!', this.playerX, this.playerY - 30, 'heal');
        this.appendLog('💖 卡普拉服務：您的 HP 與 SP 已完全恢復！', 'log-sys');
        return true;
      }
      case 'warp_map': {
        this.loadMap(action.mapId, action.x, action.y);
        return false;
      }
      case 'refine_weapon': {
        const wInst = this.equippedBySlot.weapon;
        if (!wInst) {
          this.appendLog('⚠️ 您目前沒有穿戴武器，無法精煉！', 'log-crit');
          return false;
        }
        if (wInst.refineLevel >= 10) {
          this.appendLog('✨ 您的武器已經達到最高精煉等級 +10 了！', 'log-skill');
          return false;
        }
        if (this.zeny < 200) {
          this.appendLog('⚠️ Zeny 不足 200z，無法支付霍爾格倫的精煉費！', 'log-crit');
          return false;
        }
        this.zeny -= 200;
        wInst.refineLevel += 1;
        soundEngine.playFanfare('refine');
        this.recalcStats(false);
        this.renderAllPanels();
        const def = RO_EQUIPMENTS[wInst.itemId];
        const formatted = formatEquipmentDisplayName(def, wInst, RO_CARDS);
        this.spawnFloatingText(`精煉成功 +${wInst.refineLevel}!`, this.playerX, this.playerY - 36, 'shout');
        this.appendLog(`🔨 霍爾格倫精煉成功！獲得【${formatted}】！`, 'log-drop');
        return true;
      }
      case 'grant_job10_ready': {
        this.jobLv = Math.max(10, this.jobLv);
        this.learnedSkills.NV_BASIC = 9;
        this.skillPoints += 5;
        this.statPoints += 25;
        soundEngine.playFanfare('levelup');
        this.recalcStats(true);
        this.renderAllPanels();
        this.spawnFloatingText('Job Lv.10 達成!', this.playerX, this.playerY - 35, 'shout');
        this.appendLog('🎉 教官特訓完成！Job Lv 已達 10 且「基本技能 Lv.9」已點滿，可前往轉職！', 'log-mvp');
        return true;
      }
      case 'job_change': {
        if (this.jobId === 'novice' && this.jobLv < 10) {
          this.appendLog(
            '⚠️ 轉職考官：初心者必須先達到 Job Lv.10 才能正式轉職喔！（可先打波利升級，或點擊右上「🛠️ 底座沙盒」一鍵滿 Job Lv.10）',
            'log-crit'
          );
          // 貼心提示：直接詢問是否自動保送 Job 10 並完成轉職
          this.jobLv = 10;
          this.learnedSkills.NV_BASIC = 9;
          this.appendLog('✨ 【單機底座快速保送】已自動為您補足初心者 Job Lv.10 資格！', 'log-sys');
        }
        this.performJobChange(action.targetJob, action.rewardEquipId);
        return false;
      }
      case 'spawn_baphomet_now': {
        this.spawnMonsterImmediate('MVP_BAPHOMET', this.playerX, Math.max(150, this.playerY - 140));
        this.appendLog('🔥 迷藏森林祭壇劇烈震動！【MVP 巴風特 (Lv.81)】手握死神之鐮降臨了！', 'log-mvp');
        return false;
      }
    }
  }

  public performJobChange(targetJob: RoJobId, rewardEquipId?: string): void {
    this.jobId = targetJob;
    this.jobLv = Math.max(10, this.jobLv);
    this.skillPoints = Math.max(15, this.skillPoints + 15);

    // 自動學習該職業的全部代表性技能 Lv.5 並掛載至快捷鍵列 1~6
    const jobSkills = getSkillsForJob(targetJob).filter((s) => s.jobId === targetJob);
    this.hotkeySkillIds = [null, null, null, null, null, null];
    let hkIdx = 0;
    for (const sk of jobSkills) {
      this.learnedSkills[sk.id] = Math.max(this.learnedSkills[sk.id] ?? 0, Math.min(5, sk.maxLevel));
      if (!sk.isPassive && hkIdx < 6) {
        this.hotkeySkillIds[hkIdx++] = sk.id;
      }
    }
    if (hkIdx < 6) {
      this.hotkeySkillIds[hkIdx] = 'NV_FIRSTAID';
    }

    // 贈送並自動穿戴該職業專屬名器
    if (rewardEquipId && RO_EQUIPMENTS[rewardEquipId]) {
      const newWeapon: RoEquipmentInstance = {
        uid: `eq_job_${targetJob}_${Date.now()}`,
        itemId: rewardEquipId,
        refineLevel: 7,
        insertedCardIds: []
      };
      this.equipmentInventory.push(newWeapon);
      this.equippedBySlot.weapon = newWeapon;
    }

    soundEngine.playFanfare('jobchange');
    this.recalcStats(true);
    this.renderAllPanels();
    const jobDef = RO_JOBS[targetJob];
    this.spawnFloatingText(`轉職成功：${jobDef.nameZh}!!`, this.playerX, this.playerY - 42, 'mvp');
    this.vfxList.push({
      kind: 'mvp_pillar',
      x: this.playerX,
      y: this.playerY,
      radius: 90,
      createdAt: performance.now(),
      durationMs: 1400
    });
    this.appendLog(
      `🎊 恭喜轉職為【${jobDef.nameZh} (${jobDef.nameEn})】！已解鎖職業專屬技能並配置於底部快捷鍵 1~6！`,
      'log-mvp'
    );
  }

  public spawnMonsterImmediate(monsterId: string, x: number, y: number): void {
    const def = RO_MONSTERS[monsterId];
    if (!def) return;
    const mob: LiveMonster = {
      uid: `mob_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      def,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      lastAttackAt: 0,
      hitFlashUntil: 0,
      deadUntil: 0,
      wanderTargetX: x,
      wanderTargetY: y
    };
    this.monsters.push(mob);
    this.screenShakeUntil = performance.now() + 350;
    this.screenShakeIntensity = 7;
  }

  // === 技能施放與詠唱系統 ===
  public castSkillById(skillId: string): void {
    const skillDef = RO_SKILLS[skillId];
    if (!skillDef || skillDef.isPassive) return;
    const skillLv = this.learnedSkills[skillId] ?? 0;
    if (skillLv <= 0) {
      this.appendLog(`⚠️ 尚未學習技能【${skillDef.nameZh}】！`, 'log-crit');
      return;
    }

    const { sp: spCost, zeny: zenyCost } = getSkillCosts(skillDef, skillLv);
    if (this.sp < spCost) {
      this.appendLog(`⚠️ SP 不足（需要 ${spCost} SP），無法施放【${skillDef.nameZh}】！`, 'log-crit');
      return;
    }

    if (this.zeny < zenyCost) {
      this.appendLog(`⚠️ Zeny 不足 ${zenyCost}z，無法施展【${skillDef.nameZh}】！`, 'log-crit');
      return;
    }

    // 尋找目標魔物（若為攻擊技能且未選取目標，自動鎖定最近存活魔物）
    let targetMob: LiveMonster | undefined;
    if (!skillDef.isSelfBuff) {
      targetMob = this.findTargetOrNearestMonster();
      // 服事治癒術：若鎖定的不是不死系魔物，則對自己補血
      if (skillDef.isHeal && (!targetMob || targetMob.def.element !== 'undead')) {
        targetMob = undefined;
      } else if (!skillDef.isHeal && !targetMob) {
        this.appendLog(`⚠️ 附近沒有可攻擊的魔物目標！`, 'log-sys');
        return;
      }
    }

    // 計算受 DEX 縮減後的實際詠唱時間
    const actualCastMs = Math.round(
      skillDef.castTimeMs * Math.max(0, 1 - this.derived.castTimeReductionRatio)
    );

    if (actualCastMs > 60) {
      soundEngine.playCastStart();
      this.castingState = {
        skill: skillDef,
        skillLv,
        targetUid: targetMob?.uid ?? null,
        startedAt: performance.now(),
        durationMs: actualCastMs
      };
    } else {
      this.executeSkillEffect(skillDef, skillLv, targetMob);
    }
  }

  private findTargetOrNearestMonster(): LiveMonster | undefined {
    if (this.targetMonsterUid) {
      const locked = this.monsters.find(
        (m) => m.uid === this.targetMonsterUid && m.deadUntil === 0
      );
      if (locked) return locked;
    }
    let best: LiveMonster | undefined;
    let bestDist = Infinity;
    for (const m of this.monsters) {
      if (m.deadUntil > 0) continue;
      const d = Math.hypot(m.x - this.playerX, m.y - this.playerY);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    if (best) {
      this.targetMonsterUid = best.uid;
    }
    return best;
  }

  private executeSkillEffect(
    skillDef: RoSkillDef,
    skillLv: number,
    targetMob?: LiveMonster
  ): void {
    const now = performance.now();
    const { sp: spCost, zeny: zenyCost } = getSkillCosts(skillDef, skillLv);
    // Recheck after cast time, so another action cannot produce a free cast.
    if (this.sp < spCost || this.zeny < zenyCost) return;
    this.sp -= spCost;
    this.zeny -= zenyCost;

    // 頭頂 RO 標誌性大字喊招！！
    this.spawnFloatingText(`${skillDef.nameZh} !!`, this.playerX, this.playerY - 38, 'shout');

    // 1. 自身 Buff 技能
    if (skillDef.isSelfBuff) {
      const dur = skillDef.buffDurationMs ?? 60000;
      if (skillDef.id === 'AL_BLESSING') {
        this.activeBuffs.blessingLv = skillLv;
        this.activeBuffs.blessingUntil = now + dur;
      } else if (skillDef.id === 'AL_INCAGI') {
        this.activeBuffs.incAgiLv = skillLv;
        this.activeBuffs.incAgiUntil = now + dur;
      } else if (skillDef.id === 'AC_CONCENTRATION') {
        this.activeBuffs.concentrationLv = skillLv;
        this.activeBuffs.concentrationUntil = now + dur;
      } else if (skillDef.id === 'SM_ENDURE') {
        this.activeBuffs.endureUntil = now + dur;
      } else if (skillDef.id === 'MC_LOUD') {
        this.activeBuffs.loudUntil = now + dur;
      }
      soundEngine.playSkillCast(true);
      this.recalcStats(false);
      this.renderAllPanels();
      this.vfxList.push({
        kind: 'heal',
        x: this.playerX,
        y: this.playerY,
        radius: 56,
        createdAt: now,
        durationMs: 550
      });
      this.appendLog(
        `✨ 施放【${skillDef.nameZh} Lv.${skillLv}】！能力值大幅提升！`,
        'log-skill'
      );
      return;
    }

    // 2. 自我治癒 (急救 / 治癒術對自己)
    if (skillDef.isHeal && !targetMob) {
      const healVal =
        skillDef.id === 'NV_FIRSTAID'
          ? Math.max(25, Math.floor(this.derived.maxHp * 0.25))
          : Math.floor(
              (4 + skillLv * 8) * Math.max(1, (this.derived.totalStats.int + 40) / 8) +
                this.derived.matkMax
            );
      this.hp = Math.min(this.derived.maxHp, this.hp + healVal);
      soundEngine.playSkillCast(true);
      this.vfxList.push({
        kind: 'heal',
        x: this.playerX,
        y: this.playerY,
        radius: 52,
        createdAt: now,
        durationMs: 520
      });
      this.spawnFloatingText(`+${healVal}`, this.playerX, this.playerY - 24, 'heal');
      this.updateTopHud();
      this.appendLog(`💚 【${skillDef.nameZh} Lv.${skillLv}】恢復了 ${healVal} 點 HP！`, 'log-Drop');
      return;
    }

    // 3. 範圍技能 (怒爆 / 箭雨 / 手推車攻擊) 或單體攻擊技能
    soundEngine.playSkillCast(false);
    const centerMob = targetMob ?? this.findTargetOrNearestMonster();
    const centerX = skillDef.id === 'SM_MAGNUM' ? this.playerX : (centerMob?.x ?? this.playerX);
    const centerY = skillDef.id === 'SM_MAGNUM' ? this.playerY : (centerMob?.y ?? this.playerY);

    const vfxKind: VisualEffect['kind'] =
      skillDef.element === 'fire'
        ? skillDef.isAoe
          ? 'magnum'
          : 'firebolt'
        : skillDef.element === 'water'
          ? 'coldbolt'
          : skillDef.element === 'wind'
            ? 'lightning'
            : skillDef.element === 'holy'
              ? 'heal'
              : 'slash';

    this.vfxList.push({
      kind: vfxKind,
      x: centerX,
      y: centerY,
      radius: skillDef.isAoe ? (skillDef.aoeRadiusPx ?? 145) : 64,
      createdAt: now,
      durationMs: 480
    });

    const affectedMobs = skillDef.isAoe
      ? this.monsters.filter(
          (m) =>
            m.deadUntil === 0 &&
            Math.hypot(m.x - centerX, m.y - centerY) <= (skillDef.aoeRadiusPx ?? 145)
        )
      : centerMob
        ? [centerMob]
        : [];

    for (const mob of affectedMobs) {
      const dmgRes = calculatePlayerToMonsterDamage({
        attacker: this.derived,
        weaponType: this.getWeaponType(),
        defender: mob.def,
        skill: { def: skillDef, level: skillLv, cartWeight: this.cartWeight, cartMaxWeight: this.cartMaxWeight }
      });

      this.applyDamageToMonster(mob, dmgRes, skillDef.nameZh);
    }

    this.updateTopHud();
  }

  private applyDamageToMonster(
    mob: LiveMonster,
    dmgRes: ReturnType<typeof calculatePlayerToMonsterDamage>,
    sourceLabel?: string
  ): void {
    const now = performance.now();
    if (dmgRes.isMiss) {
      this.spawnFloatingText('MISS', mob.x, mob.y - 24, 'miss');
      return;
    }

    mob.hp = Math.min(mob.maxHp, Math.max(0, mob.hp - dmgRes.totalDamage));
    if (dmgRes.totalDamage < 0) {
      this.spawnFloatingText(`+${-dmgRes.totalDamage}`, mob.x, mob.y - 24, 'heal');
      this.appendLog(`💚 屬性吸收：${mob.def.nameZh} 恢復 ${-dmgRes.totalDamage} HP！`, 'log-skill');
      return;
    }
    mob.hitFlashUntil = now + 110;

    if (dmgRes.isCritical) {
      soundEngine.playCriticalHit();
      this.screenShakeUntil = now + 130;
      this.screenShakeIntensity = 5;
      this.spawnFloatingText(`CRITICAL ${dmgRes.totalDamage}!`, mob.x, mob.y - 32, 'crit');
    } else if (dmgRes.hitDamages.length > 1 || sourceLabel) {
      soundEngine.playHitNormal();
      // 多段連擊黃字序列跳動
      dmgRes.hitDamages.forEach((hitVal, idx) => {
        setTimeout(() => {
          this.spawnFloatingText(
            `${hitVal}`,
            mob.x + (idx % 2 === 0 ? -10 : 10),
            mob.y - 22 - idx * 11,
            'skill'
          );
        }, idx * 55);
      });
    } else {
      soundEngine.playHitNormal();
      this.spawnFloatingText(`${dmgRes.totalDamage}`, mob.x, mob.y - 24, 'normal');
    }

    const elemHint =
      dmgRes.elementMultiplier > 1.05
        ? ` [屬性克制 ×${dmgRes.elementMultiplier}]`
        : dmgRes.elementMultiplier < 0.95
          ? ` [屬性抵抗 ×${dmgRes.elementMultiplier}]`
          : '';

    if (sourceLabel) {
      this.appendLog(
        `⚔️ 【${sourceLabel}】對 ${mob.def.nameZh} 造成 ${dmgRes.totalDamage} 傷害 (${dmgRes.hitDamages.length}段)${elemHint}`,
        'log-skill'
      );
    } else if (dmgRes.isCritical) {
      this.appendLog(
        `💥 CRITICAL! 對 ${mob.def.nameZh} 暴擊造成 ${dmgRes.totalDamage} 傷害！${elemHint}`,
        'log-crit'
      );
    }

    if (mob.hp <= 0) {
      this.handleMonsterKilled(mob);
    }
  }

  private handleMonsterKilled(mob: LiveMonster): void {
    const now = performance.now();
    const mapDef = RO_MAPS[this.currentMapId];
    const rule = mapDef.spawns.find((s) => s.monsterId === mob.def.id);
    mob.deadUntil = now + (rule?.respawnMs ?? 5000);
    if (this.targetMonsterUid === mob.uid) {
      this.targetMonsterUid = null;
    }

    // 獲得 BaseExp、JobExp 與 Zeny
    const zenyGain = mob.def.level * 12 + Math.floor(Math.random() * 25);
    this.zeny += zenyGain;
    this.gainExp(mob.def.baseExp, mob.def.jobExp);

    // MVP 擊破榮耀特效！
    if (mob.def.isMvp) {
      soundEngine.playFanfare('mvp');
      this.screenShakeUntil = now + 450;
      this.screenShakeIntensity = 8;
      this.vfxList.push({
        kind: 'mvp_pillar',
        x: mob.x,
        y: mob.y,
        radius: 120,
        createdAt: now,
        durationMs: 1800
      });
      this.spawnFloatingText('MVP!! 霸主擊破!!', mob.x, mob.y - 48, 'mvp');
      this.appendLog(
        `👑 【MVP 榮耀擊破】您成功討伐了霸主【${mob.def.nameZh} (Lv.${mob.def.level})】！獲得 ${mob.def.baseExp} BaseEXP / ${mob.def.jobExp} JobEXP！`,
        'log-mvp'
      );
    }

    // 掉落卡片與裝備判定
    for (const drop of mob.def.drops) {
      if (Math.random() <= drop.chance) {
        if (drop.kind === 'card') {
          const cardDef = RO_CARDS[drop.id];
          if (cardDef) {
            this.cardInventory[drop.id] = (this.cardInventory[drop.id] ?? 0) + 1;
            this.spawnFloatingText(`🃏 掉落: ${cardDef.nameZh}!`, mob.x, mob.y - 16, 'mvp');
            this.appendLog(
              `🃏 【掉卡閃光】${mob.def.nameZh} 掉落了【${cardDef.nameZh} (${cardDef.prefixOrSuffixZh})】！可於右側裝備面板鑲嵌！`,
              'log-drop'
            );
          }
        } else if (drop.kind === 'equip') {
          const eqDef = RO_EQUIPMENTS[drop.id];
          if (eqDef) {
            this.equipmentInventory.push({
              uid: `eq_drop_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              itemId: drop.id,
              refineLevel: 0,
              insertedCardIds: []
            });
            this.appendLog(
              `🎁 ${mob.def.nameZh} 掉落了裝備【${eqDef.nameZh} [${eqDef.maxSlots}]】！`,
              'log-drop'
            );
          }
        }
      }
    }

    this.renderAllPanels();
  }

  private gainExp(baseGain: number, jobGain: number): void {
    this.baseExp += baseGain;
    let leveledUp = false;
    while (this.baseExp >= this.baseExpNext && this.baseLv < 99) {
      this.baseExp -= this.baseExpNext;
      this.baseLv += 1;
      this.baseExpNext = Math.floor(this.baseExpNext * 1.28 + 35);
      this.statPoints += getStatPointsGainedOnLevelUp(this.baseLv);
      leveledUp = true;
    }

    this.jobExp += jobGain;
    const maxJobLv = this.jobId === 'novice' ? 10 : 50;
    while (this.jobExp >= this.jobExpNext && this.jobLv < maxJobLv) {
      this.jobExp -= this.jobExpNext;
      this.jobLv += 1;
      this.jobExpNext = Math.floor(this.jobExpNext * 1.25 + 25);
      this.skillPoints += 1;
      if (this.jobId === 'novice') {
        this.learnedSkills.NV_BASIC = Math.min(9, (this.learnedSkills.NV_BASIC ?? 1) + 1);
      }
      leveledUp = true;
    }

    if (leveledUp) {
      soundEngine.playFanfare('levelup');
      this.recalcStats(true);
      this.spawnFloatingText(
        `LEVEL UP! (Base ${this.baseLv} / Job ${this.jobLv})`,
        this.playerX,
        this.playerY - 42,
        'shout'
      );
      if (this.jobId === 'novice' && this.jobLv >= 10) {
        this.appendLog(
          '🎓 【轉職資格達成】您的初心者 Job Lv 已達 10！現在可找普隆德拉、斐揚或迷藏森林的六大職業考官進行一轉！',
          'log-mvp'
        );
      }
    } else {
      this.updateTopHud();
    }
  }

  // === 主遊戲迴圈 (60fps Game Loop) ===
  private gameLoop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    this.updateLogic(now, dt);
    this.renderCanvas(now);

    requestAnimationFrame((t) => this.gameLoop(t));
  }

  private updateLogic(now: number, dt: number): void {
    const mapDef = RO_MAPS[this.currentMapId];

    // 1. 自然 HP/SP 恢復 (每 2.5 秒恢復一次，受 VIT 與 INT 影響)
    if (now - this.lastRegenTime >= 2500) {
      this.lastRegenTime = now;
      const hpRegen = Math.max(2, Math.floor(this.derived.totalStats.vit * 0.6 + 3));
      const spRegen = Math.max(2, Math.floor(this.derived.totalStats.int * 0.5 + 2));
      if (this.hp < this.derived.maxHp || this.sp < this.derived.maxSp) {
        this.hp = Math.min(this.derived.maxHp, this.hp + hpRegen);
        this.sp = Math.min(this.derived.maxSp, this.sp + spRegen);
        this.updateTopHud();
      }
    }

    // 2. 處理詠唱進度條完成
    if (this.castingState) {
      if (now - this.castingState.startedAt >= this.castingState.durationMs) {
        const st = this.castingState;
        this.castingState = null;
        const target = st.targetUid
          ? this.monsters.find((m) => m.uid === st.targetUid && m.deadUntil === 0)
          : undefined;
        this.executeSkillEffect(st.skill, st.skillLv, target);
      }
    }

    // 3. 玩家移動 (WASD 優先，其次滑鼠點擊移動或追擊鎖定魔物)
    const speedBonus = now < this.activeBuffs.incAgiUntil ? 1.25 : 1.0;
    const moveSpeed = 195 * speedBonus;
    let dx = 0;
    let dy = 0;
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) dy -= 1;
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) dy += 1;
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) dx -= 1;
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.playerX += (dx / len) * moveSpeed * dt;
      this.playerY += (dy / len) * moveSpeed * dt;
      this.moveTargetX = null;
      this.moveTargetY = null;
    } else if (this.targetMonsterUid) {
      const targetMob = this.monsters.find(
        (m) => m.uid === this.targetMonsterUid && m.deadUntil === 0
      );
      if (targetMob) {
        const atkRange = this.jobId === 'archer' || this.getWeaponType() === 'bow' ? 210 : 58;
        const dist = Math.hypot(targetMob.x - this.playerX, targetMob.y - this.playerY);
        if (dist > atkRange) {
          this.playerX += ((targetMob.x - this.playerX) / dist) * moveSpeed * dt;
          this.playerY += ((targetMob.y - this.playerY) / dist) * moveSpeed * dt;
        } else if (now - this.lastNormalAttackAt >= this.derived.attackIntervalMs) {
          this.lastNormalAttackAt = now;
          this.performNormalAttack(targetMob);
        }
      } else {
        this.targetMonsterUid = null;
      }
    } else if (this.moveTargetX !== null && this.moveTargetY !== null) {
      const dist = Math.hypot(this.moveTargetX - this.playerX, this.moveTargetY - this.playerY);
      if (dist > 6) {
        this.playerX += ((this.moveTargetX - this.playerX) / dist) * moveSpeed * dt;
        this.playerY += ((this.moveTargetY - this.playerY) / dist) * moveSpeed * dt;
      } else {
        this.moveTargetX = null;
        this.moveTargetY = null;
      }
    }

    this.playerX = Math.max(36, Math.min(this.canvas.width - 36, this.playerX));
    this.playerY = Math.max(36, Math.min(this.canvas.height - 36, this.playerY));

    // 4. 檢查是否踏入傳送陣 (Warp Portal)
    for (const portal of mapDef.portals) {
      if (Math.hypot(this.playerX - portal.x, this.playerY - portal.y) < 30) {
        soundEngine.playSkillCast(true);
        this.loadMap(portal.targetMapId, portal.targetX, portal.targetY);
        return;
      }
    }

    // 5. 魔物 AI 行為、移動與重生
    for (const mob of this.monsters) {
      if (mob.deadUntil > 0) {
        if (now >= mob.deadUntil) {
          const pos = this.randomMapCoord(mapDef, mob.def.isMvp);
          mob.x = pos.x;
          mob.y = pos.y;
          mob.hp = mob.maxHp;
          mob.deadUntil = 0;
        }
        continue;
      }

      const distToPlayer = Math.hypot(this.playerX - mob.x, this.playerY - mob.y);
      const isProvokedOrDamaged = mob.hp < mob.maxHp;
      const shouldChase =
        (mob.def.aggressive && distToPlayer < 260) ||
        (isProvokedOrDamaged && distToPlayer < 380);

      if (shouldChase) {
        if (distToPlayer > mob.def.attackRangePx) {
          mob.x += ((this.playerX - mob.x) / distToPlayer) * mob.def.moveSpeed * dt;
          mob.y += ((this.playerY - mob.y) / distToPlayer) * mob.def.moveSpeed * dt;
        } else if (now - mob.lastAttackAt >= mob.def.attackIntervalMs) {
          mob.lastAttackAt = now;
          this.performMonsterAttack(mob);
        }
      } else {
        // 悠閒漫步 (如南門波利彈跳漫遊)
        const dWander = Math.hypot(mob.wanderTargetX - mob.x, mob.wanderTargetY - mob.y);
        if (dWander < 10 || Math.random() < 0.01) {
          const nextPos = this.randomMapCoord(mapDef, mob.def.isMvp);
          mob.wanderTargetX = nextPos.x;
          mob.wanderTargetY = nextPos.y;
        } else {
          mob.x += ((mob.wanderTargetX - mob.x) / dWander) * (mob.def.moveSpeed * 0.45) * dt;
          mob.y += ((mob.wanderTargetY - mob.y) / dWander) * (mob.def.moveSpeed * 0.45) * dt;
        }
      }
    }

    // 6. 更新浮動傷害跳字與特效生命週期
    for (const ft of this.floatingTexts) {
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      if (ft.kind === 'normal' || ft.kind === 'crit') {
        ft.vy += 180 * dt; // 拋物線重力
      }
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => now - ft.createdAt < ft.durationMs);
    this.vfxList = this.vfxList.filter((v) => now - v.createdAt < v.durationMs);
  }

  private performNormalAttack(targetMob: LiveMonster): void {
    const now = performance.now();
    // 檢查盜賊被動「二刀連擊 (TF_DOUBLE)」
    const doubleAttackLv = this.learnedSkills.TF_DOUBLE ?? 0;
    const isDoubleAttack =
      doubleAttackLv > 0 && Math.random() * 100 < doubleAttackLv * 5;

    this.vfxList.push({
      kind: this.derived.splashAttackRadiusPx > 0 ? 'scythe_splash' : 'slash',
      x: targetMob.x,
      y: targetMob.y,
      radius: this.derived.splashAttackRadiusPx > 0 ? this.derived.splashAttackRadiusPx : 42,
      createdAt: now,
      durationMs: 260
    });

    if (isDoubleAttack) {
      // 二刀連擊觸發 2 段 100% 黃字傷害
      const res = calculatePlayerToMonsterDamage({
        attacker: this.derived,
        weaponType: this.getWeaponType(),
        defender: targetMob.def,
        skill: {
          def: {
            ...RO_SKILLS.TF_DOUBLE,
            atkMultiplierBase: 1.0,
            atkMultiplierPerLv: 0,
            hitCountBase: 2
          },
          level: 1
        }
      });
      this.applyDamageToMonster(targetMob, res, '二刀連擊');
    } else {
      const res = calculatePlayerToMonsterDamage({
        attacker: this.derived,
        weaponType: this.getWeaponType(),
        defender: targetMob.def
      });
      this.applyDamageToMonster(targetMob, res);
    }

    // 檢查巴風特卡片「九宮格範圍濺射普攻 (Splash Attack)」！
    if (this.derived.splashAttackRadiusPx > 0) {
      const splashRadius = this.derived.splashAttackRadiusPx;
      for (const other of this.monsters) {
        if (other.uid === targetMob.uid || other.deadUntil > 0) continue;
        if (Math.hypot(other.x - targetMob.x, other.y - targetMob.y) <= splashRadius) {
          const splashRes = calculatePlayerToMonsterDamage({
            attacker: this.derived,
            weaponType: this.getWeaponType(),
            defender: other.def
          });
          this.applyDamageToMonster(other, splashRes, '巴風特卡九宮格濺射');
        }
      }
    }
  }

  private performMonsterAttack(mob: LiveMonster): void {
    const res = calculateMonsterToPlayerDamage({
      monster: mob.def,
      player: this.derived,
      endureActive: performance.now() < this.activeBuffs.endureUntil
    });

    if (res.isPerfectDodge) {
      this.spawnFloatingText('LUCKY! 完全迴避', this.playerX, this.playerY - 28, 'shout');
      return;
    }
    if (res.isMiss) {
      this.spawnFloatingText('FLEE MISS', this.playerX, this.playerY - 24, 'miss');
      return;
    }

    this.hp = Math.max(0, this.hp - res.totalDamage);
    this.spawnFloatingText(`-${res.totalDamage}`, this.playerX, this.playerY - 22, 'crit');

    if (this.hp <= 0) {
      // 單機友善機制：卡普拉緊急救援回滿血並留原地或回王都
      this.hp = this.derived.maxHp;
      this.sp = this.derived.maxSp;
      this.spawnFloatingText('卡普拉守護復活!', this.playerX, this.playerY - 40, 'heal');
      this.appendLog(
        `👼 您受到 ${mob.def.nameZh} 重創，卡普拉守護契約自動觸發，已為您原地完全恢復 HP/SP！`,
        'log-sys'
      );
    }
    this.updateTopHud();
  }

  private spawnFloatingText(
    text: string,
    x: number,
    y: number,
    kind: FloatingText['kind']
  ): void {
    const isArc = kind === 'normal' || kind === 'crit';
    this.floatingTexts.push({
      text,
      x,
      y,
      vx: isArc ? (Math.random() - 0.5) * 70 : 0,
      vy: kind === 'crit' ? -135 : kind === 'mvp' ? -45 : -75,
      kind,
      createdAt: performance.now(),
      durationMs: kind === 'mvp' ? 1800 : kind === 'crit' ? 1050 : 850
    });
  }

  // === Canvas 視覺渲染器 ===
  private renderCanvas(now: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const mapDef = RO_MAPS[this.currentMapId];

    ctx.save();
    if (now < this.screenShakeUntil) {
      const sx = (Math.random() - 0.5) * this.screenShakeIntensity * 2;
      const sy = (Math.random() - 0.5) * this.screenShakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    // 1. 繪製區域地面與等距格線
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, mapDef.bgGradientTop);
    grad.addColorStop(1, mapDef.bgGradientBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = mapDef.gridColor;
    ctx.lineWidth = 1;
    const gridSize = 48;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 2. 繪製地標場景裝飾（普隆德拉噴水池、斐揚鳥居與燈籠、迷藏森林巴風特魔法陣）
    this.renderMapDecorations(ctx, mapDef, now);

    // 3. 繪製藍色旋轉傳送陣 (Warp Portals)
    for (const portal of mapDef.portals) {
      ctx.save();
      ctx.translate(portal.x, portal.y);
      const pulse = 1 + Math.sin(now * 0.006) * 0.12;
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(59, 130, 246, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(portal.labelZh, 0, -34);
      ctx.fillText(portal.labelZh, 0, -34);
      ctx.restore();
    }

    // 4. 繪製 NPC
    for (const npc of mapDef.npcs) {
      ctx.save();
      ctx.translate(npc.x, npc.y);

      // 腳底光環
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 16, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // NPC 身體
      ctx.fillStyle = npc.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 對話提示氣泡
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.font = 'bold 11px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(`[${npc.roleBadge}]`, 0, -38);
      ctx.fillText(`[${npc.roleBadge}]`, 0, -38);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12.5px "Microsoft JhengHei", sans-serif';
      ctx.strokeText(npc.nameZh, 0, -24);
      ctx.fillText(npc.nameZh, 0, -24);
      ctx.restore();
    }

    // 5. 繪製魔物與 MVP Boss
    for (const mob of this.monsters) {
      if (mob.deadUntil > 0) continue;
      ctx.save();
      const bounce = Math.abs(Math.sin(now * 0.007 + mob.x)) * 6;
      ctx.translate(mob.x, mob.y - bounce);

      // 鎖定目標紅圈
      if (this.targetMonsterUid === mob.uid) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, bounce + 12, mob.def.radiusPx + 8, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // MVP 紫金霸氣光環
      if (mob.def.isMvp || mob.def.isMiniBoss) {
        ctx.strokeStyle = mob.def.isMvp ? '#d946ef' : '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, mob.def.radiusPx + 7 + Math.sin(now * 0.01) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 魔物本體
      ctx.fillStyle = now < mob.hitFlashUntil ? '#ffffff' : mob.def.colorPrimary;
      ctx.strokeStyle = mob.def.colorSecondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, mob.def.radiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 巴風特/波利特色視覺細節
      if (mob.def.id === 'MVP_BAPHOMET' || mob.def.id === 'BAPHOMET_JR') {
        // 惡魔羊角與死神鐮刀
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-12, -mob.def.radiusPx + 4);
        ctx.lineTo(-26, -mob.def.radiusPx - 16);
        ctx.moveTo(12, -mob.def.radiusPx + 4);
        ctx.lineTo(26, -mob.def.radiusPx - 16);
        ctx.stroke();
      } else if (mob.def.id === 'ANGELING') {
        // 天使光圈
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, -mob.def.radiusPx - 8, 14, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 魔物血條與名稱
      const barW = Math.max(46, mob.def.radiusPx * 2.2);
      const hpRatio = Math.max(0, mob.hp / mob.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(-barW / 2, mob.def.radiusPx + 6, barW, 6);
      ctx.fillStyle = mob.def.isMvp ? '#e879f9' : '#22c55e';
      ctx.fillRect(-barW / 2, mob.def.radiusPx + 6, barW * hpRatio, 6);

      ctx.font = 'bold 11.5px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      const prefix = mob.def.isMvp ? '👑 [MVP] ' : mob.def.isMiniBoss ? '⭐ [Mini] ' : '';
      const label = `${prefix}${mob.def.nameZh} Lv.${mob.def.level}`;
      ctx.strokeText(label, 0, -mob.def.radiusPx - 8);
      ctx.fillStyle = mob.def.isMvp ? '#f5d0fe' : '#ffffff';
      ctx.fillText(label, 0, -mob.def.radiusPx - 8);
      ctx.restore();
    }

    // 6. 繪製玩家角色與詠唱進度條 (Cast Bar)
    this.renderPlayer(ctx, now);

    // 7. 繪製技能與攻擊視覺特效 (VFX)
    this.renderVfx(ctx, now);

    // 8. 繪製 RO 傷害跳字、紅底星芒暴擊框與喊招文字
    this.renderFloatingTexts(ctx, now);

    ctx.restore();
  }

  private renderMapDecorations(
    ctx: CanvasRenderingContext2D,
    mapDef: RoMapDef,
    now: number
  ): void {
    ctx.save();
    if (mapDef.decorType === 'castle_plaza') {
      // 普隆德拉中央噴水池
      ctx.fillStyle = 'rgba(59, 130, 246, 0.28)';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(640, 360, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(640, 360, 30 + Math.sin(now * 0.005) * 12, 0, Math.PI * 2);
      ctx.stroke();
    } else if (mapDef.decorType === 'labyrinth_altar') {
      // 迷藏森林 3F 巴風特紫黑六芒祭壇
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(640, 250, 125, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(640, 250, 85, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, now: number): void {
    const jobDef = RO_JOBS[this.jobId];
    ctx.save();
    ctx.translate(this.playerX, this.playerY);

    // 腳底光圈
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 18, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 巴風特卡九宮格靈氣環繞提示
    if (this.derived.splashAttackRadiusPx > 0) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + Math.sin(now * 0.01) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 角色主體
    ctx.fillStyle = jobDef.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 職業徽章字
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(jobDef.badgeChar, 0, 0);

    // 角色頭頂 HP/SP 雙綠藍條 (經典 RO 角色腳下/頭上綠條)
    const barW = 54;
    const hpPct = Math.max(0, this.hp / this.derived.maxHp);
    const spPct = Math.max(0, this.sp / this.derived.maxSp);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-barW / 2, 24, barW, 9);
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(-barW / 2 + 1, 25, (barW - 2) * hpPct, 4);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(-barW / 2 + 1, 29, (barW - 2) * spPct, 3);

    // 詠唱進度綠條 (Cast Bar)
    if (this.castingState) {
      const progress = Math.min(
        1,
        (now - this.castingState.startedAt) / this.castingState.durationMs
      );
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-32, -38, 64, 7);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-31, -37, 62 * progress, 5);
    }

    ctx.restore();
  }

  private renderVfx(ctx: CanvasRenderingContext2D, now: number): void {
    for (const v of this.vfxList) {
      const ratio = Math.min(1, (now - v.createdAt) / v.durationMs);
      const alpha = 1 - ratio;
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.globalAlpha = alpha;

      if (v.kind === 'scythe_splash') {
        ctx.strokeStyle = '#c084fc';
        ctx.fillStyle = 'rgba(147, 51, 234, 0.28)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * (0.5 + ratio * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (v.kind === 'magnum' || v.kind === 'firebolt') {
        ctx.strokeStyle = '#f97316';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * (0.4 + ratio * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (v.kind === 'coldbolt') {
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * (0.4 + ratio * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (v.kind === 'lightning') {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-18, -90);
        ctx.lineTo(10, -40);
        ctx.lineTo(-10, -20);
        ctx.lineTo(0, 0);
        ctx.stroke();
      } else if (v.kind === 'heal') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * ratio, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === 'mvp_pillar') {
        ctx.fillStyle = 'rgba(217, 70, 239, 0.35)';
        ctx.fillRect(-45, -320, 90, 340);
      } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-25, -25);
        ctx.lineTo(25, 25);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D, now: number): void {
    for (const ft of this.floatingTexts) {
      const age = (now - ft.createdAt) / ft.durationMs;
      const alpha = Math.max(0, 1 - Math.pow(age, 2));
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';

      if (ft.kind === 'crit') {
        // RO 標誌性紅底金邊星芒暴擊徽章！
        ctx.fillStyle = '#e6192e';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const spikes = 10;
        const outerR = 32;
        const innerR = 20;
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const angle = (i * Math.PI) / spikes;
          const px = Math.cos(angle) * (r * 1.6);
          const py = Math.sin(angle) * (r * 0.75);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.font = '900 17px "Segoe UI", sans-serif';
        ctx.fillStyle = '#fffbeb';
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, 0, 5);
        ctx.fillText(ft.text, 0, 5);
      } else if (ft.kind === 'mvp') {
        ctx.font = '900 22px "Microsoft JhengHei", sans-serif';
        ctx.strokeStyle = '#2e0846';
        ctx.lineWidth = 5;
        ctx.fillStyle = '#f0abfc';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillText(ft.text, 0, 0);
      } else if (ft.kind === 'skill' || ft.kind === 'shout') {
        ctx.font = 'bold 16px "Microsoft JhengHei", sans-serif';
        ctx.strokeStyle = '#422006';
        ctx.lineWidth = 4;
        ctx.fillStyle = '#ffe135';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillText(ft.text, 0, 0);
      } else if (ft.kind === 'heal') {
        ctx.font = 'bold 16px "Segoe UI", sans-serif';
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 3.5;
        ctx.fillStyle = '#4ade80';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillText(ft.text, 0, 0);
      } else if (ft.kind === 'miss') {
        ctx.font = 'bold 13px "Segoe UI", sans-serif';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillText(ft.text, 0, 0);
      } else {
        ctx.font = 'bold 15px "Segoe UI", sans-serif';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.5;
        ctx.fillStyle = '#ffffff';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillText(ft.text, 0, 0);
      }

      ctx.restore();
    }
  }

  // === DOM 面板渲染與互動 ===
  public updateTopHud(): void {
    const jobDef = RO_JOBS[this.jobId];
    const setTxt = (id: string, val: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const badgeEl = document.getElementById('hud-job-badge');
    if (badgeEl) {
      badgeEl.textContent = jobDef.badgeChar;
      badgeEl.style.background = jobDef.color;
    }
    setTxt('hud-job-name', `${jobDef.nameEn} (${jobDef.nameZh})`);
    setTxt('hud-base-lv', `${this.baseLv}`);
    setTxt('hud-job-lv', `${this.jobLv}`);

    const baseExpBar = document.getElementById('hud-base-exp-bar');
    if (baseExpBar) {
      baseExpBar.style.width = `${Math.min(100, (this.baseExp / this.baseExpNext) * 100)}%`;
    }
    const jobExpBar = document.getElementById('hud-job-exp-bar');
    if (jobExpBar) {
      jobExpBar.style.width = `${Math.min(100, (this.jobExp / this.jobExpNext) * 100)}%`;
    }

    const hpBar = document.getElementById('hud-hp-bar');
    if (hpBar) {
      hpBar.style.width = `${Math.min(100, (this.hp / this.derived.maxHp) * 100)}%`;
    }
    setTxt('hud-hp-text', `${this.hp} / ${this.derived.maxHp}`);

    const spBar = document.getElementById('hud-sp-bar');
    if (spBar) {
      spBar.style.width = `${Math.min(100, (this.sp / this.derived.maxSp) * 100)}%`;
    }
    setTxt('hud-sp-text', `${this.sp} / ${this.derived.maxSp}`);

    setTxt('hud-zeny', this.zeny.toLocaleString());
    setTxt(
      'hud-atk',
      `${this.derived.statusAtk} + ${this.derived.weaponAtk + this.derived.refineAtk + this.derived.cardAtkFlat}`
    );
    setTxt('hud-matk', `${this.derived.matkMin} ~ ${this.derived.matkMax}`);
    setTxt('hud-hit-flee', `${this.derived.hit} / ${this.derived.flee}`);
    setTxt('hud-cri-aspd', `${this.derived.cri}% / ${this.derived.aspd}`);
  }

  public renderAllPanels(): void {
    this.updateTopHud();
    this.renderStatsPanel();
    this.renderSkillsPanel();
    this.renderEquipmentPanel();
    this.renderQuestPanel();
    this.renderSandboxPanel();
    this.renderHotkeyBar();
  }

  private renderStatsPanel(): void {
    const ptsEl = document.getElementById('stat-points-left');
    if (ptsEl) ptsEl.textContent = `${this.statPoints}`;

    const rowsEl = document.getElementById('stat-rows-container');
    if (rowsEl) {
      rowsEl.innerHTML = '';
      const labels: Array<{ key: RoStatKey; label: string; hint: string }> = [
        { key: 'str', label: 'STR 力量', hint: '近戰ATK/十位平方加成' },
        { key: 'agi', label: 'AGI 敏捷', hint: 'FLEE迴避 / ASPD攻速' },
        { key: 'vit', label: 'VIT 體質', hint: 'MaxHP / 軟防減傷' },
        { key: 'int', label: 'INT 智力', hint: 'MATK魔攻 / MaxSP' },
        { key: 'dex', label: 'DEX 靈巧', hint: 'HIT命中 / 弓ATK / 無詠唱' },
        { key: 'luk', label: 'LUK 幸運', hint: 'CRI暴擊 / 完全迴避' }
      ];

      for (const item of labels) {
        const baseVal = this.baseStats[item.key];
        const bonusVal = this.derived.bonusStats[item.key];
        const cost = getStatPointCost(baseVal);
        const row = document.createElement('div');
        row.className = 'ro-stat-row';
        row.innerHTML = `
          <div>
            <div class="ro-stat-key">${item.label}</div>
            <div class="ro-hint-text">${item.hint}</div>
          </div>
          <div class="ro-stat-val">${baseVal} <span style="color:#2563eb;">+${bonusVal}</span></div>
        `;
        const btn = document.createElement('button');
        btn.className = 'ro-btn';
        btn.textContent = `+1 (耗 ${cost})`;
        btn.disabled = this.statPoints < cost || baseVal >= 99;
        btn.addEventListener('click', () => {
          if (this.statPoints >= cost && this.baseStats[item.key] < 99) {
            soundEngine.playUiClick();
            this.statPoints -= cost;
            this.baseStats[item.key] += 1;
            this.recalcStats(false);
            this.renderStatsPanel();
          }
        });
        row.appendChild(btn);
        rowsEl.appendChild(row);
      }
    }

    const derivedEl = document.getElementById('derived-stats-container');
    if (derivedEl) {
      const d = this.derived;
      derivedEl.innerHTML = `
        <div class="ro-derived-item"><span>ATK 物理</span><b>${d.statusAtk} + ${d.weaponAtk + d.refineAtk + d.cardAtkFlat}</b></div>
        <div class="ro-derived-item"><span>MATK 魔攻</span><b>${d.matkMin} ~ ${d.matkMax}</b></div>
        <div class="ro-derived-item"><span>DEF 物防</span><b>${d.hardDef}% + ${d.softDef}</b></div>
        <div class="ro-derived-item"><span>MDEF 魔防</span><b>${d.hardMdef}% + ${d.softMdef}</b></div>
        <div class="ro-derived-item"><span>HIT 命中</span><b>${d.hit}</b></div>
        <div class="ro-derived-item"><span>FLEE 迴避</span><b>${d.flee} (完迴 ${d.perfectDodge})</b></div>
        <div class="ro-derived-item"><span>CRI 暴擊</span><b>${d.cri.toFixed(1)}% (扣目標LUK抗暴)</b></div>
        <div class="ro-derived-item"><span>ASPD 攻速</span><b>${d.aspd.toFixed(2)} (${d.attackIntervalMs}ms)</b></div>
        <div class="ro-derived-item"><span>詠唱縮減</span><b>-${Math.round(d.castTimeReductionRatio * 100)}%</b></div>
        <div class="ro-derived-item"><span>攻/防屬性</span><b>${d.weaponElement} / ${d.armorElement}</b></div>
      `;
    }
  }

  private renderSkillsPanel(): void {
    const spLeftEl = document.getElementById('skill-points-left');
    if (spLeftEl) spLeftEl.textContent = `${this.skillPoints}`;

    const listEl = document.getElementById('skill-list-container');
    if (!listEl) return;
    listEl.innerHTML = '';

    const skills = getSkillsForJob(this.jobId);
    for (const sk of skills) {
      const curLv = this.learnedSkills[sk.id] ?? 0;
      const card = document.createElement('div');
      card.className = 'ro-item-card';

      const top = document.createElement('div');
      top.className = 'ro-item-card-top';
      top.innerHTML = `
        <span>${sk.nameZh} <small style="color:#475569;">(${sk.nameEn})</small></span>
        <span style="color:#1d4ed8;">Lv. ${curLv} / ${sk.maxLevel}</span>
      `;
      card.appendChild(top);

      const desc = document.createElement('div');
      desc.className = 'ro-item-desc';
      desc.textContent = sk.description;
      card.appendChild(desc);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';
      actions.style.marginTop = '3px';

      const btnUp = document.createElement('button');
      btnUp.className = 'ro-btn';
      btnUp.textContent = '升級技能 (+1)';
      btnUp.disabled = this.skillPoints <= 0 || curLv >= sk.maxLevel;
      btnUp.addEventListener('click', () => {
        if (this.skillPoints > 0 && curLv < sk.maxLevel) {
          soundEngine.playUiClick();
          this.skillPoints -= 1;
          this.learnedSkills[sk.id] = curLv + 1;
          this.recalcStats(false);
          this.renderSkillsPanel();
          this.renderHotkeyBar();
        }
      });
      actions.appendChild(btnUp);

      if (!sk.isPassive && curLv > 0) {
        const btnCast = document.createElement('button');
        btnCast.className = 'ro-btn primary';
        btnCast.textContent = '立即施放';
        btnCast.addEventListener('click', () => {
          this.castSkillById(sk.id);
        });
        actions.appendChild(btnCast);

        const btnHotkey = document.createElement('button');
        btnHotkey.className = 'ro-btn';
        btnHotkey.textContent = '放入快捷列';
        btnHotkey.addEventListener('click', () => {
          soundEngine.playUiClick();
          const emptyIdx = this.hotkeySkillIds.findIndex((id) => id === null || id === sk.id);
          const idx = emptyIdx >= 0 ? emptyIdx : 0;
          this.hotkeySkillIds[idx] = sk.id;
          this.renderHotkeyBar();
        });
        actions.appendChild(btnHotkey);
      }

      card.appendChild(actions);
      listEl.appendChild(card);
    }
  }

  private renderEquipmentPanel(): void {
    const slotsEl = document.getElementById('equipped-slots-container');
    if (slotsEl) {
      slotsEl.innerHTML = '';
      const slotOrder: Array<{ slot: RoEquipSlotType; label: string }> = [
        { slot: 'weapon', label: '🗡️ 武器' },
        { slot: 'armor', label: '🛡️ 鎧甲' },
        { slot: 'shield', label: '🔰 盾牌' },
        { slot: 'headgear', label: '👑 頭飾' },
        { slot: 'accessory', label: '💍 飾品' }
      ];

      for (const s of slotOrder) {
        const inst = this.equippedBySlot[s.slot];
        const card = document.createElement('div');
        card.className = 'ro-item-card';
        if (!inst) {
          card.innerHTML = `<div class="ro-item-card-top"><span>${s.label}</span><span>(未裝備)</span></div>`;
          slotsEl.appendChild(card);
          continue;
        }
        const def = RO_EQUIPMENTS[inst.itemId];
        const fullName = formatEquipmentDisplayName(def, inst, RO_CARDS);

        const top = document.createElement('div');
        top.className = 'ro-item-card-top';
        top.innerHTML = `<span>${s.label}: <b style="color:#1e40af;">${fullName}</b></span>`;
        card.appendChild(top);

        // 顯示卡片插槽內容
        const slotRow = document.createElement('div');
        slotRow.className = 'ro-item-desc';
        if (inst.insertedCardIds.length > 0) {
          slotRow.innerHTML = inst.insertedCardIds
            .map((cid) => `<span class="ro-slot-pip">🃏 ${RO_CARDS[cid]?.nameZh ?? cid}</span>`)
            .join('');
        } else {
          slotRow.textContent = `插槽空位：0 / ${def.maxSlots}`;
        }
        card.appendChild(slotRow);

        const btnRow = document.createElement('div');
        btnRow.style.display = 'flex';
        btnRow.style.gap = '5px';

        const btnRefine = document.createElement('button');
        btnRefine.className = 'ro-btn';
        btnRefine.textContent = `🔨 精煉 +1 (目前 +${inst.refineLevel})`;
        btnRefine.disabled = inst.refineLevel >= 10;
        btnRefine.addEventListener('click', () => {
          if (inst.refineLevel < 10) {
            inst.refineLevel += 1;
            soundEngine.playFanfare('refine');
            this.recalcStats(false);
            this.renderEquipmentPanel();
            this.renderStatsPanel();
          }
        });
        btnRow.appendChild(btnRefine);

        if (inst.insertedCardIds.length > 0) {
          const btnUncard = document.createElement('button');
          btnUncard.className = 'ro-btn';
          btnUncard.textContent = '拔除卡片';
          btnUncard.addEventListener('click', () => {
            soundEngine.playUiClick();
            for (const cid of inst.insertedCardIds) {
              this.cardInventory[cid] = (this.cardInventory[cid] ?? 0) + 1;
            }
            inst.insertedCardIds = [];
            this.recalcStats(false);
            this.renderEquipmentPanel();
            this.renderStatsPanel();
          });
          btnRow.appendChild(btnUncard);
        }

        card.appendChild(btnRow);
        slotsEl.appendChild(card);
      }
    }

    // 背包備用武器防具
    const invEl = document.getElementById('inventory-equips-container');
    if (invEl) {
      invEl.innerHTML = '';
      for (const inst of this.equipmentInventory) {
        const def = RO_EQUIPMENTS[inst.itemId];
        if (!def) continue;
        const isEquipped = this.equippedBySlot[def.slot]?.uid === inst.uid;
        if (isEquipped) continue;

        const row = document.createElement('div');
        row.className = 'ro-item-card';
        const name = formatEquipmentDisplayName(def, inst, RO_CARDS);
        row.innerHTML = `
          <div class="ro-item-card-top">
            <span>${name}</span>
          </div>
          <div class="ro-item-desc">${def.description}</div>
        `;
        const btnEquip = document.createElement('button');
        btnEquip.className = 'ro-btn primary';
        btnEquip.textContent = '穿戴裝備';
        btnEquip.addEventListener('click', () => {
          soundEngine.playUiClick();
          this.equippedBySlot[def.slot] = inst;
          this.recalcStats(false);
          this.renderEquipmentPanel();
          this.renderStatsPanel();
        });
        row.appendChild(btnEquip);
        invEl.appendChild(row);
      }
    }

    // 卡片鑲嵌列表
    const cardsEl = document.getElementById('inventory-cards-container');
    if (cardsEl) {
      cardsEl.innerHTML = '';
      for (const [cardId, count] of Object.entries(this.cardInventory)) {
        if (count <= 0) continue;
        const cardDef = RO_CARDS[cardId];
        if (!cardDef) continue;

        const row = document.createElement('div');
        row.className = 'ro-item-card';
        row.innerHTML = `
          <div class="ro-item-card-top">
            <span>🃏 ${cardDef.nameZh} <small>(${cardDef.prefixOrSuffixZh})</small></span>
            <span class="ro-slot-pip">持有 ×${count}</span>
          </div>
          <div class="ro-item-desc">${cardDef.description}</div>
        `;

        const targetEquip = this.equippedBySlot[cardDef.targetSlot];
        const targetDef = targetEquip ? RO_EQUIPMENTS[targetEquip.itemId] : undefined;
        const canInsert =
          targetEquip &&
          targetDef &&
          targetEquip.insertedCardIds.length < targetDef.maxSlots;

        const btnInsert = document.createElement('button');
        btnInsert.className = 'ro-btn gold';
        btnInsert.textContent = canInsert
          ? `鑲嵌至當前${cardDef.targetSlot === 'weapon' ? '武器' : cardDef.targetSlot === 'armor' ? '鎧甲' : '盾牌'} [${targetEquip.insertedCardIds.length}/${targetDef.maxSlots}]`
          : `目標部位插槽已滿或未穿戴`;
        btnInsert.disabled = !canInsert;
        btnInsert.addEventListener('click', () => {
          if (!canInsert || !targetEquip) return;
          soundEngine.playFanfare('refine');
          this.cardInventory[cardId] -= 1;
          targetEquip.insertedCardIds.push(cardId);
          this.recalcStats(false);
          this.renderEquipmentPanel();
          this.renderStatsPanel();
          const newName = formatEquipmentDisplayName(
            RO_EQUIPMENTS[targetEquip.itemId],
            targetEquip,
            RO_CARDS
          );
          this.appendLog(
            `🃏 成功將【${cardDef.nameZh}】鑲嵌至裝備，合成為【${newName}】！`,
            'log-drop'
          );
        });
        row.appendChild(btnInsert);
        cardsEl.appendChild(row);
      }
    }
  }

  private renderQuestPanel(): void {
    const body = document.getElementById('quest-panel-body');
    if (!body) return;
    body.innerHTML = `
      <div class="ro-sub-header">🗺️ 四大經典地圖快速傳送 (Warp Network)</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button class="ro-btn" data-quick-warp="prt_city">🏰 普隆德拉王都 (prt_city)</button>
        <button class="ro-btn" data-quick-warp="prt_fild08">🌱 南門波利原野 (prt_fild08)</button>
        <button class="ro-btn" data-quick-warp="payon">🏹 斐揚與古洞窟 (payon)</button>
        <button class="ro-btn" data-quick-warp="prt_maze03">🔮 迷藏森林3F巴風特 (prt_maze03)</button>
      </div>
      <hr class="ro-divider" />
      <div class="ro-sub-header">🎓 六大一轉職業快速轉職試煉 (Job Change Hall)</div>
      <div class="ro-item-desc" style="margin-bottom:6px;">
        您可以前往各地圖找對應考官對話轉職，或直接在此點擊啟動考官對話：
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button class="ro-btn" data-open-dlg="DLG_JOB_SWORDSMAN">⚔️ 劍士轉職考官</button>
        <button class="ro-btn" data-open-dlg="DLG_JOB_MAGICIAN">🔮 魔法師轉職考官</button>
        <button class="ro-btn" data-open-dlg="DLG_JOB_ACOLYTE">✨ 服事轉職神父</button>
        <button class="ro-btn" data-open-dlg="DLG_JOB_ARCHER">🏹 弓箭手轉職公會長</button>
        <button class="ro-btn" data-open-dlg="DLG_JOB_THIEF">🗡️ 盜賊轉職特使</button>
        <button class="ro-btn" data-open-dlg="DLG_JOB_MERCHANT">💰 商人轉職會長</button>
      </div>
    `;

    body.querySelectorAll<HTMLElement>('[data-quick-warp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playUiClick();
        const mapId = btn.dataset.quickWarp;
        if (mapId) this.loadMap(mapId);
      });
    });

    body.querySelectorAll<HTMLElement>('[data-open-dlg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playUiClick();
        const dlgId = btn.dataset.openDlg;
        if (dlgId) this.openDialogue(dlgId);
      });
    });
  }

  private renderSandboxPanel(): void {
    const body = document.getElementById('sandbox-panel-body');
    if (!body) return;
    body.innerHTML = `
      <div class="ro-item-desc" style="margin-bottom:8px;">
        此沙盒專為測試 RO 核心底座（素質公式、六大職業、卡片插槽、MVP 巴風特）設計：
      </div>
      <div class="ro-item-desc">Pre-RE 原始魔物強度；單機掉落、轉職贈裝與技能解鎖採沙盒設定。</div>
      <label class="ro-item-desc" for="sb-cart-weight">測試手推車重量（容量 ${this.cartMaxWeight}）：</label>
      <input id="sb-cart-weight" type="range" min="0" max="${this.cartMaxWeight}" step="80" value="${this.cartWeight}" style="width:100%" />
      <output id="sb-cart-weight-value">${this.cartWeight} / ${this.cartMaxWeight}（手推車攻擊 ${150 + Math.floor(100 * this.cartWeight / this.cartMaxWeight)}%）</output>
      <div style="display:flex;flex-direction:column;gap:6px;">
        <button class="ro-btn gold" id="sb-btn-all-cards">🃏 一鍵獲得全 10 種經典卡片 (含巴風特九宮格卡) & 神裝</button>
        <button class="ro-btn primary" id="sb-btn-lvup">⚡ 一鍵提升 Base Lv +10 / Job Lv +10 & 贈送 10,000 Zeny</button>
        <button class="ro-btn" id="sb-btn-spawn-poring">🍓 在身邊召喚 5 隻波利 (測試連段與暴擊公式)</button>
        <button class="ro-btn" id="sb-btn-spawn-bapho">🐐 在身邊召喚 MVP 巴風特 (測試大型/暗屬性與掉卡)</button>
      </div>
      <hr class="ro-divider" />
      <div class="ro-sub-header">🔄 一鍵切換測試六大一轉職業</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;">
        <button class="ro-btn" data-sb-job="swordsman" data-sb-eq="W_HAEDONGGUM">⚔️ 劍士</button>
        <button class="ro-btn" data-sb-job="magician" data-sb-eq="W_ARC_WAND">🔮 法師</button>
        <button class="ro-btn" data-sb-job="acolyte" data-sb-eq="W_FLAIL">✨ 服事</button>
        <button class="ro-btn" data-sb-job="archer" data-sb-eq="W_ARBALEST">🏹 弓手</button>
        <button class="ro-btn" data-sb-job="thief" data-sb-eq="W_DAMASCUS">🗡️ 盜賊</button>
        <button class="ro-btn" data-sb-job="merchant" data-sb-eq="W_BATTLE_AXE">💰 商人</button>
      </div>
    `;

    document.getElementById('sb-cart-weight')?.addEventListener('input', (event) => {
      this.cartWeight = Number((event.target as HTMLInputElement).value);
      const label = document.getElementById('sb-cart-weight-value');
      if (label) label.textContent = `${this.cartWeight} / ${this.cartMaxWeight}（手推車攻擊 ${150 + Math.floor(100 * this.cartWeight / this.cartMaxWeight)}%）`;
    });

    document.getElementById('sb-btn-all-cards')?.addEventListener('click', () => {
      soundEngine.playFanfare('mvp');
      for (const cid of Object.keys(RO_CARDS)) {
        this.cardInventory[cid] = (this.cardInventory[cid] ?? 0) + 2;
      }
      for (const eqId of ['W_BAPHOMET_SCYTHE', 'W_HAEDONGGUM', 'H_MAJESTIC_GOAT', 'A_SAINT_ROBE']) {
        if (!this.equipmentInventory.some((e) => e.itemId === eqId)) {
          this.equipmentInventory.push({
            uid: `eq_sb_${eqId}_${Date.now()}`,
            itemId: eqId,
            refineLevel: 10,
            insertedCardIds: []
          });
        }
      }
      this.renderEquipmentPanel();
      this.appendLog(
        '🛠️ 【底座沙盒】已發放全 10 種經典卡片（各 +2 張）與 +10 巴風特死神之鐮、巴風特角！',
        'log-mvp'
      );
    });

    document.getElementById('sb-btn-lvup')?.addEventListener('click', () => {
      this.zeny += 10000;
      this.baseLv = Math.min(99, this.baseLv + 10);
      this.jobLv = Math.min(50, this.jobLv + 10);
      this.statPoints += 80;
      this.skillPoints += 10;
      soundEngine.playFanfare('levelup');
      this.recalcStats(true);
      this.renderAllPanels();
      this.appendLog(
        `🛠️ 【底座沙盒】等級已提升至 Base Lv.${this.baseLv} / Job Lv.${this.jobLv}，並獲得 +80 素質點與 +10,000 Zeny！`,
        'log-sys'
      );
    });

    document.getElementById('sb-btn-spawn-poring')?.addEventListener('click', () => {
      soundEngine.playUiClick();
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5;
        this.spawnMonsterImmediate(
          'PORING',
          this.playerX + Math.cos(angle) * 75,
          this.playerY + Math.sin(angle) * 75
        );
      }
      this.appendLog('🍓 已在身邊召喚 5 隻波利！', 'log-sys');
    });

    document.getElementById('sb-btn-spawn-bapho')?.addEventListener('click', () => {
      soundEngine.playFanfare('mvp');
      this.spawnMonsterImmediate('MVP_BAPHOMET', this.playerX + 110, this.playerY);
      this.appendLog('🐐 已在身邊召喚【MVP 巴風特 (Lv.81)】！', 'log-mvp');
    });

    body.querySelectorAll<HTMLElement>('[data-sb-job]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const j = btn.dataset.sbJob as RoJobId | undefined;
        const eq = btn.dataset.sbEq;
        if (j) {
          this.performJobChange(j, eq);
        }
      });
    });
  }

  private renderHotkeyBar(): void {
    const bar = document.getElementById('ro-hotkeys');
    if (!bar) return;
    bar.innerHTML = '';

    for (let i = 0; i < 6; i++) {
      const skId = this.hotkeySkillIds[i];
      const sk = skId ? RO_SKILLS[skId] : undefined;
      const lv = skId ? (this.learnedSkills[skId] ?? 0) : 0;

      const slot = document.createElement('div');
      slot.className = 'ro-hotkey-slot';
      if (sk && lv > 0) {
        const { sp: spCost, zeny: zenyCost } = getSkillCosts(sk, lv);
        slot.innerHTML = `
          <span class="ro-hotkey-key">[${i + 1}]</span>
          <div class="ro-hotkey-name">${sk.nameZh}</div>
          <div class="ro-hotkey-sp">Lv.${lv} (${spCost}sp${zenyCost ? ` / ${zenyCost}z` : ''})</div>
        `;
        slot.addEventListener('click', () => {
          this.castSkillById(sk.id);
        });
      } else {
        slot.innerHTML = `
          <span class="ro-hotkey-key">[${i + 1}]</span>
          <div class="ro-hotkey-name" style="color:#94a3b8;">空槽</div>
          <div class="ro-hotkey-sp">-</div>
        `;
      }
      bar.appendChild(slot);
    }
  }

  public appendLog(msg: string, cls = ''): void {
    const logEl = document.getElementById('ro-combat-log');
    if (!logEl) return;
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = msg;
    logEl.appendChild(line);
    while (logEl.children.length > 60) {
      logEl.removeChild(logEl.firstChild!);
    }
    logEl.scrollTop = logEl.scrollHeight;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new RoFoundationGame();
  (window as unknown as { roGame: RoFoundationGame }).roGame = game;
});
