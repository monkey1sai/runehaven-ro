# 五職磨坊追擊、普攻與快捷鍵實作計畫

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Track each task below.

**Goal:** 五職玩家點怪後自動接近並普攻，能接手走位、主動按技能，並看出替換武器的攻速差異。

**Architecture:** 計時與傷害集中在磨坊規則；遭遇控制器產出顯示資料，場景處理導航，角色與 HUD 訂閱同一組戰鬥事件。

**Tech Stack:** TypeScript、Babylon.js、Vite、Vitest、桌面 WebGL 2。

**Spec:** [核准的五職磨坊設計](../specs/2026-12-04-mill-five-class-auto-attack-design.md)

## Global Constraints

沿用存檔、技能、獎勵和碰撞導航。副武器選項為替換主手，裝備 AGI +20。週期為四倍角色公式，至少 800 ms。介面支援中英文。

## Review Focus

重點檢查技能取消普攻、長幀跨過結算點、跑出射程後回到射程、面板與失焦、舊檔換裝和重開領獎。

## 工作與驗證

- [x] **規則**。在 `mill-combat.ts` 擴充 `millCombatStats` 與 `createMillCombat`。輸出 `basicRange/basicIntervalMs/basicWindupMs/basicDamage`；快照提供 `basicRemainingMs/basicWinding`；事件 `basic-start` 攜帶 `windupMs`、`basic-hit` 攜帶 `amount`、`basic-miss`。獨立週期與射程檢查；用 `tests/harbor-mill-combat.test.ts` 驗五職、1592/1464 ms、極端值、技能取代及終局。
- [x] **輸入、追擊與呈現**。`scene.ts` 合併按鈕及點怪的追擊意圖，`mill-encounter.ts` 區分技能與普攻距離，`actors.ts`、`mill-effects.ts` 負責動作、音效和遠程投射。測試接近時才交戰、保留手動走位、離開視窗與渲染事件。
- [x] **操作列與裝備**。`index.html`、`src/ui/harbor*.ts` 與樣式顯示普攻進度及快捷鍵 1，裝備候選用 `millCombatStats` 比較週期與有效 AGI。將受擊演示限於預覽，檢查窄畫面與雙語標籤。
- [x] **整合**。跑 `npm test`、`npm run build`，獨立審查，再從正式入口檢查五職普攻、走位、鍵鼠技能、換裝及重開再戰，逐項記錄觀測。
