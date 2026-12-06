---
name: game-studio-orchestrator
description: >-
  Orchestrates the 7-role Game Development Studio subagent team (Producer, Game Designer,
  Narrative Designer, Lead Programmer, Art & Action Animator, UI/UX & Audio Designer, QA Playtester).
  Use this skill when initializing subagents in a new session, planning a new game or feature,
  or coordinating multi-agent game development workflows.
---

# Game Studio Orchestrator Skill

本技能提供 **AGY 遊戲開發創作團隊** 的 Subagents 註冊規範、跨角色調度劇本與設計範本。

---

## 1. 快速初始化 Subagents 團隊 (Session Bootstrap)

由於 `define_subagent` 所定義的 Subagents 生命週期綁定於單一對話 Session，當在新的對話需要調度團隊成員時，請先讀取 [references/agent_personas.md](./references/agent_personas.md)，並使用 `define_subagent` 註冊所需的專業角色：

1. **`producer`**：遊戲製作人 / 總監 (`enable_write_tools: true`, `enable_subagent_tools: true`, `enable_mcp_tools: true`)
2. **`game-designer`**：遊戲策劃 / 系統與數值設計師 (`enable_write_tools: true`, `enable_mcp_tools: true`)
3. **`narrative-designer`**：世界觀與敘事編劇 (`enable_write_tools: true`, `enable_mcp_tools: true`)
4. **`lead-programmer`**：主程式 / 遊戲引擎工程師 (`enable_write_tools: true`, `enable_mcp_tools: true`)
5. **`art-animator`**：視覺美術與動作特效師 (`enable_write_tools: true`, `enable_subagent_tools: true`, `enable_mcp_tools: true`)
6. **`ui-audio-designer`**：UI/UX 與音效設計師 (`enable_write_tools: true`, `enable_mcp_tools: true`)
7. **`qa-playtester`**：QA 測試與體驗優化師 (`enable_write_tools: true`, `enable_mcp_tools: true`)

> [!IMPORTANT]
> 呼叫 `invoke_subagent` 時，`Model` 參數一律使用 `'inherit'`（除非使用者明確指定其他模型層級）。

---

## 2. 標準調度劇本 (Orchestration Playbooks)

### 劇本 A：新遊戲從零立項 (New Game Kickoff)
1. **更新追蹤**：在 `docs/current_task.md` 建立立項目標與階段計畫。
2. **並行企劃與世界觀**（可同時 `invoke_subagent`）：
   - 派發 **`game-designer`**：依據 [references/gdd_template.md](./references/gdd_template.md) 撰寫 `docs/gdd/01_core_gdd.md`（核心迴圈、操作映射、勝負條件、基礎數值表）。
   - 派發 **`narrative-designer`**：撰寫 `docs/narrative/01_world_and_cast.md`（世界觀背景、主角與敵人設定、開場與關鍵劇情結構）。
3. **工程骨架與可玩原型**：
   - 派發 **`lead-programmer`**：初始化 TypeScript + Vite 遊戲專案，實作 `src/data/` 資料結構與核心可玩迴圈（先以幾何圖形/Greybox 確保玩法流暢）。
4. **視聽資產與介面整合**（可並行處理不衝突目錄）：
   - 派發 **`art-animator`**：生成主角、敵人、場景資產至 `public/assets/`，必要時搭配 `action-sequence-animator` 製作關鍵動作動畫。
   - 派發 **`ui-audio-designer`**：實作 `src/ui/`（HUD、主選單、結算畫面）與 `src/audio/`（Web Audio API 程序化音效與 BGM 控制器）。
5. **QA 實機測試與打磨**：
   - 派發 **`qa-playtester`**：執行 `npm run build`、Vitest 測試與 `chrome-devtools` 瀏覽器實機檢驗，產出 `docs/qa/playtest_report.md` 並驗證無 Bug。

### 劇本 B：新增戰鬥技能 / 角色動作與特效 (Combat & Action Feature)
1. **`game-designer`**：定義技能冷卻、傷害倍率、判定框 (Hitbox)、硬直時間 (Frame Data)。
2. **`art-animator`**：啟用 `action-sequence-animator` skill，生成連續動作 Sprite Sheet 並配置 Hit-stop、Screen Shake 與粒子特效參數。
3. **`lead-programmer`** + **`ui-audio-designer`**：將技能邏輯、動畫幀事件與打擊音效整合進戰鬥系統。
4. **`qa-playtester`**：實機觸發技能，驗證 60fps 流暢度與打擊感。

---

## 3. 參考資源 (References)

### 生活職能調度

| 任務 | 共用技能庫參考 | 本作交付 |
|---|---|---|
| 河岸拋竿、咬鉤、收竿和去留 | `build-game-fishing` | 策劃定魚群、工具與反應窗口；美術校對手、竿、魚線與水面。UI／音效讓玩家在靜音時也能辨認咬鉤 |
| 魚獲轉料理、取消、食用或保存 | `build-game-cooking` | 主程式以角色同一個背包交易扣料與入庫。美術、UI／音效核對攪拌、蒸氣、完成及取消的可見回饋 |
| 播種、澆水、生長與部分採收 | `build-game-farming` | 策劃與敘事定核准區域特產、用途與回訪理由；程式以統一模擬時間結算，核對重開後的同一作物與果樹 |

Producer 排定模型、救援、副本、生活試點及 P4 的依賴。QA 在獨立存檔實玩整條循環，核對重送、跨分頁、取消、背包容量與重開，另存正式相機的影片。三份參考技能依個人共用庫的 canonical 版本讀取。遊戲數值及資產由 Runehaven 管理。
- **7 大角色完整 System Prompts 與契約**：[references/agent_personas.md](./references/agent_personas.md)
- **GDD 與數值/敘事資料結構範本**：[references/gdd_template.md](./references/gdd_template.md)
