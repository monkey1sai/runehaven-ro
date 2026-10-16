# 💻 程式碼目錄規範 (`src/`)

本目錄由 **`lead-programmer`**、**`ui-audio-designer`** 與 **`game-designer`** 協同維護。採用 **TypeScript + Vite** 模組化架構。

## 子目錄職責

| 目錄 | 負責 Agent | 存放內容說明 |
| :--- | :--- | :--- |
| `src/config/` | `lead-programmer` / `game-designer` | 遊戲全域設定、解析度、物理常數、鍵位映射預設值 |
| `src/core/` | `lead-programmer` | 核心底層系統：`EventBus.ts`、`StateMachine.ts`、`AssetLoader.ts`、`SaveManager.ts`、`InputManager.ts` |
| `src/data/stats/` | `game-designer` | 角色基礎屬性、技能數值表、傷害與成長公式配置 |
| `src/data/levels/` | `game-designer` | 關卡波次、敵人配置、掉落表、地圖生成參數 |
| `src/data/scripts/` | `narrative-designer` | **結構化劇本資料**（JSON / TypeScript 對話樹、過場腳本、多分支選項與觸發條件） |
| `src/scenes/` | `lead-programmer` | 遊戲場景（`BootScene`, `PreloadScene`, `MainMenuScene`, `GameScene`, `CutsceneScene`, `GameOverScene`） |
| `src/entities/` | `lead-programmer` | 遊戲實體類別：`characters/` (玩家與夥伴)、`enemies/` (敵人與 Boss)、`projectiles/` (彈幕與投射物)、`npcs/` |
| `src/systems/` | `lead-programmer` | 玩法子系統：`combat/` (戰鬥與判定)、`dialogue/` (劇本演出引擎)、`animation/` (動畫狀態控制器)、`vfx/` (粒子與螢幕震動/Hit-stop) |
| `src/ui/` | `ui-audio-designer` | 遊戲介面：`hud/` (血條、能量、連擊、技能欄)、`menus/` (主選單、設定、結算)、`components/` (對話框、浮動傷害數字) |
| `src/audio/` | `ui-audio-designer` | 音效系統：`sfx/` (Web Audio API 程序化合成音效與音效播放器)、`bgm/` (背景音樂與動態混音控制器) |
