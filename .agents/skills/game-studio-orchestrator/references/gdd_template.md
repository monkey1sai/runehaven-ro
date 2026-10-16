# 遊戲設計文件 (GDD) 與資料結構標準範本

本範本供 `game-designer` 與 `narrative-designer` 在建立新遊戲或新系統時使用，確保設計文件能直接轉化為 `lead-programmer` 的 TypeScript 介面與資料表。

---

## 1. 核心遊戲設計文件範本 (`docs/gdd/01_core_gdd.md`)

```markdown
# [遊戲名稱] — 核心遊戲設計文件 (Core GDD v0.1)

## 1. 遊戲概覽 (High Concept)
- **類型 (Genre)**：例如 2D 俯視角 Roguelite 動作 / 橫向捲軸動作平台 / 戰術卡牌
- **核心體驗 (Core Pillars)**：（列出 3 個核心設計支柱，例如：極致高速的彈反打擊感、高風險高回報的連擊系統、賽博龐克神話美學）
- **目標視角與解析度**：例如 1280x720 (16:9)，支援響應式縮放
- **推薦渲染引擎**：Phaser 3 / PixiJS / Three.js

## 2. 核心玩法迴圈 (Core Gameplay Loop)
- **微觀迴圈 (秒級 - 戰鬥/操作)**：觀察敵人前搖 ➔ 閃避/格擋 ➔ 連擊輸出 ➔ 累積能量釋放終結技
- **中觀迴圈 (分級 - 關卡/房間)**：清理房間波次 ➔ 選擇三選一強化詞條 (Boons) ➔ 挑戰關卡 Boss
- **巨觀迴圈 (局級 - 成長/解鎖)**：結算獎勵 ➔ 解鎖新武器/天賦與推進NPC劇情 ➔ 開啟更高難度下一局

## 3. 3C 操作規範 (Character, Camera, Control)
### 3.1 操作映射 (Controls)
| 動作 | 鍵盤 / 滑鼠 | 手把 (Gamepad) | 備註 |
| :--- | :--- | :--- | :--- |
| 移動 | `WASD` / 方向鍵 | 左搖桿 | 8 方向正規化移動 |
| 普攻 / 主武器 | 滑鼠左鍵 / `J` | `X` / `RB` | 支援三段連擊與預輸入緩衝 (120ms) |
| 衝刺 / 閃避 | `Space` / `Shift` | `A` / `RT` | 附帶無敵幀 (I-frames) |
| 特殊技能 | 滑鼠右鍵 / `K` | `Y` / `LT` | 消耗能量值 |

### 3.2 移動與物理參數
- 基礎移動速度：`280 px/s`
- 衝刺速度 / 時間 / 冷卻：`750 px/s` / `150 ms` / `800 ms`
- 衝刺無敵幀 (I-frames)：`0 ms ~ 130 ms`

## 4. 戰鬥與數值公式 (Combat & Math Formulas)
- **基礎傷害公式**：`FinalDamage = max(1, round((AttackerATK * SkillMultiplier - DefenderDEF * 0.5) * CritMultiplier * Variance(0.95, 1.05)))`
- **打擊回饋參數 (Game Feel Specs)**：
  - 輕攻擊命中：`HitStop = 35ms`, `ScreenShake = 2px (60ms)`, `FlashWhite = 80ms`
  - 重攻擊/暴擊命中：`HitStop = 85ms`, `ScreenShake = 6px (140ms)`, `FlashWhite = 120ms`
```

---

## 2. 數值配置型別範本 (`src/data/types.ts`)

```typescript
export interface CharacterStats {
  id: string;
  name: string;
  maxHp: number;
  moveSpeed: number;
  attackPower: number;
  defense: number;
  critRate: number;      // 0.0 ~ 1.0
  critMultiplier: number; // e.g., 1.5
}

export interface SkillFrameData {
  id: string;
  name: string;
  startupMs: number;     // 前搖時間
  activeMs: number;      // 判定持續時間
  recoveryMs: number;    // 後搖時間
  cooldownMs: number;    // 冷卻時間
  damageMultiplier: number;
  knockbackForce: number;
  hitStopMs: number;     // 命中停頓 (毫秒)
  screenShakeIntensity: number;
}
```

---

## 3. 敘事與對話結構範本 (`src/data/dialogues/schema.ts`)

```typescript
export interface DialogueChoice {
  text: string;
  nextNodeId: string;
  conditionFlag?: string;
  setFlag?: string;
}

export interface DialogueNode {
  id: string;
  speakerId: string;
  speakerName: string;
  portraitEmotion?: 'neutral' | 'happy' | 'angry' | 'determined' | 'surprised';
  text: string;
  voiceBarkSfx?: string;
  nextNodeId?: string;
  choices?: DialogueChoice[];
}
```
