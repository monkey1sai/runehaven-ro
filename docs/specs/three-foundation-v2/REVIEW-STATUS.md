# 候選狀態：v0.2.2／作者修正待審

**以下保留Agent A交付時狀態：GD-T1為FIXED_BY_AUTHOR_PENDING_REVIEW，owner PENDING；不是產品CLOSED、設計核准或開工。**

後續本地A／B變更範圍的Standards／Spec獨立審查，以 [收斂審查報告](../../qa/ab-convergence-20261020/FINAL-REVIEW.md) 與其精確bundle／receipt為準。該範圍不等於重審全部0.2.2產品規格；配置保留的PENDING不沿用舊設計批准，也不抹除後續針對修正的審查證據。

## 歷史固定輸入覆核（不批准 v0.2.2）

| 輪次 | 版本／bundleDigest | 遊戲總監 | 研發主管 |
|---|---|---|---|
| round-02 | v0.2.0 / `91fb9c8822a5a656ee8a8caa911ac4004c7db2a5e4a50a6d08a0275ccc592da3` | CHANGES_REQUESTED | CHANGES_REQUESTED |
| round-03 targeted | v0.2.1 / `38be60c41e35d7c0970c1256ab3dcc921e4a7de6173522a5575b59a289729e4f` | CHANGES_REQUESTED（GD-T1 P2） | ACCEPT_DESIGN_REVISION（僅四缺口與直接回歸） |
| 本候選作者修正 | v0.2.2 / config SHA256 見 [P2-FIX.md](P2-FIX.md) | PENDING，未安排新覆核 | PENDING，未安排新覆核 |

原始報告、manifest、receipt、archive 完整保留且未修改：
- [round-02 receipt](reviews/2026-10-20-round-02/receipt.json)、[總監](reviews/2026-10-20-round-02/game-director.md)、[研發](reviews/2026-10-20-round-02/rd-lead.md)。
- [round-03 receipt](reviews/2026-10-20-round-03-targeted/receipt.json)、[總監](reviews/2026-10-20-round-03-targeted/game-director.md)、[研發](reviews/2026-10-20-round-03-targeted/rd-lead.md)。

兩輪歷史報告均為固定文字輸入的隔離職能 context、同模型、正常退出無逾時，inputReadback drift=[]；屬 AI advisory，不是第二位人類／GitHub counted approval，也沒有 reviewer 獨立重跑產品測試。精確程序以原 receipt 為準。本 writer 未呼叫模型／reviewer，不能把自測或第二次閱讀稱獨立 review。v0.2.1 原版報告與配置可由 Git 歷史還原，不改舊 receipt 的版本或 digest。

## GD-T1／P2 處置

- 根因：CONTRACTS 的 PROFILE_LOCKED 已包含待提交 durable batch，參考模型只檢 inCombat／casting／pendingEffect，令安全 active F1＋pendingDurableBatch=true 錯回 true。
- 作者修正：先補反例跑 RED（15 項：14 PASS／1 FAIL，僅上述反例），再最小補 gate 跑 GREEN（15 PASS）；同步配置明示條件及 v0.2.2 身份。
- 邊界：安全 active／created 可行；combat／casting／pendingEffect／pendingDurableBatch 拒絕；source/Q1 active 仍鎖；finished／closed 拒絕。這不是 CombatCore／IndexedDB runtime 測試。
- 狀態仍為 **FIXED_BY_AUTHOR_PENDING_REVIEW**；獨立審查是否接受及產品層 CLOSED 均未作結論。新候選不得沿用舊 bundle 的研發有限接受。命令、hash、實際結果見 [P2-FIX.md](P2-FIX.md)。

原 v0.1 七 finding 與四個後續缺口回應見 [CHANGES.md](CHANGES.md)；本輪不重開完整設計、不自證其產品結論。

## 證據與限制

- 本輪：15 項作者 Node 設計參考測試；既有 validate-spec 文件／算例與具名 source-root 唯讀 hash 檢查，實際數量見 P2-FIX。releaseEnabled=false，owner PENDING。
- [delivery-evidence.json](delivery-evidence.json)、[m0-evidence.json](m0-evidence.json) 與 [M0-INVENTORY.md](M0-INVENTORY.md) 保留為 **v0.2.1 舊輪 baseline**。其中 25/136 Vitest、3/23 tools、build、185 檔 restore、RO ETL／AC blobs 均非本 writer 重跑；舊路徑、dirty 狀態不當成本輪 Git 狀態。
- 本輪純文件算例，未安裝依賴或執行產品 test/build；F1／M4、AT-35～44 runtime、真 DB 故障／重載、rebind 狀態保留、瀏覽器／FPS／人耳、原作 artifact REA／聯網／十萬玩家模擬均 NOT_RUN。

## 下一閘門

1. 對 v0.2.2 新固定候選安排獨立唯讀覆核；本 writer 不自證 CLOSED。
2. owner 以 SPEC 版本／config digest 核定 D01–D06；尤其 D03 有限常規戰力 cap、D06 保守恢復代價。
3. M0 天堂版本／合法目標與持久保全仍待有效安排；不能冒充已 REA 或已異地備份。
4. 另有明確 M1 範圍與授權後才啟動產品工程。本輪無 commit／push／PR／merge／deploy，不產生外部操作授權。
