# 執行失敗與恢復紀錄

## 可見測試未被編入

- `automation-02`／`engine-02.log`：`No automation tests matched 'Runehaven.Scene.LongDuels'`，零測試執行。程序退出0不能代表驗收成功，狀態記NOT_RUN。
- `build-01.log` 雖成功，但 Adaptive Build 及 compile action 未列新增 `DuelSceneLongTests.cpp`，既有 Makefile.bin 時間仍為此前建置。離線比較修改在既有TU，確實編譯且396局實際運行，因此不影響其證據。
- 本機UE5.8 BuildConfiguration文件宣告 `-gather`／`-NoUBTMakefiles` 可重新收集；此次命令已包含兩者但未達目的。本機 BuildMode.cs 的非preload分支仍呼叫LoadMakefile；此為來源支持的可能機制，沒有宣稱驗證所有UE版本的根因。
- 使用引擎支援的 `Build.bat -ProjectFiles -Project=<此worktree的uproject> -game -engine`，`project-files-01.log`成功；未刪除快取、修改引擎或共享依賴。後續 `build-02.log` 明確列入新TU，證明收集問題已修復。

## 新測試編譯錯誤

- 新TU首次真正編譯時，build02發現 `error C2039: 'ToSharedRef'`；`auto O=MakeShared<FJsonObject>()` 已是TSharedRef，不能再呼叫ToSharedRef。這是測試程式錯誤，非遊戲規則失敗。
- 改為直接 `FJsonSerializer::Serialize(O, ...)`；build03成功編譯此TU並連結新DLL。兩份失敗紀錄皆保留，不改成PASS。
- 同次完成獨立review建議：敵方AI啟用斷言、截圖期間clock凍結、Resume成功。這些是驗收補強，核心／AI政策未變。

## 證據版本界線

離線396局使用build01 DLL及49檔 `source-baseline`；完整403項封存manifest為A63468DA0A81D2FCE7759200387F4EBE313EA240819A122344E77F5650528BF9，已獨立重算核對。可見automation03使用build03 DLL及50檔 `source-visible`，兩者各自保全，不能把新DLL說成先前396局使用的同一binary。

automation01為兩項Success、0errors，另有33個 `LogHttp: HTTP request timed out after 3.00 seconds URL=https://www.google.com/generate_204` warning，皆如實保留；不宣稱整份引擎log零warning。此類背景連線警告沒有更改本機離線輸入或對局結果。
