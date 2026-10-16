# Current Task: Runehaven RO — Git 規範、初始化與 GitHub 交付

## 本次目標與完成條件（2026-10-16，來源：使用者本次明確授權）
- 名稱：Runehaven RO（盧恩棲地）；GitHub repo：`monkey1sai/runehaven-ro`，預設 private。
- 保存目前底座、資產與校準證據；建立 Git/LFS、開發規範、PR 模板與 CI。
- 初始 main 快照為唯一 bootstrap 直接提交例外；治理變更在隔離 worktree/任務分支整合，經獨立審查與必要 checks 後交付 main。
- 使用既有 gh/provider 認證；本次授權涵蓋新 repo 建立、commit/push/PR/合併與採納建議的 repo 設定。不授權其他 repo 寫入、公開切換、部署、購買、破壞性刪除或全域安全變更。
- 完成以 GitHub 同一 head、CI、設定讀回與乾淨 clone 的 Git/LFS 還原證據判定。主分支保護若受方案/API 限制，須回報實際狀態，不把文件當 enforcement。

## 本次進度
- [x] 確認尚未初始化 Git；gh 登入帳號為 monkey1sai；repo 名稱未存在。
- [x] 盤點美術：3 張 runtime PNG 約 5.15 MB，納入 Git LFS；QA 截圖以一般 Git 保存。
- [x] 建立初始快照 `afb1786a1b454d605b5452384f6d73b47ad49889` 與隔離治理 worktree `.worktrees/github-bootstrap`。
- [x] 完成規範、CI 與固定版本的 rAthena source 下載/雙雜湊換行驗證；24來源檔與3生成檔一致，25 Vitest＋3工具測試、build PASS。
- [x] 獨立審查、本地驗證與GitHub PR/CI/設定讀回；修補head `ad011968b954e975dfb0f0cb842eb540ae698b54` 的三項CI PASS。保護為HELD_PLAN_LIMIT，未冒稱啟用。
- [x] 乾淨clone＋獨立起初為空LFS storage還原三張圖，長度/SHA256全符，共5,147,205 bytes；clean npm ci/build PASS。
- 最終正常合併、main同步與合併後CI由交付末段執行，結果以PR #1事件、GitHub Actions及本機 `.local/github-delivery-final.json` 完整SHA讀回為準；本提交不預填尚未發生的合併結果。

## 本次 Context / Handoff
- 既有 sandbox launcher 啟動前失敗；窄 host fallback 可用，不變更 sandbox/ACL/ownership。
- GitHub 已解析來源 e985006 為完整 SHA `e985006171d2eb320ee512a653f4c83aea3d81b6`；仍須逐檔與舊 manifest 比對，才可宣稱來源內容一致。
- 主控負責唯一 writer 與交付；必要風險審查使用獨立唯讀 reviewer。Jev 工具未在本 session 可用，採 native 靜態角色，不外傳任務給其他路由服務。
- 來源診斷：YAML原始bytes符合manifest；LICENSE/C++在既有Windows來源為CRLF，公開commit為LF。source-lock明記12項upstream LF hashes，下載先驗LF再明示轉CRLF並驗舊manifest。交付LICENSE輸出統一LF；不變更歷史來源雜湊。
- 外部操作的具體範圍見 `docs/agents/github-delivery-authorization.md`。本文件為候選準備checkpoint，後續遠端狀態須讀GitHub PR/Actions與本次最終交付證據，不能由未勾選步驟推定操作完成。
- 新repo已private建立、bootstrap main已推送、治理PR為 `https://github.com/monkey1sai/runehaven-ro/pull/1`；初始CI三項PASS後發現既有依賴告警，已固定Vite6.4.3/Vitest4.1.11並本地重驗25+3/build PASS、audit0，待最後head的CI。
- GitHub protection PUT實際回403（private需要Pro或公開）；保留private且不付費，遠端強制保護未啟用。詳見 `docs/qa/github-setup-status.md`，不可宣稱文件=protection。
- 以下保留先前校準歷史；歷史 PASS 不替代本次 GitHub 交付驗收。

---

# Previous Task: rAthena Pre-Renewal 資料與公式校準

## 本次 Objective / 完成條件（2026-10-16，來源：使用者本次委託）
- 從 `D:\rathena-ref` 實際 YAML 建立可重跑、可查核來源的 ETL；匯入屬性四等級、武器體型、現有代表魔物與七職業資料。
- 校準 HIT/FLEE、VIT 軟防、CRI 抗性與指定五項技能；UI 消耗、戰鬥結算共用規則。
- 執行來源一致性、Vitest、TypeScript/Vite build 與可見瀏覽器互動驗證；缺證明示，不宣稱完整 rAthena 引擎相容。
- 不同來源：rAthena 是開源模擬伺服器，本次為 source/database 對照；不是 REA 逆向，也不把此 fork 等同 Gravity 官方伺服器。

## 本次 Plan
- [x] 盤點目前來源、測試與工作區。`D:\agyGame` 非 Git repository，無 Git head/dirty/worktree 證據。
- [x] 核對 YAML loader、公式與技能 source，保存來源雜湊及 GPL 授權註記。
- [x] 建立 ETL、接入資料與技能/公式規則、加入回歸測試。
- [x] 執行資料重現性、25/25 測試與 TypeScript/Vite 建置，全部 PASS。
- [x] 可見 Chrome 驗證 Canvas、戰鬥、素質/技能/裝備面板、狂擊5→6消耗跳階與車重控制。音訊context running；人耳/FPS/MVP全程平衡未驗，詳見 QA。

## 本次 Context / Handoff
- 交付結果與全部證據範圍：`docs/qa/pre_re_calibration_report.md`、`docs/qa/pre_re_validation.json`；本次校準已實作，不代表完整引擎或60fps驗收完成。
- 來源進一步修正 Prompt：CRI千分率實為 `10+trunc(LUK*10/3)`，Flee2千分率=`10+LUK`；Cart有二次Neutral屬性修正；Pre-RE暴擊不乘1.4。
- 最終 checks 因 sandbox啟動器故障，以窄host fallback PASS；未改全域保護。獨立QA修正後僅覆核主控提供的實際片段，未重新全檔讀取或獨立重跑。
- 本次啟動的Vite保留在 `127.0.0.1:5173`。後續若擴大至全量魔法/精煉/卡片/AI或MVP平衡，需另行定義可觀察驗收；不把它們默認為本次已完成。
- `D:\rathena-ref` 可唯讀；Git version 查核被 dubious ownership 保護阻擋，保留保護，不採用 safe.directory 例外。使用者提供的 commit `e985006` 暫為未驗證版本標籤，以 source SHA256 為本次可定位證據。
- 工作分工：主控單一 writer 負責公式/技能/應用整合；lead-programmer 子任務只寫 ETL/generated 與對應測試；game-designer 唯讀核對 source。
- 以下保留先前交接紀錄，歷史完成勾選不代表本次校準已完成。

---

## Objective
針對目前 `D:\agyGame` 建立的 RO 單機基礎底座進行全面性源碼級真偽查核（比對 `D:\rathena-ref` / `monkey1sai/rathena`），整理核心差異並生成給 Codex 接手的專業交接 Prompt，確保底座數值與邏輯完全對齊正統 rAthena Pre-Renewal 規範。

## Plan
- [x] 初始化 7 大遊戲開發創作團隊 Subagents 與專案目錄結構
- [x] 建立 RO 單機原型系統與 UI/沙盒介面
- [x] 拉取 `monkey1sai/rathena` 原始碼 (`D:\rathena-ref`) 進行真實架構對照
- [x] 查核並釐清「REA 逆向」之誤稱（確認當前版本為手工模擬與近似值，而非 REA 反編譯產物）
- [x] 完成核心差異對比分析（素質、公式、魔物血量、屬性修正、技能倍率）
- [x] 產出專案交接 Prompt 給 Codex CLI / Codex Agent

## Context & Thoughts
### 查核與對比核心發現：
1. **逆向事實釐清**：
   - 專案未曾對 RO 執行檔進行 REA 逆向，現存檔案為手寫 TS 近似值。
   - rAthena 為開源 C++ 伺服器，標準做法應為「資料庫提取與解析器對接 (ETL)」，而非逆向工程。
2. **公式混用 (Pre-RE vs Renewal)**：
   - 目前 `roFormula.ts` 混入了 Renewal 的 HIT / FLEE 計算基數（+175 / +100）及 LUK 影響，正統 Pre-RE 公式為 `HIT = BaseLv + DEX`、`FLEE = BaseLv + AGI`。
   - `def2` (軟防) Pre-RE 僅受 VIT 影響，目前混雜了複雜計算。
3. **數值與資料庫規模落差**：
   - **魔物 HP**：手寫巴風特為 22,000 HP，rAthena Pre-RE 官方設定為 668,000 HP。
   - **屬性表 (`attr_fix.yml`)**：水打火、水打風等相剋倍率與官方矩陣有出入。
   - **技能倍率**：二連矢、箭雨、手推車攻擊等與 rAthena 原始碼 (`src/map/skills/`) 存在係數差異。

## Handoff Note
- 後續交接給 Codex 的首要任務為：撰寫轉換腳本將 `D:\rathena-ref\db\pre-re` 中的 YAML/TXT 資料自動轉換為專案 TypeScript 型別定義與 JSON 配置，使數值與公式達到 100% 正統對齊。
