# 📖 劇本與世界觀目錄規範 (`docs/narrative/`)

本目錄由 **`narrative-designer`** (世界觀與敘事編劇) 負責維護，存放所有人類可讀的世界觀設定、角色傳記與劇本原稿。
> 當劇本定稿並準備接入遊戲時，需同步轉換為結構化資料（JSON / TS）存放於 `src/data/scripts/`。

---

## 子目錄結構

### 1. 世界觀設定 (`docs/narrative/world/`)
- 世界觀聖經 (Lore Bible)、紀元歷史年表、地理區域設定、陣營勢力關係、專有名詞辭典。

### 2. 角色設定集 (`docs/narrative/characters/`)
- 主角、重要夥伴、反派 Boss 與 NPC 的人物設定檔。
- 每份角色設定應包含：**背景動機、性格特徵、說話語氣範例、戰鬥定位、外觀視覺特徵與立繪表情差分清單**（供 `art-animator` 繪製插圖立繪對照）。

### 3. 劇本原稿 (`docs/narrative/scripts/`)
- **`main_story/`**：主線章節劇本（依章節命名，如 `ch01_prologue.md`, `ch02_BossFight.md`），包含過場 CG 指示 (`[CG: cg_ch01_awakening]`)、立繪表情切換 (`[Portrait: hero_determined]`) 與音效/震動演出標記。
- **`side_quests/`**：支線任務劇情、夥伴好感度事件、多分支選擇與後果記錄。
- **`barks/`**：戰鬥即時台詞（施放技能、受擊、低血量、擊敗 Boss）、環境探索獨白與城鎮 NPC 隨機對話。
