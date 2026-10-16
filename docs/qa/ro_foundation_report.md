# 《仙境傳說 RO 單機版基礎底座》Phase 4 品質保證與實機體驗驗收報告 (QA & Playtest Report)

- **專案名稱**：仙境傳說 RO 單機版基礎底座 (`ro-singleplayer-foundation` v1.0.0)
- **測試階段**：Phase 4 — 編譯、單元測試、瀏覽器實機互動與架構擴充性驗收
- **驗收工程師**：AGY Game Studio 首席 QA 測試工程師兼實機體驗調校師 (`qa-playtester`)
- **測試環境**：Windows 11 / Vite v5.4.21 (`http://localhost:5173`) / Vitest v2.1.9 / Chrome DevTools MCP
- **驗收結論**：✅ **全數通過 (PASS — Zero Uncaught Errors, 7/7 Formula Tests Passed, Production Build Clean)**

---

## 1. 編譯與生產環境建置檢查 (`tsc --noEmit && vite build`)

執行指令：`npx tsc --noEmit && npm run build`

| 檢查項目 | 執行結果 | 詳細數據 / 產出物 |
| :--- | :---: | :--- |
| TypeScript 嚴格型別檢查 (`tsc --noEmit`) | ✅ **PASS** | 零型別錯誤、零隱式 `any` 警告，跨模組介面（`src/data/`、`src/systems/`、`src/main.ts`）完全對齊 |
| Vite 生產環境打包 (`vite build`) | ✅ **PASS** | 12 個模組完成轉換，建置耗時 `677ms` |
| HTML 入口產物 (`dist/index.html`) | ✅ **PASS** | `8.70 kB` (gzip: `2.78 kB`) |
| 樣式表產物 (`dist/assets/index-XdoMFpkn.css`) | ✅ **PASS** | `7.98 kB` (gzip: `2.39 kB`) |
| 核心腳本產物 (`dist/assets/index-C4-2jbat.js`) | ✅ **PASS** | `88.15 kB` (gzip: `31.96 kB`) |

---

## 2. Vitest 核心公式單元測試結果 (`tests/unit/roFormula.test.ts`)

執行指令：`npx vitest run`（總耗時 `9ms`，7 項核心測試全數通過）

| 測試編號 | 測試案例名稱 | 驗證公式與邊界條件 | 結果 |
| :---: | :--- | :--- | :---: |
| **TC-01** | `computes RO stat point step costs accurately` | 驗證 RO 經典素質配點階梯消耗（1~10 耗 2 點、11~20 耗 3 點、35 耗 5 點，公式 $\lfloor(s-1)/10\rfloor + 2$） | ✅ **PASS** |
| **TC-02** | `computes STR decade quadratic bonus, ASPD, HIT, FLEE, CRI, and Cast Reduction properly` | 驗證總 STR 42 時十位數平方加成 $\lfloor 42/10 \rfloor^2 = 16$、Status ATK = 70、邪骸士兵卡 CRI +9%（總和 19%）、米洛斯卡大型增傷 +15% 與 ASPD 區間 `[150, 190]` | ✅ **PASS** |
| **TC-03** | `formats equipment names with refine level and card prefixes/suffixes` | 驗證 2 張海葵卡自動合成「`+7 雙倍血腥的 海東劍 [2/2]`」（Double Bloody），以及巴風特卡合成「`+10 死神之鐮的 巴風特死神之鐮 [1/2]`」 | ✅ **PASS** |
| **TC-04** | `enables 3x3 splash attack radius when Baphomet Card is inserted` | 驗證鑲嵌 `CARD_BAPHOMET` 後，`splashAttackRadiusPx > 100`，啟用九宮格範圍擴散普攻 | ✅ **PASS** |
| **TC-05** | `applies RO elemental advantages` | 驗證火剋地 (`>1.4x`)、聖剋暗 (`>1.6x`)、無屬性打念屬性減傷 (`<=0.25x`)，以及服事「治癒術 (AL_HEAL)」對不死系腐屍造成神聖傷害 (`>400`) | ✅ **PASS** |
| **TC-06** | `resolves Critical Hits and Multi-hit Fire Bolt` | 驗證 CRI 暴擊造成 `1.4x` 傷害且必中（無視 MVP 巴風特高 FLEE），以及法師 Lv.10 火箭術觸發完整 10 連段 (`hitDamages.length === 10`) | ✅ **PASS** |
| **TC-07** | `resolves Perfect Dodge (Lucky Dodge) when monster attacks player` | 驗證 LUK 64 盜賊擁有 `1 + floor(64/10) = 7%` 完全迴避率，觸發時 `isMiss = true` 且 `isPerfectDodge = true` | ✅ **PASS** |

---

## 3. 瀏覽器實機遊玩與互動驗收 (`chrome-devtools` MCP)

透過 `chrome-devtools` 連線至 `http://localhost:5173` 進行實機 DOM 結構快照 (`take_snapshot`)、Console 錯誤檢查 (`list_console_messages`) 與沙盒互動測試 (`click` + `take_screenshot`)：

### 3.1 介面渲染與 Console 健康度檢查
- **頂部經典 Basic Info 資訊列**：正常顯示角色名稱「初心者阿凱」、職業、Base/Job Lv、HP/SP 雙進度條、Zeny、ATK/MATK、HIT/FLEE、CRI/ASPD 與 6 大功能視窗切換鈕（`Alt+A`、`Alt+S`、`Alt+Q`、`Alt+U`、`🛠️ 底座沙盒`、`🔊 音訊`）。
- **RO 經典藍白半透明浮動視窗**：
  - **STATUS 六大素質面板**：即時顯示 STR / AGI / VIT / INT / DEX / LUK 基礎值、Job/裝備加成綠字、階梯式配點按鈕與 10 項衍生次級屬性（含軟硬防 DEF `41% + 8`、MDEF `7% + 11`、完迴、詠唱縮減）。
  - **EQUIPMENT & CARDS 裝備與插卡面板**：完整呈現五部位裝備槽（武器、鎧甲、盾牌、頭飾、飾品）、霍克連精煉 `+1` 按鈕、卡片拔除/鑲嵌互動按鈕與背包收藏。
  - **底部快捷列與戰鬥訊息窗**：支援鍵盤 `1~6` 技能施放並即時輸出戰鬥與劇本彩色日誌。
- **Console 錯誤檢查 (`list_console_messages`)**：全程 **零 `Uncaught Error`、零 TypeScript/執行期例外**；所有核心模組、立繪 (`kafra_portrait.png`) 與主視覺 (`ro_prontera_keyart.png`) 皆以 HTTP `200` 載入成功。

### 3.2 實機互動驗收項目
1. **🛠️ 底座沙盒展開與神裝/全卡片發放**：
   - 點擊「`🛠️ 底座沙盒`」後順利彈出開發者測試面板。
   - 點擊「`🃏 一鍵獲得全 10 種經典卡片 (含巴風特九宮格卡) & 神裝`」，背包立即獲得全 10 種卡片（波利、綠棉蟲、瘋兔、邪骸士兵、海葵、米洛斯、馬克、幽靈波利、黃金蟲、巴風特）與 `+10 巴風特死神之鐮 [0/2]`、`+10 海東劍 [0/2]`、`+10 巴風特角 [0/1]`、`+10 聖職之衣 [0/1]`。
2. **⚔️ 六大職業切換與技能樹快捷列連動**：
   - 點擊沙盒「`⚔️ 劍士`」按鈕，角色即時轉職為 `Swordsman (劍士)`，底部快捷鍵 `1~4` 自動配置為「`[1] 狂擊 Lv.5`」、「`[2] 怒爆 Lv.5`」、「`[3] 霸體 Lv.5`」、「`[4] 急救 Lv.1`」。
   - 支援隨時切換法師（火箭術/雷擊術/冰箭術）、服事（治癒術/天賜加速/神聖之光）、弓手（二連矢/心神凝聚/衝鋒箭）、盜賊（二刀連擊/施毒/隱匿）、商人（金錢攻擊/手推車攻擊/低買高賣）。
3. **🃏 裝備穿戴與卡片前綴動態合成**：
   - 穿戴背包中的 `+10 巴風特死神之鐮 [0/2]` 後，點擊「巴風特卡片」的「`鑲嵌至當前武器 [0/2]`」按鈕。
   - 武器名稱即時更新為 **「`+10 死神之鐮的 巴風特死神之鐮 [1/2]`」**，並解鎖九宮格範圍擴散濺射普攻！
4. **🐐 召喚 MVP 巴風特與四大地圖/轉職劇本驗證**：
   - 點擊「`🐐 在身邊召喚 MVP 巴風特 (測試大型/暗屬性與掉卡)`」，成功於普隆德拉身邊召喚 `Lv.81 MVP 巴風特`（暗屬性 Lv3 / 大型 / 惡魔系），觸發戰鬥浮動傷害數字、暴擊紅底星芒與九宮格光圈特效。
   - 四大區域地圖（普隆德拉王都 `prt_city`、南門原野 `prt_fild08`、斐揚洞穴 `pay_dun00`、迷藏森林深處 `prt_maze03`）與卡普拉傳送、霍克連精煉、六大轉職考官對話樹皆完整運作。
5. **📸 實機測試截圖**：
   - 已保存於 [`docs/qa/ro_foundation_playtest.png`](file:///D:/agyGame/docs/qa/ro_foundation_playtest.png)。

---

## 4. 底座架構可擴充性評估與體驗調校建議

### 4.1 底座架構優勢 (Extensibility Assessment)
1. **資料與公式完全解耦**：
   - 所有職業 (`src/data/stats/jobs.ts`)、技能 (`src/data/stats/skills.ts`)、裝備與卡片 (`src/data/stats/items.ts`)、魔物 (`src/data/stats/monsters.ts`)、地圖 (`src/data/levels/maps.ts`) 與劇本對話 (`src/data/scripts/dialogues.ts`) 皆採純資料表驅動 (Data-Driven Registry)。
   - 新增二轉職業（如騎士、巫師、刺客、祭司、獵人、鐵匠）或新增 50 張新卡片時，僅需在 `src/data/` 擴充定義，無須修改核心引擎。
2. **純函數戰鬥公式引擎 (`src/systems/combat/roFormula.ts`)**：
   - 支援注入自訂 `rng` 隨機函數，使暴擊、命中、完全迴避與浮動傷害具備 100% 可決定性單元測試能力 (Deterministic Unit Testing)。
3. **零外部音訊檔案依賴 (`src/audio/roSoundEngine.ts`)**：
   - 採用 Web Audio API 即時合成普隆德拉鐘琴 BGM、波利彈跳音效、星芒暴擊音效、霍克連精煉敲鐵聲與 MVP 號角，徹底杜絕音訊資源 404 問題。

### 4.2 後續迭代調校建議 (Playtest Tuning Recommendations)
1. **二轉職業與進階卡片擴充**：可在現有 `DamageModifiers` 結構上進一步擴充「技能增傷卡（如骨弓卡遠距離 +10%）」與「自動唸咒卡（Auto-Spell，如卡사卡普攻觸發火球術）」。
2. **地面掉落物視覺化拾取**：目前擊殺魔物後道具與卡片直接進入背包並於戰鬥日誌高亮提示，未來二期可加入地面掉落卡片閃光特效與點擊拾取動畫，進一步強化 RO 掉寶驚喜感。
3. **圖示靜態資源**：可在 `public/favicon.ico` 補充一個波利小圖示，消除瀏覽器預設請求 `/favicon.ico` 的提示。
