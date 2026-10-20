# M0 可攜封存：A／B 收斂交付

**本輪列名資料封存／還原與文件完整性已補齊；整體 M0 仍 PARTIAL，owner仍PENDING。** 原 Agent B 在600秒上限被終止、無final response，程序狀態始終HELD；這份新收斂收據不把它改寫成正常完成。原工作樹、archive及logs均保留。

## 閱讀與證據

- [receipt.json](receipt.json)：新收斂收據，分開原B程序／歷史自測與本輪新restore命令、log bytes/SHA256、scope及未驗。
- [manifest.json](manifest.json)：原封存不變，199 payload／6,407,408bytes、8筆metadata＋manifest本身共208 regular files。
- [source-gap.md](source-gap.md)／[source-gap.json](source-gap.json)：固定來源與未納入範圍，不自行下載、選天堂版本或核准素材散布。
- [raw/archive-receipt.json](raw/archive-receipt.json)、[raw/validation-receipt.json](raw/validation-receipt.json)、[raw/worker-process-receipt.json](raw/worker-process-receipt.json)：原始bytes／SHA，保留HELD／16項部分工具結果。
- [verify-restored.mjs](verify-restored.mjs)：與原archive內完全同bytes的唯讀QA verifier；不是解壓器、OS sandbox或產品save格式。
- [verifier-checks.mjs](verifier-checks.mjs)／[delivery-checks.mjs](delivery-checks.mjs)：本輪正常／負面與交付完整性檢查。舊[verifier-probes.json](verifier-probes.json)僅為原B歷史自測，其絕對log路徑不當作可攜交付。
- [收斂審查](../ab-convergence-20261020/FINAL-REVIEW.md)：獨立Standards／Spec意見，不是owner批准或產品runtime驗收。

## 封存身份與還原

| 項目 | 固定身份 |
|---|---|
| 原候選base | 82b1644f081dd23d993139a12084dfb1487d86f7（未整合進main的dirty候選列名bytes） |
| 原archive bytes／SHA256 | 3,037,979／`c309573535cc6427908bffe9e094ac07b41a750f9f50c7521a7045f618e62a89` |
| Manifest SHA256 | `b28490916ddebbd4af85c84dd00172abe617b14409de6e07980e75afb8acb494` |
| Payload | 185個snapshot檔＋6完整AC blobs＋8 excerpts＝199；6,407,408bytes |
| 標準格式 | POSIX pax tar＋gzip，208 regular members，無link/device／絕對或穿越路徑 |
| 原位置 | 原B工作樹`.local/m0-portable/candidate-82b1644-m0.tar.gz`（只讀保留） |
| 本輪副本／兩個全新restore | 本收斂工作樹ignored `.local/ab-convergence/replay-<run>/`；實際絕對路徑與命令由receipt固定 |

目的地需具備相容tar/gzip與Node。先用**受信任收據**核對archive SHA256，再列member名／型別，確認相對路徑無`..`、反斜線、大小寫重複、link/device等；建立從未存在的目的目錄才解壓。Windows GNU tar應從archive所在cwd使用相對檔名，避免將`D:/...`的冒號解讀為遠端主機。

```text
tar -tzf candidate.tar.gz
tar -tvzf candidate.tar.gz
tar -xzf candidate.tar.gz --no-same-owner -C NEW
node NEW/metadata/verify-restored.mjs NEW
```

`NEW`須由操作者先建立。上列是對已核定SHA的本包流程，不是對任意不可信tar的安全解壓保證。Verifier檢查精確集合、bytes／SHA256／宣告Git blob身份，但不驗證簽章、原作行為或散布權。

本輪有一個明示失敗：第一次用Windows絕對archive檔名，GNU tar報遠端resolve失敗；沒有改任何來源，改用task-local相對檔名後於另一個全新run完成。失敗log與成功log都留存，不刪掉失敗製造全綠。

## 本輪實跑，與原B紀錄分開

| 類別 | 原B歷史 | 本輪收斂重跑 |
|---|---|---|
| 程序 | timeout600秒／HELD／無final | 主控新收斂交付，不冒充原B結束 |
| pristine還原 | 自測記199payload／208members | 新目錄同archive重驗199payload／208members；metadata與verifier一致 |
| Vitest | 136／8檔PASS | 新測試restore 136／8檔PASS |
| Node工具 | 16唯讀項PASS；完整23為HELD_NOT_RUN | 完整既有23／23 PASS；已檢查teardown只刪本輪新建TEMP內的synthetic fixture |
| 指定AC source | 6 Git blobs／8 SHA spans PASS | 同數重跑PASS，不用`--fetch`，不是607 effective cache全驗 |
| build | data/code/lock＋tsc/Vite PASS | 新restore同範圍PASS；effective cached sources仍NOT verified |
| 來源後讀回 | 199payload無漂移 | 新測試後199payload／6,407,408bytes及lockfile無漂移 |
| 額外QA | 舊六項probes metadata | 本輪12項verifier檢查；正常不改bytes，改檔／extra／穿越／absolute／duplicate／hardlink／junction／blob／totals／schema拒絕 |

完整stdout／stderr現以**非ignored `logs/*.txt`**保存。原14份`.log`逐byte複製為historical-*.txt，不改內容；receipt逐筆映射舊path→新path及原SHA。新命令各有獨立log名與退出碼，不把本輪23工具覆寫原B16項紀錄。Node／npm／tar版本及cwd在raw與新命令收據中分開，沒有全域設定／權限變更。

可直接重跑：

```text
node --test docs/qa/m0-portable-20261020/verifier-checks.mjs
node --test docs/qa/m0-portable-20261020/delivery-checks.mjs
```

## 缺口與不宣稱的事

同D槽archive／restore不是異地備份或完整遊戲可離線還原。3個LFS圖像**本體**、.git、依賴、602個effective raw缺口、SQL ZIP、RO上游原始輸入及其他ignored runtime證據不在本包。metadata絕對路徑僅出處資訊，不是CI／產品依賴。

天堂版本／地區／合法artifact、完整來源／素材授權、異地目的地／權限／新機器restore與D01–D06／Q1／F1核定仍PENDING。瀏覽器、FPS、人耳、Python、原作artifact REA、M1及F1/存檔runtime均未做；本輪未新增產品程式、套件版本、push／merge、上傳、付費或部署。
