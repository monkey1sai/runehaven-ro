# A／B 審查與收斂計畫

> 執行方式：主控順序整合，最後兩軸獨立唯讀覆核；不沿用舊session或要求額外框架。

## 範圍與固定點

- base/main：`696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd`。
- A來源：`spec-rebind-p2-20261020`；任務是GD-T1的pendingDurableBatch gate與候選0.2.2。
- B來源：`m0-portable-20261020`；任務是199檔archive/restore與缺口清單，原程序600秒timeout／HELD。
- 規範：AGENTS、CONTRIBUTING、git-workflow；需求來自具名task-a/task-b與原finding，不安裝不相關issue tracker。
- 僅docs與本輪ignored scratch；無產品／依賴／Actions變更，無commit/push/merge。

## 執行結果

- 三階段均已執行：初審→RED/GREEN補完→雙軸精確bundle覆核；以下checklist保留為原計畫，實際結果以current_task、FINAL-REVIEW及convergence-evidence為準。
- A變更範圍接受；B新收斂收據／logs補完，原B程序仍HELD。33 Node檢查、main25/3/build、還原候選136/23/source/build通過；199payload與208members核對。
- Standards、Spec各0最終finding、ACCEPT_SCOPE；不等於owner或完整SPEC／產品批准。沒有commit/push/merge。
- Ruling：既有完整工具測試的teardown只允許在本輪新建TEMP內清自身synthetic fixture，不授權刪任何既有資料。
- Ruling：第一次GNU tar用D:/絕對archive路徑被解為遠端host，保留失敗證據，改task-local相對檔名，換全新run／restore重跑成功。

## 1. 唯讀審查與原輸入保全
- [ ] 取得A/B實際tracked diff＋untracked owned檔，檢查越界／交疊，凍結逐檔hash。
- [ ] A：檢查最小gate、RED→GREEN證據、15測試、新版／舊review界線；不以版本文字斷言代替行為測試。
- [ ] B：確認receipt缺失、log忽略、archive/manifest/verifier一致；原process狀態與可驗產物分開。

## 2. 本地整合與B補完
- [ ] 匯入A/B非重疊修改，保留原raw evidence和原timeout；原來源工作樹不改。
- [ ] 先寫交付完整性檢查，對missing receipt／缺失可攜logs實跑RED；補receipt、logs、相對連結與歷史log映射後GREEN。
- [ ] 新的標準Node verifier負面／正常測試，不重寫既有archive內verifier；若發現行為bug則固定反例再最小修正，明示不同verifier版本，不能冒稱既有archive bytes已改。
- [ ] 在新建restore驗199payload/208member及hash，重跑136候選tests、完整23tools、來源check、build；既有tests只能清自己新建的temp fixture，不清原資料。
- [ ] main 25 tests／3 tools／build及15設計測試；全部log保存在本輪docs/QA或ignored scratch，區分來源／重跑與未驗。

## 3. 最終審查與收斂
- [ ] 固定最終精確輸入bundle，Standards與Spec兩個全新read-only context並行，沿用provider/model/thinking，無工具／寫權限／fallback。
- [ ] 主控逐項核對；只一輪有界修正，重大問題未關就HELD，不無限加席或重試。
- [ ] 統一docs/specs入口、current_task、審查報告與receipt；A只在設計參考修正範圍接受，B是新收斂交付通過而非原程序正常完成。
- [ ] 核對A/B原檔、原archive／worker receipts、v0.1、主dirty、原candidate未漂移；不自動遠端交付或開始M1。
