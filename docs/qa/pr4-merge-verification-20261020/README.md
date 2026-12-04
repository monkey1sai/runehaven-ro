# PR #4 合併與還原驗證（2026-10-20）

歷史驗收紀錄。2026-12-04 從 Git 重新核對合併提交、tree 及祖先關係。CI、還原與反證結果來自 2026-10-20，適用於當時的 v0.2.2 規格和參考模型。[PR #4](https://github.com/monkey1sai/runehaven-ro/pull/4) · [v0.2.2 規格](../../specs/three-foundation-v2/SPEC.md)

- 合併時間 `2026-10-20T08:12:00Z`。合併提交為 `248031de62c35cafa3611e9de612903ae9e2b3be`，tree 為 `11ee5664b3037fce39bc7d6f305d0243b90387fa`。
- 合併後的 Linux、Windows 建置及資料重現檢查均通過。乾淨的獨立遠端 clone 核對了 124 個交付檔案與 3 份共 5,147,205 bytes 的 LFS 資產。[Actions run 39391679069](https://github.com/monkey1sai/runehaven-ro/actions/runs/39391679069)
- 參考模型正例為 15/15。改用 v0.2.1 舊模型後，唯一失敗是 GD-T1。當角色狀態為 active、無戰鬥或施法、仍有待持久化批次時，舊模型允許換裝，修正版拒絕。批次完成後，修正版允許換裝。[參考模型與原測例](../../specs/three-foundation-v2/validate-spec-checks.mjs)
- 封存還原正例確認了 199 個檔案、總計 6,407,408 bytes。將還原副本的 `candidate/src/systems/pvp/profiles.ts` 改動一個位元組並保留原長度後，驗證器指出該路徑的 SHA-256 不符。[封存驗證器](../m0-portable-20261020/verify-restored.mjs)

參考模型與封存測試的結果適用於對應輸入。遊戲整合、實際資料庫的耐久性與玩家操作為當時尚未執行的驗收。
