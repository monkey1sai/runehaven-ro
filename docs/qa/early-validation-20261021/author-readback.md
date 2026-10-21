# Author readback — 不是獨立審查

依SPEC/plan逐項查source、actual tests與輸出。原始設計/審查文件未重寫；此為作者自身回看，不能滿足公式／儲存契約必要獨審。

## 採用及接口
- RO公式、lookup與原回歸不改；封存15個candidate檔先對M0 manifest驗hash。SourceDuel/catalog/DR/clock內容保持；PvpCombat只加可選world eligibility，在start/launch驗book/space及固定step移動取消。原預設無hook。
- profile→skill unit→core真連通；study禁止直接供外部power或任意跨job book，clone不是issued profile。
- S0 repository是被測模組；memory只是tests底層atomic/fault port。IndexedDB在同readwrite transaction讀取、reducer、put整個envelope，等oncomplete才回committed，abort不發布。
- coordinator保留同immutable pending batch，receipt重試不重新計算回血；generation及latest revision雙門檻避免舊callback回退。
- lease必須是此realm由真Web Locks持有的private capability；第二頁／無locks只有read。`release`同時abort在途本store transaction，再釋放瀏覽器鎖。

## Rulings / 代價
1. 不commit/stage或清理scratch；以hash/manifest/log代替skill的commit/cleanup步驟。代價：尚非可從Git還原的交付，仍需後續授權。
2. 單writer inline，沒有native tools時不偽造reviewer或使用另一CLI。代價：獨審門檻HELD；本報告不是merge就緒。
3. 重用原core，不另寫重複戰鬥模型；新增hook的預設行為不變。代價：研究保留原取消owned-GCD policy，不驗完整F1。
4. 使用本task `.local/early` ledger；既有written SPEC與「開工」授權直接執行，不再索取ACK。代價：若範圍擴大仍需另處理。
5. memory fault helper置於`tests/fixtures`而非產品class。代價：domain專用故障接口不當正式儲存provider。
6. Movement幾何在固定20ms step先更新；移動cancel由core在該simulation time執行（含恰同launch時刻）。代價：採用最小axis movement，不是自由導航／斜向move系統。
7. A0僅驗玩家InterruptPriority與model failure，所有回覆不採為合法tactic；外部transport failure可控，timer是模擬失效fixture，不聲稱真5秒網路timeout／AI完整schema/expiry已驗。代價：其他AI功能仍未實作。
8. S0 envelope是隔離技術schema、固定HP1000/mana500與最多64 receipts等有限域；canonical排序原文作payload fingerprint，非正式SaveEnvelope密碼hash／migration。代價：不得拿此實驗直接接正式save，未知資料保留並拒絕；正式門檻全保留。
9. 權威snapshot不含frame輸入器的wall timestamp/remainder或非權威advice網路診斷；包含完整core/events、profile、positions、directions、order、seq/nextStep、combat RNG counter。代價：只支持相同已接納elapsed的確定性，不宣稱重載frame clock／真GPU FPS。
10. Mutation副本測試改`.evidence`保存，非刪除。代價：重跑副本需在task隔離root恢復檔名／補必要lock，不能在主suite直接掃副本。

## 未驗證／未納入
- 非官方WoW/RO/Lineage server parity；source/adoption SHA不是REA runtime。
- 不處理C0內容、full F1、卡裝、隨機命中／暴擊、長期經濟或classic pipeline獨審。
- 不處理正式schema/migration、quota/power-loss全故障矩陣、反手改save／跨設備同步。
- 無外部LLM、credentials、全AI策略、正式UI/音效/game feel/FPS。
- 畫面為可見本機實驗結果，不是正式遊戲；S0兩頁同一origin/context之不同page是實際跨分頁鎖，不冒稱多瀏覽器/跨origin互斥。

## 判定
技術案例有作者實測證據。原始RED與三類修正／發現紀錄保留。沒有以自審代替必需independent review；**整體交付HELD，not ready to merge**。必要工具/新review授權恢復前，不再啟動新review或擴充C0。
