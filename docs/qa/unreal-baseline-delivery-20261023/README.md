# Unreal 已完成基底交付

狀態：本機候選已整合並通過新一輪遊戲驗收，尚未合併。使用者於 2026-10-23 要求每片都啟動遊戲實際驗收、合併 main，才開始下一片。本入口記錄原有未合併基底的整合；法師新戰術尚未開始。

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
| PR6 整合／完整 scope | PASS：六入口及來源檢查／AC測試保留；整合 head 5266c2d0d7211daaecd5d9943351ec15eaed4513 |
| 來源、資產及證據還原 | 本機1942檔index／LFS bytes PASS；遠端新clone的201 LFS與1812原始檔bytes PASS，見remote-restore.json |
| Web 測試／工具／build | PASS：242 Vitest、35 tools、六入口build、65 combat scenarios／1578 steps／39 invalid configs重現 |
| Unreal 來源／實際遊戲驗收 | PASS：build up-to-date；可見原生13項Success、0errors／0warnings，包含六局真實導航／合法技能AI對練 |
| 獨立完整 diff review | 4167946增量ACCEPT、三P2解除；CI timeout小修另送增量複核 |
| 同 head CI | PR7首輪Linux長比較5000ms timeout；僅該case改15000ms，本機22項PASS，修正head待CI |
| PR 合併與 main 可達性讀回 | NOT_RUN |

自然 OS 鍵鼠、人耳音效、新舒適度與平衡不由舊 scripted 測試自動視為通過；本次實際驗收使用何種操作與觀測方法將明確記錄。

## 新一輪可見運行與保全

`runtime-launch.json` 綁定整合 head、實際命令與 DLL SHA256；`automation/index.json` 全部13項Success，含 MouseControls、10項規則／排程檢查、comparison contract與TacticalAI。六局以原生InputKey與同一合法AI adapter運行，每局約12秒，兩職業×三風格；實際導航、施法、傷害與暫停護欄通過。`visible-artifacts/` 保存六份完整戰鬥JSON、六張PNG與導航trace，mtime均在本輪啟動之後。截圖時明示暫停，主控已檢視劍士進攻與法師保守對練畫面；不是自然OS鍵鼠或人耳驗收。本輪不重測FPS，也不以短局替代歷史120秒結果。

`input-inventory.json` 保留1942個整合前原件及34項留本機周邊；`checkpoint-bytes.json` 記錄192 LFS／1750普通blob的完整核對。首次index檢查早於stage完成無效；stage完成後定位六個CRLF差異（3research收據、2ini、vsconfig），精確-text及scoped renormalize後全符，原件未改。原QA的raw log／末行空白仍保留；整體whitespace告警未冒稱零，CR識別只用既有cr-at-eol且其餘檢查保留。原憑證形狀掃描1942檔0命中，不等同完整資安審計。

歷史產製工具不是可攜重生入口；目前支援還原已提交Content後建置／啟動。詳見Unreal README與本目錄review.md。任何新生成結果應另建新目錄，不改寫本批歷史QA。

PR：<https://github.com/monkey1sai/runehaven-ro/pull/7>。2026-10-23分支保護API仍回403（私有庫方案限制），不宣稱遠端強制保護已啟用，未更改可見性或方案。空cache還原位於 `D:/agyGame/.local/unreal-baseline-restore-20261023-416794`，原先路徑不存在；LFS objects在該clone內，無reference／alternates，2440 tracked檔、工作樹乾淨、LFS fsck PASS，共核對492036206 bytes。收據綁定4167946；後續只有測試timeout與文字／收據變更，既有LFS／凍結檔未改。
