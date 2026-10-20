# 遊戲開發規格索引

## 最新修訂候選 v0.2.1 — CHANGES_REQUESTED／未核定

- [新版入口](three-foundation-v2/README.md)／[精確審查狀態與剩餘項](three-foundation-v2/REVIEW-STATUS.md)
- [七項原finding及覆核修正對照](three-foundation-v2/CHANGES.md)
- [M0基線與缺口](three-foundation-v2/M0-INVENTORY.md)
- [F1獨立對抗驗收](three-foundation-v2/F1-ACCEPTANCE.md)／[指定物尾部與常規cap](three-foundation-v2/ECONOMY-TAIL.md)

v0.2.0雙職能覆核後修至v0.2.1；最終針對性覆核為研發ACCEPT、總監CHANGES_REQUESTED，仍有GD-T1 P2：canRebind參考模型漏檢pendingDurableBatch。不得合併成「兩者皆通過」或以14個作者設計測試PASS關finding。owner D01–D06、M0天堂來源與持久保全安排仍有待辦；本輪無M1／產品實作或遠端操作授權。

v0.1.0與原始退修證據完整保留如下。

## 三系複合基底 v0.1.0 — CHANGES_REQUESTED／未核定

- [完整SPEC與配套文件入口](three-foundation-v1/README.md)
- [目前審批摘要](three-foundation-v1/reviews/2026-10-20-round-01/SUMMARY.md)
- [遊戲總監原始報告](three-foundation-v1/reviews/2026-10-20-round-01/game-director.md)
- [研發主管原始報告](three-foundation-v1/reviews/2026-10-20-round-01/rd-lead.md)
- [固定輸入／實際程序狀態與報告hash](three-foundation-v1/reviews/2026-10-20-round-01/receipt.json)

本目錄保存完整草案、來源／原創界線、作者自檢及兩份獨立退修意見。**進入main只是文件與審查紀錄存檔，不代表規格或候選係數已核准，也不授權產品實作。**

F1攻防驗收、正常重載返還已變現戰鬥成本、獎勵receipt重試順序及同刻事件排序等P1仍未關閉；相應M3／M4實作基線不可視為定版。指定稀有物尾部與RNG取樣域也有P2修正要求。

`three-foundation-v1/`凍結內容沒有因本次存檔而重寫。其README、SPEC與validation中的「未做本輪獨立review／NOT_RUN」是草案建立時的歷史狀態；目前內容審批請以上方2026-10-20報告為準。作者20項自檢PASS不等於產品測試、獨立批准、原作REA或實玩PASS。

研發主管的完整最終回覆已收到，但子程序收尾逾時；receipt保留原HELD與退出1，不冒稱正常完成。兩職能結論都是AI advisory，不能代替owner核定或GitHub counted approval。

後續如修稿：保留舊稿與finding，使用新版本／digest，關閉適用P1並重新覆核；不以存檔PR／CI綠燈自動解除設計與實作閘門。
