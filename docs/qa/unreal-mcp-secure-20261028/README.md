# Unreal MCP 可重複安全橋接驗收（2026-10-28）

本片只將已安裝 MCP server／Editor 插件接成可重複的受限本機會話；背景實機驗收，不搶前景、不改現有遊戲視窗。正式獎勵、保存、遊戲公式與 AI 策略均未改動。基準 main `0390d70dfe47a112bd68148d96e14fc4b5ce5dd6`。

## 來源與版本

採用插件來源 0.5.30（145 檔）及 MIT LICENSE，恰五個最小修補，逐檔上游／本地 LF 雜湊見 `tools/unreal-mcp/source-manifest.json`。Server 0.5.30／SDK 1.32.1／ws 8.22.0，僅相依 body-parser 升級 2.4.0；runtime lock 與 tree digest 均固定。上游已安裝版本發現 GHSA-27r3-jxmh-p828，修補後獨立 runtime `npm audit --audit-level=high` 為 0 漏洞；未變更舊共用安裝。

UE5.8 Editor 原生 UBT foreign-plugin build SUCCESS，已綁定遊戲／插件來源與實際兩個 DLL。首輪完整編譯 PCG data symbol delay-load LNK1194 的失敗留存，改用既有 optional conditional module 後成功；本輪重複建置為 up-to-date SUCCESS。來源與 DLL hashes 在 `build.json`，啟動前重新核對，非僅檔案存在檢查。

## 實際操作

所有會話使用 `RenderOffScreen`／`unattended`／process-local 背景節流覆寫，只對自己的 `127.0.0.1:18943` 與直接子程序 PID 連線；未操作前景或自然 OS 輸入。原 standalone PID 55016 在驗收後仍存活；本次測試 Editor 與 MCP child 均退出。

| 證據 | 操作／結果 |
|---|---|
| missing | 新會話未帶 capability，原生明確 disabled、無監聽；close 所屬程序消失 |
| session-a | start，三種 auth 拒絕，policy 五種拒絕，play；M 法師 Mixed A／control，F3 開局、Tab 目標、One 寒冰，Two／Six／Three／Five／One 合法按鍵送入 PIE；畫面顯示 cast／資源與生命變化，最後 Defeated／ROUND FINISHED；stop、audit、close |
| session-b | 全新 token／兩新程序，再做 auth／policy／play；M、B、G 選 Mixed B／reserve，F3、Tab、Two；後續 Six／Five／F1／G 操作，完整對練後 F1、G 顯示 KEY EXCHANGES／OBSERVED EVENTS；stop、audit、close |
| lifecycle-check.json | foreign loopback owner 被保留，start 拒絕；另啟動自有 Editor 800ms 後同時 cancel／close，start 拒絕、兩次 close 結果一致，程序／port 消失；原遊戲存活 |

每個 key 的回應皆 `success=true`、`routedToPIE=true`；原生遊戲是否接受技能仍依當時資源、GCD、距離、視線、控制／學派狀態結算，不因 key injection 就宣稱技能命中或策略平衡。此片驗證橋接可操作及可回收，沒有宣稱對練勝利、戰鬥平衡或新 AI 能力。

Auth：無 hello 為 HANDSHAKE_REQUIRED；缺／錯 capability 為 INVALID_CAPABILITY_TOKEN。Policy：Python、reflection、subAction、多餘欄位為 ACTION_DENIED；PIE 未啟動的按鍵為 INPUT_DENIED。CLI 原生 success envelope 驗證、未知命令／欄位／鍵值／截圖路徑與環境白名單另有單測。

兩完整會話 Editor log 的 Error／Fatal／Unhandled Exception／Ensure 計數皆 0。最後 token 掃描：session-a 38 檔、session-b 36 檔、取消會話 30 檔，matches 0／skipped 0。掃描僅涵蓋本次目錄及專案 Config、Saved/Config、Saved/Logs、Saved/Temp，不是整機秘密掃描。

## 失敗與邊界

未帶 token 首次測試已正常清掉 Editor，但 CLI 的 TTY stdin 保持開啟；已在 finally 銷毀 stdin，後續兩次完整會話 `close` 均正常 exit 0。UBT helper 初版 engine 相對層級錯誤，未啟動 UBT；修正成 Engine 目錄後 SUCCESS。這些失敗及前輪認證 readiness／背景 3FPS stall 的日誌保存在外部交付備份；未放寬遊戲 250ms stall 保護。

六項新增工具測試、既有工具合計 77／77，Web 242／242 及 Web build PASS。獨立安全 reviewer 對來源 pre-runtime ACCEPT；最終精確候選 review、同 head 三 CI、獨立完整 Git/LFS 還原與正常 merge／清理在提交時仍待交付流程完成，最終收據寫入 repo 外部 `.local/unreal-mcp-delivery-20261028`。

自然 OS WASD／滑鼠、人耳音訊、FPS 與使用者主觀舒適度 NOT_RUN。背景圖片不能代替上述項目。相同使用者惡意程序、驗證後程式被替換、SIGKILL／斷電不在完整隔離保證內；實際遠端保護 API 403（私有 repo 方案限制）只記 UNVERIFIED，不改公開性或 bypass。
