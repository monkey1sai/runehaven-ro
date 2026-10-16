# 🎮 AGY Game Studio — AI 遊戲開發創作團隊工作區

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
