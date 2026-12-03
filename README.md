# Runehaven RO — 盧恩棲地

## 符文港 WebGL 2 試玩入口

執行下方啟動指令後，首頁會開啟符文港的城門練習庭。點木人選取、點地面行走，或以 WASD 移動。右上角可切換繁體中文與英文。這版先接入 Blender 原始模型與操作；首段地圖、五職建角和成長流程的製作順序見[城門到渡口計畫](docs/superpowers/plans/2026-12-03-harbor-blender-assets.md)。

## 既有 Unreal 五職業試玩

在 Unreal 開啟 `unreal/Runehaven/Runehaven.uproject` 並執行預設 ForestEdge 地圖，即可從五個角色槽建角或續玩。進營地後按 F3 挑戰第一區荊背獸，首勝取得探索經驗與指環，按 E 穿戴。關閉重開後再選相同職業即可繼續。

[已採用的首版範圍](docs/gdd/34_first_release.md) · [第一區操作與成長規則](docs/gdd/35_first_region_journey.md)

以 TypeScript、Vite 與 HTML5 Canvas 製作的瀏覽器單機 RO 遊戲底座，使用可追溯的 rAthena Pre-Renewal 資料與部分戰鬥規則，保留單機沙盒操作。

Repository: [monkey1sai/runehaven-ro](https://github.com/monkey1sai/runehaven-ro)（初始交付採 private）。這是非官方原型；不是 Gravity 官方伺服器或 REA 逆向產物，也不宣稱完整 rAthena 引擎相容。

## 啟動

需要 Node.js 22、npm、Git 與 Git LFS。

```powershell
git clone https://github.com/monkey1sai/runehaven-ro.git
cd runehaven-ro
git lfs install --local
git lfs pull
npm ci
npm run dev
```

開啟 http://localhost:5173 進入練習庭。首頁下方的「舊版研究場」會開啟 `/foundation.html`，可使用既有六大一轉、素質面板、技能、裝備插卡與底座沙盒。

## 驗證與來源

### WotLK PvP 研究場與技能資料

`npm run dev` 後開啟 `/pvp.html`，可操作合成技能的讀條、取消、打斷、控制遞減、解控與攻防交換。`/pvp-data.html` 使用固定 AC 相容 SQL 匯出的 10 筆技能資料，啟用 Hammer of Justice 四階、Kick 與 Pummel；Polymorph 四階仍停用，法師讀條仍是合成探針。來源與情境限制見 [PvP 基底](docs/gdd/03_wotlk_pvp_foundation.md)、[資料映射設計](docs/gdd/04_wotlk_dbc_spell_mapping_design.md) 與 [驗證報告](docs/qa/wotlk-dbc-mapping-report.md)。

```powershell
npm run check:pvp-data
npm run check:pvp-data -- --verify-sources --cache C:/path/to/azerothcore-effective
npm run generate:pvp-data
& 'C:\Program Files\Python312\python.exe' -B -m unittest discover -s tools/azerothcore -p test_import_sql.py
```

一般 `check:pvp-data` 唯讀比對提交的資料、正規化程式、來源鎖與 digest；`--verify-sources` 另核對離線快取，生成前也必須核對全部 607 個必要來源檔。`npm run build` 先檢查生成物漂移，並建置三個入口。來源工具與離線匯入方式見 [工具說明](tools/azerothcore/README.md)。這些結果不代表原始 client DBC、原生伺服器或官方遊戲行為已驗證。

RO 六素質接入 PvP 的 [P2 GDD v1.1](docs/gdd/05_ro_stats_pvp_mapping_design.md) 是尚待產品核定的歷史設計成果；本 PR 保存其來源與獨立審查證據，沒有因此開始該設計的產品實作。後續 A0／S0 實驗與目前 main 的改動保留。這次整合的實際檢查與歷史證據界線見 [交付紀錄](docs/qa/pvp-delivery-20261022/README.md)。

### 既有 RO 底座

```powershell
npm test -- --maxWorkers=2
npm run test:tools
npm run build
npm run fetch:rathena
npm run check:rathena -- --source .cache/rathena-ref
```

- [開發指南](CONTRIBUTING.md)／[Git 規範](docs/agents/git-workflow.md)／[Agent 規範](AGENTS.md)
- [rAthena 匯入與限制](tools/rathena/README.md)／[來源與授權說明](THIRD_PARTY_NOTICES.md)
- [Pre-RE 校準驗收](docs/qa/pre_re_calibration_report.md)／[本次任務交接](docs/current_task.md)

`src/data/generated/` 隨 Git 保存，由 ETL 產生；本機 cache、依賴與 dist 可重建。美術依 `.gitattributes` 使用 LFS，單機掉落、贈裝、轉職與車重 adapter 有別於原始伺服器規則。

CI 與主分支保護是不同層：只有 GitHub 設定讀回成功才稱保護已生效；方案/API 不支援時，仍遵循 PR 流程並明示 enforcement 缺口。

---

## AGY Game Studio — 工作室架構

本專案為基於 **Google Antigravity Multi-Agent** 架構的遊戲開發創作團隊工作區，預設採用 **Web 遊戲技術棧（TypeScript + Vite + Phaser 3 / PixiJS / Three.js）**，實現快速原型迭代、60fps 動作特效合成與自動化實機 QA 驗收。

---

## 👥 團隊成員編制 (7 Core Subagents)

| 代號 (`Subagent ID`) | 角色職稱 | 專長與負責範疇 |
| :--- | :--- | :--- |
| **`producer`** | 遊戲製作人 / 總監 | 願景控管、Vertical Slice 里程碑拆解、跨 Agent 調度與 `docs/current_task.md` 維護 |
| **`game-designer`** | 遊戲策劃 / 系統與數值設計師 | 核心玩法迴圈 (Core Loop)、GDD (`docs/gdd/`)、關卡設計、3C 手感與數值平衡 (`src/data/`) |
| **`narrative-designer`** | 世界觀與敘事編劇 | 世界觀聖經 (`docs/narrative/`)、角色塑造、對話分支結構與環境敘事 (`src/data/dialogues/`) |
| **`lead-programmer`** | 主程式 / 遊戲引擎工程師 | TypeScript + Vite 架構、Phaser/PixiJS/Three.js 整合、FSM/ECS、物理碰撞與效能調校 |
| **`art-animator`** | 視覺美術與動作特效師 | 角色/場景資產生成 (`image-generator`)、Sprite Sheet 切片與 `action-sequence-animator` 60fps 動作特效 |
| **`ui-audio-designer`** | UI/UX 與音效設計師 | 遊戲 HUD、選單轉場動效 (`src/ui/`)、Web Audio API 程序化音效合成器 (SFX) 與 BGM (`src/audio/`) |
| **`qa-playtester`** | QA 測試與體驗優化師 | Vitest 自動化測試、`chrome-devtools` 實機瀏覽器驗證、Console/FPS 監控與手感調校 (`docs/qa/`) |

---

## 📂 關鍵規範與技能索引

- **專案全局規範**：[AGENTS.md](./AGENTS.md)
- **團隊調度技能**：[.agents/skills/game-studio-orchestrator/SKILL.md](./.agents/skills/game-studio-orchestrator/SKILL.md)
- **7 大角色 System Prompts**：[.agents/skills/game-studio-orchestrator/references/agent_personas.md](./.agents/skills/game-studio-orchestrator/references/agent_personas.md)
- **GDD 與資料結構範本**：[.agents/skills/game-studio-orchestrator/references/gdd_template.md](./.agents/skills/game-studio-orchestrator/references/gdd_template.md)
- **當前任務與交接紀錄**：[docs/current_task.md](./docs/current_task.md)

---

## 🚀 如何啟動新遊戲開發

直接告訴 Agent 您想製作的遊戲主題或玩法構想，例如：
> 「請啟動遊戲團隊，我們要做一款賽博龐克風格的 2D 俯視角 Roguelite 彈反動作遊戲，先由策劃與編劇產出 GDD 與世界觀，再由主程式搭建可玩的 Vertical Slice！」
