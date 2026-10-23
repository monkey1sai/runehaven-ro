# Unreal 已完成基底交付

狀態：準備中，尚未提交／合併。使用者於 2026-10-23 要求每片都啟動遊戲實際驗收、合併 main，才開始下一片。本入口記錄原有未合併基底的整合；法師新戰術尚未開始。

## Authorization Envelope

- Destination：既有 private `monkey1sai/runehaven-ro`；PR base `main`；本 session worktree `D:/agyGame/.worktrees/combat-greybox-20261021`。
- Purpose：交付本對話已完成的遊戲基底，使後續每片能從 main 開始。
- Allowed operations：範圍內本機編輯、建置／測試、可見 Unreal 啟動與驗收、commit、push 任務分支、建立／更新 PR、必要 CI、同 head 一般 squash merge、fetch 讀回。
- Data transmitted：經檢查的本作程式、原創資產、規格與驗證證據；不包含 .env、憑證、登入狀態、全域設定、cache 或第三方引擎安裝。
- Forbidden operations：force/admin bypass、修改 protection／ACL／safe.directory、公開切換、付費、正式獎勵保存、部署及未授權刪除。
- Stop conditions：來源或範圍無法釐清、未解阻斷 finding、必要驗收／CI 失敗、必要遠端核准缺失、平台拒絕或 base/head 漂移。

## 基線與保全

本機 HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`，最新 origin/main `410ffff40cb4185ee66ade2facb69a2dd39eb0d9`。PR6 的入口、資料檢查與工具須保留。主工作區既有 AGENTS.md／交接.html 未動。

原 30 秒 396 局、120 秒 396 局、六局可見驗收與獨立審查均保留原始身分／失敗紀錄。它們是歷史證據；整合後另記實際執行結果，不覆寫原 manifest 或以歷史綠燈替代本 head 驗收。

## 本片驗收

| 項目 | 狀態 |
|---|---|
| PR6 整合／完整 scope | PENDING |
| 來源、資產及證據還原 | PENDING |
| Web 測試／工具／build | NOT_RUN |
| Unreal 來源／實際遊戲驗收 | NOT_RUN |
| 獨立完整 diff review | PENDING |
| 同 head CI | NOT_RUN |
| PR 合併與 main 可達性讀回 | NOT_RUN |

自然 OS 鍵鼠、人耳音效、新舒適度與平衡不由舊 scripted 測試自動視為通過；本次實際驗收使用何種操作與觀測方法將明確記錄。
