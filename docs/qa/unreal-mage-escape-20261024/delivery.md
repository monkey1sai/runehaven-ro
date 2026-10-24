# 第二切片交付與遠端還原

PR：[monkey1sai/runehaven-ro #10](https://github.com/monkey1sai/runehaven-ro/pull/10)，base `main`。A 已先由 PR9 合併至 `03fcc685c657ee09d6dca43704954d7eaa668e50`，之後才開始 B；兩片沒有倒序或平行交付。

## 已驗內容版本

- 內容 head：`aadde0bc27e759029d8304d89b316b3a9d4172b7`。
- 獨立唯讀 reviewer `/root/unreal_delivery_review` 核對 292 變更檔案、181 LFS、71734990 bytes 及 46 來源 binding，判定 ACCEPT、沒有內容阻斷。
- 同 head CI run `40061724117`：Ubuntu build-test、Windows build-test、data-repro 均 SUCCESS。
- 可見原生 Unreal、固定 144 局及限制沿用本目錄 README 與 delivery-binding；本次封存只改文件／還原收據，沒有更改遊戲程式、參數或二進位。

## 完整遠端還原

先前新目的地被自動核准審查拒絕，未執行下載；使用者於 2026-10-24 明確允許後才執行。目的地固定為 `D:\agyGame\.local\mage-escape-restore-20261024-aadde0b`，從 private `monkey1sai/runehaven-ro` 完整 clone 指定分支並 `git lfs pull`，沒有借用其他 clone 或本機 cache。

`remote-restore-content.json` 是上述內容 head 的完整還原收據：3152 tracked files、701 LFS、2005 raw files，共 642846845 bytes，逐檔 SHA-256／size 全符；clone 自有 `.git/lfs/objects`，沒有 alternates 或 reference dirs，working tree clean，`Git LFS fsck OK`。此檔明列其驗證 head，不把它冒稱為後續文件提交的還原證明。

本文件與收據形成最後的文件提交後，須在同一路徑 fast-forward 至最終 head、再次逐檔核對，並完成獨立複核與同 head CI，才能正常 squash merge。最終 full head、還原數量／雜湊、review 與 merge SHA 記錄在 PR10；本文件是合併前快照，不預記 MERGED。

## 保護、範圍與保留

遠端 protection API 曾回 403（private repo 方案限制），因此實際強制保護為 UNVERIFIED；不改公開狀態、方案或繞過保護。依 repo 單人維護例外，不偽造 counted approval；必要獨立技術審查及三項 CI 仍須完成。正式升級、裝備卡片、獎勵保存仍未接入。

保留 session worktree `D:\agyGame\.worktrees\combat-greybox-20261021`：它含已建立的互動 Unreal 執行環境、ignored 原始產物與其他既有未追蹤 QA／setup 檔；shared main 的既有 AGENTS.md／交接.html 及共享依賴未改動。新還原 clone 保留為可重查證據。未取得本次刪除授權，也未滿足 worktree 的完整清理條件，因此不刪分支、worktree 或 clone。由主控在使用者另行要求清理且確認程序停止、既有檔案及證據已保全後處理。
