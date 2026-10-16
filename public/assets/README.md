# 🎨 美術資產、動畫與插圖目錄規範 (`public/assets/`)

本目錄存放遊戲執行時載入的靜態資源，主要由 **`art-animator`** 與 **`ui-audio-designer`** 產出與維護。
> **原始工作檔與 AI 生成母檔** 請先存放於專案根目錄的 `assets_raw/`，經 `tools/asset_pipeline/` 執行去背、裁切或動畫合成後，再輸出至本目錄。

---

## 1. 插圖資源 (`public/assets/illustrations/`)
存放高解析度靜態插畫、角色立繪與視覺概念圖：
- **`portraits/`**：角色對話立繪與表情差分（命名範例：`char_hero_neutral.png`, `char_hero_angry.png`）
- **`cg/`**：劇情過場事件插圖、結局全螢幕 CG（命名範例：`cg_ch01_awakening.png`）
- **`key_art/`**：遊戲主視覺圖、標題畫面背景、宣傳封面圖
- **`concept_art/`**：角色設定三視圖、場景氛圍概念圖、色彩腳本 (Color Scripts)

---

## 2. 動畫資源 (`public/assets/animations/`)
存放動態序列、Sprite Sheets 與 60fps 動作特效（遵循 `action-sequence-animator` 規範）：
- **`spritesheets/`**：角色與敵人的連續動作圖集（命名範例：`hero_slash_sheet.png` + 對應幀座標 JSON）
- **`sequences/`**：60fps 連續動作演出影片或序列幀（`.mp4` / `.webm` / 連續幀圖集）
- **`vfx/`**：刀光、受擊火花、爆炸、魔法陣、殘影與粒子貼圖
- **`configs/`**：動畫播放設定檔（Frame Rate、Hit-stop 停頓幀、Hitbox 觸發幀、Screen Shake 參數 JSON）

---

## 3. 遊戲內美術資產 (`public/assets/sprites/`)
存放遊戲場景與實體使用的 2D 圖素：
- **`characters/`**：玩家與可控角色基礎貼圖
- **`enemies/`**：一般怪物、菁英怪與 Boss 貼圖
- **`items/`**：武器、裝備、消耗品、掉落物 Icon
- **`tilesets/`**：地圖拼接圖塊 (Tilemaps / Tilesets) 與可破壞場景物件
- **`backgrounds/`**：多重捲軸視差背景 (Parallax Backgrounds) 圖層（`bg_far.png`, `bg_mid.png`, `bg_near.png`）
- **`ui/`**：HUD 邊框、技能圖示、按鈕九宮格、自訂游標與對話框底圖

---

## 4. 音效與字型 (`public/assets/audio/` & `fonts/`)
- **`audio/bgm/`**：背景音樂音軌 (`.ogg` / `.mp3`)
- **`audio/sfx/`**：打擊、環境與介面音效檔 (`.wav` / `.ogg`)
- **`audio/voice/`**：角色語音與戰鬥呼喊 (Barks)
- **`fonts/`**：遊戲專用像素字型或藝術標題字型 (`.woff2` / `.ttf`)
