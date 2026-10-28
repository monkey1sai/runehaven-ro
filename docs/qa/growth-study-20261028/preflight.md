# GDD32 背景 MCP 前置驗證

日期：2026-10-28。目標：合法等級與六素質成長第一切片；XP、獎勵、保存不接。

## 版本與授權

專屬工作樹基準：688f6c138335b81eac884e051a58bc7fa9beb0e9。正式 host 管道唯讀核對 Git 身分與工作樹成功；未修改 safe.directory、ACL、擁有者。所有其他探索、文件編輯與測試經 Node MCP，子程序 windowsHide。沒有 push、PR、merge。

完整候選 spec RH-FOUNDATION-SPEC/0.3.1-draft 是 AUTHOR_CHECKED_DRAFT，owner PENDING、完整審查 NOT_RUN；本次採 GDD32 與獨立審查通過的切片計畫，不宣稱完整 spec 已核准。

## 來源核對

固定來源 e985006171d2eb320ee512a653f4c83aea3d81b6。

| 檔案 | SHA256 |
| --- | --- |
| pre-re/job_basepoints.yml | 847fd024efc195939fc1ee791e483e6aa797c5acd771988f6483524054713936 |
| pre-re/job_stats.yml | fbdec3205fa96c364f6f7fcced30fc0322d5f933878f88734e96bd89e01a3f76 |
| db/job_stats.yml | bc0003e28e6ff9c178fa44d2e09278b3ef7f442f863f846cde1cb3e64d96eba6 |

Base10/15/20 原始 HP/SP：劍士123/30、194/40、282/50；法師102/70、147/100、199/130。Job10 bonus：劍士 STR1 VIT1 DEX1；法師 INT1 DEX2。這些是固定 rAthena 來源資料證據，不是官方遊戲實測。

## 執行結果

- PASS：npm ci --ignore-scripts，exit0。
- PASS：node node_modules/vitest/vitest.mjs run --maxWorkers=2，16 files / 242 tests。日誌 .local/growth/baseline-web.log。這是既有基線，不是新切片測試。
- PASS：node --test tools/unreal-mcp/policy.test.mjs tools/unreal-mcp/source.test.mjs，6/6，包括命令白名單、原生失敗傳遞、環境變數篩選、port辨識、雜湊綁定與vendored來源。這是安全契約測試，不是引擎runtime通過。
- FAIL / ENVIRONMENT_FAILURE：node tools/unreal-mcp/build.mjs --editor D:/Epic Games/UE_5.8/UE_5.8/Engine/Binaries/Win64/UnrealEditor.exe，exit1。日誌 .local/growth/baseline-native-build.log。

原生建置尚未進入編譯，錯誤為 UnauthorizedAccessException: Access to the path is denied；stack：FileSystem.MoveFile → FileReference.Move → Log.BackupLogFile → UnrealBuildTool.Main。安裝引擎的 UnrealBuildTool.cs 在一般 log 參數處理前先備份 Trace.uba；EpicGames.Build/Unreal.cs 的 Windows UserSettingDirectory 使用 Environment.GetFolderPath(LocalApplicationData/CommonApplicationData)。尚未證明哪一條實際檔案路徑或哪一項 ACL 造成拒絕，不將推論寫成已驗根因。

## 尚缺與恢復條件

原生 baseline / 新功能實作 / 新功能單元與引擎驗收尚未完成。不得以 Web 或工具測試代替原生 PASS。保持背景 MCP，不使用前景 UI、假 Session 參數、引擎補丁或權限繞過。待確認受支援且獲授權的背景 MCP 建置執行環境後，先通過原生 baseline，再接續 GDD32。

獨立唯讀診斷：growth_plan_review 確認一般 -Log、-BackupLogFiles、-LogFileBackupCount 都在 trace 備份之後解析；-NoUBA 不控制此步驟。Windows special folder 唯讀結果為 C:/Users/IOT/AppData/Local，對應候選 Trace 路徑 C:/Users/IOT/AppData/Local/UnrealBuildTool/Trace.uba；失敗日誌沒有直接印出該完整路徑，仍不能斷言精確拒絕機制。恢復需受支援的背景 MCP 執行範圍，或使用者明確擴大 host 例外以執行本工作樹的背景建置；不能用既有 Git 唯讀授權代替。
