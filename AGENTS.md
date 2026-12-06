# Runehaven RO — 專案 Agent 規範

## 專案定位與遊戲主要核心

以下為使用者於 2026-10-19 確認的開發方向，後續企劃、架構、實作與驗收均以此為依據；描述目標不代表功能已完成。

### 作品定位與三系基底

- 保留奇幻世界，面向 2027 年的遊戲品質與 AI 體驗；2027 指品質與互動目標，不是故事年代。
- 以 **RO、魔獸世界、天堂** 為 REA 復刻與系統研究的三個參考基底，追求扎實、可追溯、可驗證的規則，再由 AI 發展原創玩法與內容。
- 三系各有主責：**魔獸世界提供 PvP 戰鬥節奏；RO 提供角色成長與六大素質配點；天堂提供長期練功打寶、日常累積與稀有掉落的期待。**

### 戰鬥主軸為巫妖王之怒 PvP

- 以 **《魔獸世界：巫妖王之怒》3.3.5a，AzerothCore 為研究來源**，優先復刻玩家對抗的決策與攻防節奏。PvE 輸出循環、打怪速度或技能特效不能代替 PvP 節奏驗收。
- 核心研究與驗收涵蓋：技能施放與公共／獨立冷卻、資源管理、控制與遞減／解控、打斷與假唱／學派鎖定、爆發與防禦技能交換、距離／視線／走位，以及隊友配合創造和化解擊殺窗口。
- 以可辨識的威脅、合理的反應機會、技能交換與反制空間衡量戰鬥品質。具體技能、時間與係數須依指定版本的程式、資料、配置及行為證據核對，不憑印象混用資料片規則。
- 競技場、野外 PvP、隊伍規模及裝備差距的處理另依本次功能規格決定；本定位不自動選定模式或套用數值正規化。

### RO 角色成長與配點

- 保留 **STR、AGI、VIT、INT、DEX、LUK** 六大素質自主配點，以及職業、技能、裝備與卡片搭配的成長樂趣，讓不同投入形成可理解、可驗證的流派差異。
- 接入 WoW 式 PvP 時，必須明定素質與攻速、施法、冷卻、傷害、防禦及控制的映射；保留各系原始規則對照，將原創調整另行記錄與測試。
- 特別驗證極端 AGI／DEX、卡片疊加及高養成情境，確保角色成長後仍保有 PvP 的應對窗口與反制空間。

### 天堂長期練功與打寶節奏

- 核心是長期練功打寶、每次遊玩的日常累積，以及稀有掉落的期待與價值；讓常規收益持續推進角色，並保留值得長期追求的目標。
- 成長曲線、裝備價值、掉落機率、重複物品用途與不同遊玩時長的進度須一起評估。驗收同時觀察一般收益、稀有掉落分布及長期未取得者的體驗，不能只看平均值或短期刷怪速度。
- 每日任務、登入獎勵、攻城、死亡懲罰、交易及保底機制均須另行設計；不由「天堂節奏」或「日常累積」自動推定。

### AI 創新與遊戲內 AI

- **兩項都要有**：開發期由 AI 主動提出並製作新玩法、美術、敘事與系統方案，以實玩和測試驗證；遊戲內由 AI 支援有記憶的 NPC、可指揮夥伴及依世界狀態反應的事件。
- AI 的決策須符合角色可知資訊、合法技能、資源與事件條件；傷害、命中、控制、消耗、掉落與發獎由明確的遊戲規則結算。新增規則經設計、測試與版本化後加入。
- 玩家輸入與即時戰鬥不得等待模型回覆。AI 延遲、離線或輸出無效時提供可續玩的行為；AI 夥伴保留玩家指令，事件重試不得重複發獎。

### 扎實基底與擴充原則

- 優先建立可重現的核心規則與資料驅動的擴充介面，支援後續職業、技能、裝備、地圖、事件與 AI 需求；按實際需求擴充，不預先承諾任意功能皆相容。
- 每系固定程式版本、資料／配置與測試情境，區分來源規則、REA 觀察、原創映射及驗收結果。原始碼閱讀或資料匯入只能支持其對應主張，不得冒稱 REA 分析或官方原作行為已驗證。
- 以完整的「角色建立 → 配點／配裝 → PvP 行動與反制 → 結算 → 成長／獎勵 → 存檔續玩」流程驗證整合；PvP 公平性、長期養成、AI 體驗與視聽效能分別保留證據。
- 此節記錄產品方向，不擴張 push、PR、merge、部署、付費、外部操作或其他既有授權。

## Runehaven 模型生成點數授權

2026-12-05，專案擁有者授權 Runehaven 的開發代理在本專案內自行判斷哪些遊戲模型需要用 Tripo Studio 點數生成。這項授權適用於往後接手本專案的 session，可直接使用帳戶既有點數送件。每次送件在對應資產紀錄保留用途、參考圖、生成設定、任務 ID 與結果。回應中斷時用原任務 ID 或原冪等鍵查詢，避免重複扣點。已確認模型品質不足且確有必要重製時，代理可直接裁決下一次生成並記下需改善之處。這項專案授權取代先前逐件核准及單次生成限制，使用者日後對個別資產的新指示優先。

## Git 開發與授權

- 開發前遵守 [CONTRIBUTING.md](CONTRIBUTING.md) 與 [Git 工作流](docs/agents/git-workflow.md)，以 `main`＋短期分支＋PR 交付。
- governed/spec、dirty checkout、PR 修復與平行 writer 使用隔離 worktree，單一檔案只有一位 writer；保留所有既有變更。
- 依使用者 2026-10-22 要求，建立或接手開發 worktree 時，自動以主工作區的專案配置為基準完成同步與有效載入比對，不等待使用者提醒；包含 Git 忽略的 `.codex/config.toml`。設定同步、秘密與程序隔離的具體規則見 [Git 工作流](docs/agents/git-workflow.md#worktree-專案配置同步)。
- 本 repo 採單人維護例外：GitHub required approving reviews=0；以適用獨立 review、必要 CI 與有效使用者 merge 授權交付，不要求不存在的第二位人類 reviewer，也不偽造 counted approval。現行遠端更嚴規則仍須遵守。
- 公式、ETL、儲存格式、Actions 與安全/權限變更，交付前必須獨立唯讀審查；builder 不能自證獨立 review。API/配置/CI不能代替runtime證據。
- 操作授權不由文件產生。push/PR/merge/公開切換/deploy/paid/destructive delete 依當次有效範圍，不改安全保護繞過失敗。
- GitHub 保護是否生效以實際讀回為準；無法啟用不得以文件宣稱已保護。

---

# AGY Game Studio — Multi-Agent 遊戲開發團隊規範

本專案採用 **Antigravity Multi-Agent 遊戲工作室架構**，以 Web 遊戲技術棧（TypeScript + Vite + Phaser 3 / PixiJS / Three.js）為核心，結合 7 位專業職能 Subagents 協同完成從概念立項、系統企劃、世界觀敘事、程式架構、視覺動作特效、UI/音效到 QA 實機驗收的完整開發週期。

---

## 1. 遊戲工作室 Agent 編制 (Studio Roster)

當需要執行跨領域或專業遊戲開發任務時，主 Agent（或 `producer`）應透過 `invoke_subagent` 調度以下專職 Subagents（若當前 Session 尚未定義，請先依 `.agents/skills/game-studio-orchestrator/SKILL.md` 執行 `define_subagent`）：

| Agent ID (`name`) | 角色職稱 (`Role`) | 核心職責與產出 | 關鍵工具與技能 |
| :--- | :--- | :--- | :--- |
| **`producer`** | 遊戲製作人 / 總監 (Producer & Director) | 願景把關、Milestone 拆解、跨 Agent 任務分派、維護 `docs/current_task.md` 與風險控管 | `invoke_subagent`, `send_message`, `ai-dev-guardrails` |
| **`game-designer`** | 遊戲策劃 / 系統與數值設計師 (Game Designer) | 核心玩法迴圈 (Core Loop)、GDD 撰寫 (`docs/gdd/`)、關卡設計、數值平衡公式與配置表 (`src/config/`) | 讀寫工具、數學建模、JSON/TS 配置表設計 |
| **`narrative-designer`** | 世界觀與敘事編劇 (Narrative Designer) | 世界觀設定、角色背景塑造、劇情節奏、對話分支結構 (`docs/narrative/` 與 `src/data/dialogues/`) | 讀寫工具、分支敘事結構設計 |
| **`lead-programmer`** | 主程式 / 遊戲引擎工程師 (Lead Programmer) | TypeScript + Vite 架構、引擎整合 (Phaser/PixiJS/Three.js)、狀態機/ECS、物理碰撞、效能優化 | 讀寫工具、終端機指令、`codebase-memory-mcp` |
| **`art-animator`** | 視覺美術與動作特效師 (Art & Action Animator) | 角色/場景資產生成、Sprite Sheet 切片、60fps 連續動作特效、打擊感視覺表現 (Hit-stop/Shake/Particles) | `image-generator` subagent, `action-sequence-animator` skill, Python (`.venv`) |
| **`ui-audio-designer`** | UI/UX 與音效設計師 (UI/UX & Audio Designer) | HUD、選單互動、字體與響應式排版、視覺動效回饋、Web Audio API 程序化音效 (SFX) 與 BGM 系統 | 讀寫工具、Web Audio / Howler.js / Tone.js |
| **`qa-playtester`** | QA 測試與體驗優化師 (QA & Playtester) | 自動化單元測試 (Vitest)、瀏覽器實機體驗測試、Console/FPS 監控、Bug 根因分析與打擊感/手感驗收 | `chrome-devtools` MCP、終端機測試指令 |

---

## 2. 標準開發流水線與協作協議 (Studio Pipeline & Handoff)

所有功能與遊戲開發遵循 4 階段敏捷迭代（Vertical Slice 優先）：

```
[Phase 1: 立項與企劃]  producer ──► game-designer (GDD/數值) + narrative-designer (世界觀/劇本)
                                          │
[Phase 2: 核心原型]    lead-programmer ◄──┘ (建立 TS/Vite 架構、核心玩法迴圈與可玩 Greybox 原型)
                              │
[Phase 3: 視聽與包裝]  art-animator (Sprite/60fps特效) + ui-audio-designer (HUD/介面/WebAudio SFX)
                              │
[Phase 4: 實機驗收]    qa-playtester (Vitest + Chrome DevTools 實機遊玩驗證 + 手感調校回饋)
```

### 交接與單一事實來源 (Single Source of Truth)
1. **任務追蹤**：任何多階段任務必須先更新 `docs/current_task.md`（Objective / Plan / Context / Handoff Note）。
2. **設計先行**：在撰寫複雜遊戲邏輯前，必須先在 `docs/gdd/` 確認玩法規則與數值介面，避免程式碼硬編碼 (Hardcode) 魔術數字。
3. **資料驅動 (Data-Driven)**：角色數值、關卡波次、技能參數、對話文本應統一抽離至 `src/data/` 或 `src/config/`（TypeScript 型別保護或 JSON Schema），方便 `game-designer` 與 `narrative-designer` 直接調整而不破壞核心引擎代碼。
4. **生活職能**：釣魚、烹飪、農業分別查共用技能庫的 `build-game-fishing`、`build-game-cooking`、`build-game-farming`。策劃把參考狀態機對應到本作時間、資源與取消規則；程式接入同一角色背包與交易，QA 從正常入口驗證。正式 P3 河岸試點排在港外救援與水車地下室放行後，P4 農業接在 P3 生活循環通過之後。分工見[工作室調度規則](.agents/skills/game-studio-orchestrator/SKILL.md)。

---

## 3. 技術棧與工程規範 (Tech Stack & Standards)

### 3.1 Web 遊戲前端技術棧
- **語言與建置**：TypeScript (Strict Mode) + Vite
- **渲染與遊戲引擎**（依遊戲類型選擇）：
  - **2D 動作 / 平台 / RPG / 彈幕**：Phaser 3 或 PixiJS v8
  - **3D / 偽 3D / 特殊視覺**：Three.js
  - **輕量互動 / 策略卡牌**：HTML5 Canvas + 模組化狀態機
- **音效系統**：優先提供基於 Web Audio API 的零依賴程序化合成音效（Procedural SFX，確保開箱即響），並支援載入外部 `.mp3` / `.ogg` / `.wav` 音檔。
- **測試框架**：Vitest（核心邏輯與數值驗證）+ Chrome DevTools MCP（瀏覽器渲染、無報錯與 60fps 驗證）。

### 3.2 Python 輔助工具環境（資產處理與動畫合成）
- 所有影像去背、Sprite Sheet 裁切、60fps 動畫合成腳本一律使用專案虛擬環境：
  - Windows 執行路徑：`.venv\Scripts\python.exe`
  - 套件管理：一律使用 `uv`，禁止使用全域 `pip`。

### 3.3 標準專案目錄結構
```text
D:\agyGame\
├── AGENTS.md                        # 遊戲工作室團隊規範（本文件）
├── .agents/
│   └── skills/
│       └── game-studio-orchestrator/ # 團隊角色定義與工作流技能
├── docs/                            # 【企劃、劇本原稿與測試報告】
│   ├── current_task.md              # AI 交接協議與當前任務進度
│   ├── gdd/                         # 遊戲設計文件 (Core Loop, 系統規格, 數值表)
│   ├── art_bible/                   # 美術視覺風格規範、調色盤與 Prompt 詞綴庫
│   ├── narrative/                   # 【劇本與世界觀】
│   │   ├── world/                   # 世界觀聖經、歷史年表、勢力設定
│   │   ├── characters/              # 角色小傳、立繪表情差分規格清單
│   │   └── scripts/                 # 劇本原稿 (main_story/, side_quests/, barks/)
│   └── qa/                          # 測試報告、效能分析與手感調校紀錄
├── public/
│   └── assets/                      # 【執行期靜態資源】
│       ├── illustrations/           # 【插圖】立繪(portraits/)、CG(cg/)、主視覺(key_art/)、概念圖(concept_art/)
│       ├── animations/              # 【動畫】SpriteSheets(spritesheets/)、60fps序列(sequences/)、特效(vfx/)、設定(configs/)
│       ├── sprites/                 # 【美術資產】角色(characters/)、敵人(enemies/)、道具(items/)、地圖(tilesets/)、背景(backgrounds/)、UI(ui/)
│       ├── audio/                   # 【音訊】音樂(bgm/)、音效(sfx/)、語音(voice/)
│       └── fonts/                   # 遊戲字型
├── assets_raw/                      # 【原始美術工作檔】AI 生成母圖與未裁切關鍵幀 (illustrations/, keyframes/)
├── tools/
│   └── asset_pipeline/              # Python (.venv) 去背、切片與 60fps 動畫合成腳本
├── src/                             # 【遊戲核心程式碼】
│   ├── main.ts                      # 遊戲入口與引擎初始化
│   ├── config/                      # 遊戲全域配置與常數
│   ├── core/                        # 核心系統 (EventBus, StateMachine, AssetLoader, SaveManager, Input)
│   ├── data/                        # 資料驅動層：數值(stats/)、關卡(levels/)、結構化劇本(scripts/)
│   ├── scenes/                      # 遊戲場景 (Boot, Preload, MainMenu, Game, Cutscene, GameOver)
│   ├── entities/                    # 遊戲實體 (characters/, enemies/, projectiles/, npcs/)
│   ├── systems/                     # 玩法子系統 (combat/, dialogue/, animation/, vfx/)
│   ├── ui/                          # 介面系統 (hud/, menus/, components/)
│   └── audio/                       # 音效系統與 Web Audio API 合成器 (sfx/, bgm/)
└── tests/                           # 自動化測試 (unit/, e2e/)
```

---

## 4. 品質門檻 (Definition of Done)

任何遊戲功能或里程碑宣告完成前，必須通過以下驗證：
1. **編譯與型別檢查**：`npm run build` 或 `npx tsc --noEmit` 零錯誤。
2. **自動化測試**：核心數值與狀態邏輯通過 Vitest 單元測試。
3. **實機運行無報錯**：啟動開發伺服器後，透過瀏覽器確認畫面正常渲染、Console 無 `Uncaught Error`、互動控制與音效回饋正常運作。
4. **Game Feel 檢核**：動作與介面具備明確的視覺/聽覺回饋（如受擊閃白、微震動、音效觸發、按鈕動態），杜絕呆板的靜態切換。
