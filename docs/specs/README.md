# 遊戲開發規格索引

## 本地收斂候選 v0.2.2 — 未核定，未遠端交付

- [SPEC／作者P2修正入口](three-foundation-v2/README.md)／[GD-T1修正與RED→GREEN](three-foundation-v2/P2-FIX.md)
- [A／B兩軸收斂審查](../qa/ab-convergence-20261020/FINAL-REVIEW.md)
- [M0可攜封存與完整收據](../qa/m0-portable-20261020/README.md)

v0.2.2只修設計參考模型pendingDurableBatch gate，保持releaseEnabled=false／owner PENDING；產品rebind未實作。B原程序timeout／HELD不改寫，新收斂收據分開保存原16項工具與新23項重跑。列名資料還原不等於M0全完成、異地備份或原作REA。此處本地收斂沒有commit/push/merge，也不開始M1。

## 歷史存檔候選 v0.2.1 — CHANGES_REQUESTED／未核定

- [v0.2.1固定存檔樹](https://github.com/monkey1sai/runehaven-ro/tree/696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd/docs/specs/three-foundation-v2)
- [原總監報告](three-foundation-v2/reviews/2026-10-20-round-03-targeted/game-director.md)／[原研發報告](three-foundation-v2/reviews/2026-10-20-round-03-targeted/rd-lead.md)／[精確輸入與receipt](three-foundation-v2/reviews/2026-10-20-round-03-targeted/receipt.json)

目前同名資料夾是工作樹中的0.2.2候選；舊0.2.1的規格內容以上方完整commit permalink為準，不把變動中的README當舊版凍結內容。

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
