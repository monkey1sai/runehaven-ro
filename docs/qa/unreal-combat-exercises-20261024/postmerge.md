# PR11 合併後核對

2026-10-25，PR11已正常squash合併至main，未使用admin／force／auto-merge，未刪分支。

- PR：https://github.com/monkey1sai/runehaven-ro/pull/11
- 最終head：`ad8ec7eabb7aaa7fbea983789b04c4d7ad5c7fd8`，獨立精確版本技術sign-off ACCEPT。
- 三項CI全部SUCCESS，run `40188036743`；原始讀回見 `remote-pr-final.json`。
- 同一核准clone完整還原PASS，3315 tracked／729LFS／2128raw／682808608bytes。獨立reviewer重算工作檔及全部自有LFS cache物件全符，clean／無reference與alternates／Git及LFS fsck PASS；收據 `remote-restore-final.json` SHA256 `cf5fd42e6cf09fb8a613e48fedb231be59cbf99e88c063f2b32c6bf347a8926a`。
- 合併前fresh gate：相同head/base、CLEAN/MERGEABLE、三CI SUCCESS、0未解threads／0 changes requested，private main實際protected=false。1則自動安全摘要綁定舊內容head，無findings；已讀取但未當成GitHub counted approval或最終head證明。初次preflight因尚未檢視的1則留言停止；讀取後完成核對，沒有略過留言。詳見 `premerge-final.json`。
- 合併時間：2026-10-25T11:19:25Z。merge commit及fetched origin/main：`ec7f467aa0f73d6cdba2191a13cf29fa2e1a42c5`，ancestor核對通過。
- 最終head與合併commit的tree均為 `f90a011885ad046a426d04d9379b6e531449f972`，內容一致。見 `merged-main.json`。
- 合併後GitHub自動觸發的main CI也已completed/success，head `ec7f467aa0f73d6cdba2191a13cf29fa2e1a42c5`、run [40188377831](https://github.com/monkey1sai/runehaven-ro/actions/runs/40188377831)。沒有另行重跑或改門檻。

## 範圍與保留

原始source/runtime證據、失敗紀錄、自然OS／人耳／FPS未驗限制保持；既有兩個moderate開發依賴告警未修復。最新合併不代表這些項目已通過。

使用者最新要求為合併後規劃下一片。主控沿用專屬worktree，從此main建立本機 `docs/counter-window-plan-20261025`，只整理[GDD24](../../gdd/24_counter_window_diagnosis_plan.md)與任務入口；沒有片2程式實作。這些合併後收據屬本機規劃文件，PR11合併時的tree不包含它們。

專屬worktree仍承載本次規劃及其他既有未追蹤QA／setup檔，完整還原目錄仍是核對證據，因此保留；目前沒有刪除這些目錄、其他worktree或本片遠端分支的授權。負責人為主控，未來清理須先完成所需交接與檔案保全、取得適用刪除授權並重查程序／dirty狀態。共享主checkout的AGENTS.md、交接.html及依賴保持原狀，沒有將本次合併冒稱本機main已同步。
