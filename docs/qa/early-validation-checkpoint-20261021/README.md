# A0／S0本機checkpoint（未獨審、未推送）

本文件記錄使用者「提交,推送」的新授權，取代舊作者報告當時的no-commit限制；不回寫歷史收據。範圍僅 `feat/early-validation-20261021` 本次實作，不含其他worktree、PR、merge或deploy。

## 狀態

- 本機checkpoint：分A0、S0、QA三個commit，依Git歷史與完成回報定位。
- `push`: **HELD_REQUIRED_INDEPENDENT_REVIEW**。公式／儲存契約必要獨審尚未完成；仍有既有no-new-review與native工具曝光限制。沒有嘗試推送，不以草稿、備份或分支名稱繞過門檻。
- 遠端CI：NOT_RUN；現行workflow只有main push或PR才觸發，未授權建立PR也不變更Actions。
- 產品／owner D01–D06／A0正式階段接受：保持待決／HELD。

## 核對與保存

[preflight](preflight.json)：原105個artifact＋原validation.json全部匹配；327個受保護原檔與main dirty狀態不變；原index為空。只更新本次task入口，其舊bytes在[inputs/current_task-before.md](inputs/current_task-before.md)，SHA對應原作者validation的`docs/current_task.md`。其餘既有artifact與原validation不覆寫。

本輪重新執行164 Vitest、3 tools、build，均PASS；logs保留原輸出。前輪真runtime／browser證據仍見[原QA](../early-validation-20261021/README.md)，不是本輪重做的獨審。git index/tree bytes須對來源或LFS身份核對；raw evidence不可被text normalization改寫。

## Stage byte guard 的實際修正

第一次stage在`tools/azerothcore/source-lock.json`抓到Git將95處CRLF轉LF：工作檔SHA `334b75c3eeee7df885ce7d99fad343fc8829cbc89bfb375fe549a887d99b8580`，當時index SHA `a3a36625e587702c2cfbdccb71655135fde66597b490f0ce2eaeab37dbbeca08`。只加`tools/azerothcore/.gitattributes`的`source-lock.json -text`並重建該檔index；不改source-lock原bytes、不調global Git。失敗與核對留logs，這是封存bytes修正，不是更動來源版本／規則。

原始full whitespace檢查保留：A0 source-lock有95筆CRLF告警，明示CRLF的單次check通過（未改Git全域設定）；文件stage有1012筆告警，全部位於封存inputs或raw logs，其中FUSION.md的既有尾空行同樣保留。排除這些已核對hash的封存資料後，作者新文件check PASS。這不是宣稱full raw check PASS，也未修剪歷史輸出。

## 推送 Authorization Envelope（僅記有效目的地，尚未執行）

- Destination：`git@github.com:monkey1sai/runehaven-ro.git`，`refs/heads/feat/early-validation-20261021`。
- Purpose：保存本次A0/S0實作與QA記錄。
- Allowed operations：本機stage/commit已授權；必要門檻滿足後一般非force的同名分支push。
- Data：這三個具名範圍的程式、tests、來源lock/license、固定SPEC與QA；不包含ignored scratch、憑證或其他worktree。
- Forbidden：force/admin bypass、main推送、PR/merge/deploy、改保護、讀憑證、刪除分支或其他worktree。
- Stop conditions：必要review未完成（目前成立）、payload漂移、範圍混入、hook或權限拒絕、non-fast-forward。

本機checkpoint不是正式交付完成。恢復條件：可用且被允許的獨立審查完成，保留exact candidate身份、必要測試與現行推送授權後續核對。授權及工具限制需由使用者／host解除，作者自審不能替代。
