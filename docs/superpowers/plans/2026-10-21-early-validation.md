# A0 / S0 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans; native subagent工具未暴露且新review仍禁止。直接執行，不偽造獨審。

**Goal:** 實作SPEC v0.3.1的最小真模組架構與獨立保存技術實驗，不啟用C0或正式保存。
**Architecture:** Adopt既有RO公式、PvpCombat/SourceDuel/catalog/clock；薄mapper＋geometry eligibility hook接同core。獨立SaveRepository封裝原子state/receipts，memory fault與IndexedDB共用commit reducer，private coordinator控制發布；Web Locks授予本機writer capability。
**Tech Stack:** TypeScript/Vitest/Vite/Node22；原生IndexedDB/Web Locks，現有隔離Playwright，不安裝依賴。
**Spec:** `docs/qa/early-validation-20261021/inputs/v031/EARLY-VALIDATION.md`、`AI-SAVE.md`、`SPEC.md`（byte-preserving inputs，舊相對links非活入口）。

## Global Constraints
- 使用者「依照spec 開工」授權本輪A0/S0工程／本機實驗，非D01–D06核定／C0／Git外部操作。
- 原始工作樹、候選與source不改；來源固定、研究身份RH-ARCH-STUDY-candidate，無持久收益；S0僅rh:save-study/v1。
- 不commit/stage/push/PR/deploy/下載/安裝/新review；獨審交付門檻HELD，不能宣告正式A0 PASS或產品ready。
- 現有134 Vitest基線通過（main25＋採用109），包含原source資格與clock；無UI臆稱。
- 不變更RO公式或source取消GCD policy。PvpCombat僅加預設不啟用的pure eligibility hook；來源profiles不使用hook仍跑原regression。
- 保存只做本實驗已定義資料，不暗設正式通用schema／migration；unknown schema只讀拒絕。

## Review Focus
- caller修改／偽造profile或跨actor借book：task1/2負例。
- geometry變動與launch同刻、移動取消及actor順序：task2明確20ms geometry先、core到時、BT100ms後；原core時序不改。
- elapsed切分／浮點餘數、外部命令同刻排序：task2同固定命令序列與10秒接納時間完整比較。
- commit成功但reply遺失、舊receipt與新revision／session：task3領域測試。
- 實DB abort與lease失效，不以memory代替：task4真雙頁實驗；不可用則PLATFORM_HELD。

### Task 1: 真RO→凍結角色／每actor技能
**Files:** `src/config/archStudy.ts`, `src/systems/archStudy/profile.ts`, `tests/unit/archProfile.test.ts`。
**Interfaces:** `freezeProfile(input: unknown): StudyProfile`，只支援Base20/Job10裸裝與兩job，budget139／spend<=139；`skillsFor(actorId,profile)`輸出私有book；private-issued profile阻止caller偽造。
- [x] literal table/expected、重配差異／非法輸入／不可變9測試RED。
- [x] 重用getStatPointCost/grants/calculateDerivedStats；SPEC§11一次映射、技能參數入config。
- [x] profile9 GREEN＋既有134回歸，不改來源fixture。

### Task 2: A0共享世界／geometry／replay／BT
**Files:** `src/systems/pvp/index.ts`(optional hook), `src/systems/archStudy/{space,world,companion}.ts`, `tests/unit/archWorld.test.ts`。
**Interfaces:** `StudyWorld` owns core/profiles/positions/command ordering; `submit({seq,atMs,actorId,...})`, `advanceTo(integerMs)`, `frame(timestamp)`, `snapshot()`。`SpatialStudy` uses closed rectangles, radius350、20ms axis-step movement；不支援跳躍/任意傳送。`InterruptCompanion` consumes visible facts and produces command, never damage。
- [x] start/launch LOS、range、book、guard/interrupt/cancel/空斷等初11案RED→GREEN。
- [x] 最小core hook；另movement timestamp反例RED→GREEN，不隨advance分段變0/19ms。
- [x] 真perception/BT在offline／timeout／invalid依玩家order中斷；另三actor companion驗證。
- [x] 10秒seed1 direct/30/60/144Hz完整snapshot/events一致；world13測試及runtime.json，原回歸／build保持。

### Task 3: S0保存領域
**Files:** `src/systems/saveStudy/{types,repository,coordinator,memory}.ts`, `tests/unit/saveStudy.test.ts`。
**Interfaces:** `SaveRepository.readLatest/commitDurableBatch/recover`; immutable batch pins expectedRevision/root/mutationId/postState；store.update同步reducer原子發布；unknown result保留pending。`SaveCoordinator.commit/retry/recover`檢查runtime generation/revision、一次發布。
- [x] 固定timeline的真repository初7案RED→GREEN；保留before/after commit故障與恢復證據。
- [x] canonical原文指紋、receipt-before-revision、同envelope原子性與study namespace；非正式schema。
- [x] memory故障只在tests/fixtures；新增old reply遇latest3仍paused反例RED→GREEN，共8案。

### Task 4: S0真IndexedDB／兩頁互斥
**Files:** `src/systems/saveStudy/indexedDb.ts`, `src/systems/saveStudy/lease.ts`, `tests/browser/saveStudy.html`, `tests/browser/saveStudy.ts`, task-local Playwright script。
**Interfaces:** Native `IDBStudyStore`與same update reducer；`acquireStudyWriter`以Web Locks ifAvailable持鎖到release，未取得僅read；namespace不可改正式save。
- [x] browser assertions先執行NOT_IMPLEMENTED RED，再真IDB/locks GREEN；abort/reopen/replay/death與兩頁writer交接／無鎖只讀。
- [x] 可見隔離Chrome155、127.0.0.1:5191、task study DB；actual JSON與截圖，不動正式資料。
- [x] DOMAIN_PASS／PLATFORM_PASS分開；正式採用與independent acceptance仍HELD。

### Task 5: 證據／保全
- [x] 真SUT案例對應與實際runtime/negative mutations已封存；兩個mutant各被assertion抓到。
- [x] 全164 Vitest／3 tools／build；LSP17檔0 errors/0 warnings、1個async style hint。保全由validation.json實際雜湊核對。
- [x] 作者回看非獨審；整體HELD_REVIEW、S0技術結果分層、C0 NOT_RUN。保留所有原始失敗及scratch，不commit。
