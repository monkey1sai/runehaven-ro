# SPEC v0.2 修訂與 M0 盤點 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to execute this documentation-only plan task-by-task. 不因技能模板執行未授權 commit 或刪除工作樹。

**Goal:** 修訂凍結 v0.1.0 的七項 finding，建立可覆核、未核定的 v0.2.0 候選與 M0 現況證據。

**Architecture:** 保留 three-foundation-v1 完整不變；three-foundation-v2 複用原 SPEC、需求 ID 與作者算例，再明確新增 F1 無獎勵對抗 fixtures、reward-bound recovery carry、receipt-first 重試、完整 phase 與目標物掉落表。文件算例模型只測設計一致性，不提供可被產品引用的 runtime API。

**Tech Stack:** Markdown、JSON、Node.js 22 內建 assert/node:test/crypto/fs；底座沿用提交的 npm lockfile，無新增依賴。

**Spec:** docs/specs/three-foundation-v1/SPEC.md；退修依據 docs/specs/three-foundation-v1/reviews/2026-10-20-round-01/SUMMARY.md。

## Global Constraints
- 本輪只寫 docs；本機 scratch / dependencies / reports 寫在此 worktree 的 ignored .local 或 node_modules，不改產品與其他 writer。
- 不 commit/push/PR/merge/deploy；不聲稱 owner 核定、M0 全部完成或 M1 已開工。
- v0.1.0、主 checkout AGENTS/交接.html、候選 52 個產品檔與 Q1 固定輸入在結尾重新 hash 讀回。
- 相同版本不可換 bytes；v0.2.0 是新候選，releaseEnabled=false，selectedProductProfile=null。
- 已有 SourceDuel/PvpCombat/RO 純函式優先採用；本輪只列接口差異，不實作新核心。

## Review Focus
1. 多敵人中取得持久收益後正常 reload，不得恢復更早 HP/resource/CD；最新 carry 不完整時 fail closed，不能 fallback 到免費成本。
2. 成功提交但回應遺失，以舊 expectedRevision 重試，合法同 payload 回原 receipt；異 payload／不同 owner／無 writer lease 不得藉去重越權。
3. 同 ms mana tick、launch、控制、延遲 impact、spawn／AI command 都有總序；新排程不得插入已消費的早期 phase。
4. F1 完整 kit 的合法反制與失敗結果以獨立對抗案例驗收；Q1、PvE、來源研究和本作調整不得互相假代。
5. 類別掉率不等於指定物掉率；長期收益計藥品／死亡成本，無保底也須揭露無常規戰力成長的尾段。

## Execution Result（本輪有界範圍）

- Task 1 complete：M0-INVENTORY／m0-evidence；185檔raw restore、52產品／Q1、AC6blob/8excerpt、RO重現；main25＋3、還原候選136＋23、build PASS。M0整體仍PARTIAL（owner／天堂來源／持久保全未完成）。
- Task 2 complete：v0.2.1候選、56需求／44AT、21組作者文檔檢查與14設計參考測試；產品runtime NOT_RUN。
- Task 3 executed：雙review＋一次修正＋唯一最終針對性覆核；研發ACCEPT、總監保留GD-T1 P2。整體CHANGES_REQUESTED，不再擴張修審、不開始M1。
- Final minor/deferred：GD-T1 的canRebind漏pendingDurableBatch；合約已有該鎖，文件參考模型需下一個工作包修正。不得以14/14作者測試關閉。
- 原始逐步checklist如下保留作計畫記錄；實際完成／未完成以本節及current_task/REVIEW-STATUS為準。

## Task 1: 凍結與 M0 基線
**Files:** Create `docs/specs/three-foundation-v2/M0-INVENTORY.md`、`m0-evidence.json`；Modify `docs/current_task.md`。
**Interfaces:** Consumes main 完整 SHA、候選 manifest 與 Q1；Produces 逐檔 bytes/hash、backup/restore receipts、現有 API 清單及未完成閘門。
- [ ] 固定主區域保護檔及 v1 所有 tracked 文件的 bytes/hash。
- [ ] 唯讀核對候選 52 檔與 Q1；保全其全部 tracked modifications/untracked 文件（排除 ignored cache/dependencies），產相對路徑 manifest 與 patch，第二個目錄還原並 hash 核對。
- [ ] 查閱現有 API／source locks，列已存在、需 adapter、需 core 變更三類。
- [ ] 在本 worktree 安裝提交的依賴並重跑 main 25 tests、3 tools、build；這只建立 main baseline，不假報候選 136 tests 或 F1 runtime。

## Task 2: 修訂契約與文件回歸
**Files:** Create `docs/specs/three-foundation-v2/{README,SPEC,CONTRACTS,ACCEPTANCE,ROADMAP,SOURCES,CHANGES}.md`、`candidate-config.json`、`design-checks.mjs`、`validate-spec-checks.mjs`、`validate-spec.mjs`、`validation.json`。
**Interfaces:** Consumes v1 規格與 findings；Produces v0.2 候選、可計算 fixtures 與文件／算例測試。
- [ ] 先複製 v1 到新目錄，寫新檢查：舊案沒有 F1 對抗、carry、receipt-first、phase、目標池、正確 boundedInt；執行並記 RED。
- [ ] 選定候選政策並寫變更理由：每筆持久收益／消耗原子附帶 owned actors 成本 carry；放棄未完成遭遇，不承諾 active resume；owner 仍待接受此保守取捨。
- [ ] 寫出唯一 phase/tie-break、同刻反例、F1 六類對抗 fixtures、固定 loot pool/權重、尾部／淨成本報告以及 boundedInt 拒絕路徑。
- [ ] 所有既有需求 ID 保留，驗收擴充不偷改原作；文檔／算例模型不能被產品 import 或當 runtime 通過。
- [ ] 執行 `node --test docs/specs/three-foundation-v2/validate-spec-checks.mjs` → 全部 PASS。
- [ ] 執行 `node docs/specs/three-foundation-v2/validate-spec.mjs --source-root C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame` → 文件驗證 PASS，原作／實玩 NOT_RUN。

## Task 3: 覆核與交接
**Files:** Modify `docs/specs/README.md`、`docs/current_task.md`；Create `docs/specs/three-foundation-v2/reviews/` 的實際報告／receipt（有結論才寫結論）。
**Interfaces:** Consumes 新版精確檔案 hash 與 tests；Produces finding disposition、owner 決策摘要、下一工程閘門。
- [ ] 主控完整 diff/links/JSON/whitespace 與舊版／他人檔案 hash 讀回。
- [ ] 有可用且授權的獨立 reviewer 時，以固定完整輸入覆核；未能取得則明示 HELD，保持 finding 待覆核，不自證 CLOSED。
- [ ] 只接受一輪雙職能有界覆核＋一輪針對性修正；修後因儲存契約獨立交付要求，再做一次最終精確digest的有界針對性覆核。不換模型、不安裝代理或無界重試；若仍阻斷即保留HELD。
- [ ] 更新入口、current_task、作者驗證與限制；不越過 ownerApproval=PENDING 或外部操作邊界。

## Execution / Rulings
- 本 session 無原生 subagent tool；作者順序執行，不能冒稱七職能已啟動。
- 使用者已同意本輪修訂＋M0 執行，無須為每個文件步驟再次詢問；此計畫不是新的產品實作授權。
- 自檢／ledger 不要求 commit；本輪無 commit 授權且不刪 scratch 證據。
- Ruling：文件Node測試命名validate-spec-checks.mjs，避免被既有Vitest自動收集；main驗證排除.local，以免backup/restore重複計數。原297項log保留，正式main=25、候選=136。
- Ruling：v0.2.0雙review新增四缺口，修後版本改0.2.1；保留原輸入與報告，不把舊digest審查沿用到修後契約。最終覆核只查四缺口與直接回歸；若仍失敗不再無限修審。
