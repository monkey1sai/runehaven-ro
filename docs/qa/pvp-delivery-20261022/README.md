# PvP source/lab/design delivery — 2026-10-22

使用者要求 commit、push、open PR；目的地為既有 private `monkey1sai/runehaven-ro`，base `main@bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`。本次只整合既有成果與必要驗證，不核定 P2 產品方案、不 merge、不部署、不另取回來源 ZIP。

## 整合範圍與保全

- 原候選：`C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame`，base `82b1644f081dd23d993139a12084dfb1487d86f7`；保留未提交狀態。其任務原文保存為 [source-current-task.md](source-current-task.md)。
- 新交付 worktree：`D:/agyGame/.worktrees/pvp-source-delivery-20261022`，分支 `feat/wotlk-pvp-source-delivery-20261022`。
- main 已採用的 PvP catalog、DR、SourceDuel、frame clock 與測試不重寫。保留 main 的 `PvpCombat` eligibility／movement hook、A0／S0 實驗、Vite 6.4.5、lockfile 與來源 `.gitattributes`。
- 補入兩個 PvP 研究頁、生成物檢查／來源工具／SQL 串流解析器及測試、有效 catalog、GDD 03／04／05、P1／P1b／P2 原始證據。build 增加生成物漂移檢查，輸出 main／pvp／pvpData 三入口。
- `AGENTS.md` 的三系產品方向是先前使用者要求的成果；只在新交付 worktree 納入，不 stage main 的 dirty 檔或其他 session 檔案。

## 證據界線

`pvp-product-manifest.json`、`wotlk-dbc-product-manifest.json` 及 P2 read-set／validation 描述原候選當時的檔案集；它們不是這次 main 整合版本的 manifest。歷史 runtime 截圖與 PASS 不視為新版本實機 PASS。原始收據與 frozen GDD 不改寫。

P2 v1.1 原設計與獨立審查狀態保持：design/review PASS；owner approval PENDING；該設計 implementation/product tests/build/browser/native REA NOT_RUN。後續 main 已有 A0／S0 實驗，需依其獨立規格與證據解讀，不能把兩者合併成已核定 P2。

新版本的測試與 build 只支持本次整合相容性；未執行新的 browser/Vite、原生 AzerothCore、原始 client DBC、REA 目標分析、60fps 或人耳音效驗收。

## 本次驗證

基線：在新 worktree 用 main lockfile 安裝依賴，`npm test -- tests/unit/pvpCore.test.ts --maxWorkers=2`：34/34 PASS。

| 整合檢查 | 結果 |
|---|---|
| `npm test -- --maxWorkers=2` | PASS：11 files，174 tests |
| `npm run test:tools` | PASS：23 tests，0 skipped |
| Python 3.12 `-B -m unittest discover -s tools/azerothcore -p test_import_sql.py` | PASS：10 tests |
| `npm run build` | PASS：生成物檢查、TypeScript、Vite 6.4.5 三入口 |
| `npm run check:pvp-data -- --verify-sources --cache <原候選離線快取>` | PASS：607 個來源檔的 bytes／SHA256／Git blob；無網路取回 |

有效 catalog：49,081 bytes，SHA256 `b92bdc889dca91f0d3a2649623187f4b3c6ec71013fd8c8d8a40d73be5bbdef0`。對應本機輸出保存於本目錄 `logs/`。本機 npm 記錄有 proxy 設定／experimental warning，checks exit code 均為 0。

提交格式：四份 frozen CRLF JSON 收據不能依一般 LF 規則正規化，否則會改變已審查 hash。獨立 reviewer 唯讀核對原候選與新檔 bytes／SHA256 完全一致，四者分別 145／781／112／13 行純 CRLF，無行尾 space/tab。`docs/qa/.gitattributes` 僅針對這四個 path 保留原 bytes 並承認 CRLF 行尾，同時保留 blank-at-eol／blank-at-eof／space-before-tab 檢查；沒有修改全域 Git 或 whitespace 設定。一般 `git diff --cached --check` 仍是提交門檻。本次產生的 Vitest log 僅移除輸出末端空白行。

獨立完整 diff review、commit、push、PR 與 CI 的精確結果以後續原生 review 回報和 Git／GitHub SHA 讀回為準；本文件不預填尚未發生的 PASS。新版本 browser/runtime 為 NOT_RUN。
