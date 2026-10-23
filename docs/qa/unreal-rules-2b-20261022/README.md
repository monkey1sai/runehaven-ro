# Unreal 規則移植 2B — 戰鬥時序核心

本次依使用者「接下來做第二部分」與 [GDD16](../../gdd/16_unreal_rules_port_2b.md)，將既有 v1 PvP 規則移入 Unreal C++，接合已完成的 2A profile／技能工廠。這是純規則切片；場景尚未加入選敵、技能列或對手 AI。

## 候選與來源

- 唯一 writer：`D:/agyGame/.worktrees/combat-greybox-20261021`，分支 `codex/combat-greybox-20261021`，基底 HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`。本輪未 push／PR／merge。
- `DuelCombat.h/.cpp`：純 C++ 資源、GCD／個別CD／分類CD、施法取消、控制遞減、解控、打斷與學派鎖、攻防倍率、死亡、事件／快照核心。
- `FDuelV1Session`：只接工廠核發且與本次 catalog 重新計算一致的兩份 profile。檢查技能 owner 與敵我目標，使用精確技能白名單及舊 SixStatPolicy 的 LCG32-v1。seed=1；普攻未命中1骰、命中2骰、主動技能0骰。
- `tools/unreal/export-combat-baseline.mjs` 實際呼叫原 TS `PvpCombat`、`freezeProfile`、`duelKit` 與 `SixStatPolicy`，產生每一步預期。C++ 正式邏輯不載入 expected；`DuelCombatTests.cpp` 重新執行指令後比較完整輸出。
- `SourceData/combat-sources.json` 固定15份來源及 exporter SHA256，完整來源副本位於 `source/`。`source-manifest.json` 固定本輪7個候選檔案；證據manifest另行保存，不以Git HEAD代表未提交修改。

## 實際驗證

| 證據 | 結果與涵蓋 |
| --- | --- |
| TS baseline | `npm test -- tests/unit/pvpCore.test.ts tests/unit/pvpClock.test.ts tests/unit/pvpProfiles.test.ts tests/unit/pvpMapping.test.ts tests/unit/sixStatPvp.test.ts tests/unit/duel.test.ts --maxWorkers=2`；6檔141 tests PASS，2026-10-22 21:23:37啟動，4.83秒。原執行輸出在本次工具記錄；既有TS未修改。 |
| Oracle產生及`--check` | 65情境、1578步、39非法config，15來源；重新執行輸出完全相同。Node EnvHttpProxyAgent experimental warning為工具警告。 |
| `build-01.log` | 成功；包含C4701可能未初始化警告，已顯式初始化解析輸出變數。 |
| `build-02.log` | 初始化修正後成功，無該警告；尚未包含獨立審查的catalog相容性修正。 |
| `build-03.log` | 最終修正建置成功，UE5.8.4／MSVC14.44.35222／Windows SDK10.0.26100；無C++編譯警告。 |
| `automation-01/index.json` | 初次4/4 PASS，4.981秒。 |
| `automation-02/index.json` | 最終4/4 PASS，0 errors、0 warnings、0 notRun，5.180秒。 |

四項引擎測試為 `CatalogReject`、`CombatGuards`、`CombatParity`、`ProfileParity`。2A回歸仍為187份接受、42份拒絕，包含生成Data Asset與catalog一致。2B逐步比對命令result／error、完整snapshot、無events的snapshot、增量events、eventCount、完整eligibility查詢序列及RNG state/counter；數值精確比較，不用epsilon隱藏差異，陣列順序與欄位缺省/null也核對。

情境包含兩職業×兩對手職業×六種流派、假唱與空斷、多學派鎖、launch資源與LOS失敗、移動取消、GCD token與off-GCD、categoryCD、DR 14999／15000／15001ms、同來源刷新／跨來源exclusive／免疫保留現有光環／奇數毫秒截斷、光環到期先於同刻命中、同刻死亡的actor順序、後續效果中止、小數恢復與上限、合法prototype名稱key及傷害round邊界。

額外C++護欄實際執行：NaN／Infinity／負值／小數時間與cursor不改狀態；DTO隔離；從相同起點重播25步的狀態與RNG相同；fault後禁止續行；profile未核發／actor交換／玩家或敵人各自跨catalog拒絕。catalog變異測試分別修改defenseScale及兩職基礎HP，同版本同資料成功，混用拒絕且回傳 `Profile catalog mismatch`。

## 獨立審查與修正

預審由未參與實作的唯讀 `unreal_forest_review` 完成，ACCEPT並要求逐次資格查詢、精確量值、舊RNG消耗、owner／白名單與snapshot隔離。

候選初審 REJECT：工廠核發只證明profile有效，原接合未確認其衍生值與本次catalog相容，可能混用兩份數值表。已使用本次rule book從job/stats與預期actor重新核發，完整語義比對profile／traits／資源／技能後才接合。保留2A原檔不變；新增回歸並通過build-03及automation-02。最終重審結果由 `review.md` 記錄。

## 界線與下一步

採 `-game -nullrhi -nosound -unattended` 執行引擎測試；它證明編譯後C++規則行為，不是可見遊戲操作、音效或舒適度驗收。滑鼠控制12檔及2A10檔manifest均重新核對無漂移；根工作區AGENTS／交接／Codex配置hash保持。沒有使用Chrome恢復額度或啟用未認證的MCP bridge。

C++介面刻意要求optional boolean為JSON布林，eligibility空字串表示通過；非法策略結果／非有限傷害乘積以fault停止，保存已發生狀態供診斷，不模擬JS例外被捕捉後任意續行。profile檢查是完整結果相容性，不是檔案身分簽章。這些差異在GDD明示，不能概括為任意JS動態輸入完全相容。

下一切片才將角色／場景與核心接合：滑鼠或Tab選敵、技能列與讀條、距離／LOS／移動取消、攻防回饋，再逐步加入對手AI與v2攻防。正式獎勵、持久保存仍排除。現有worktree含未合併成果，保留續接，不清理或回退。

## 重現入口

先以專案的UE5.8 `UnrealBuildTool.dll RunehavenEditor Win64 Development -Project=<此worktree的Runehaven.uproject> -gather -WaitMutex -NoHotReload -MaxParallelActions=4 -NoUBA -NoXGE` 編譯；同工具鏈路徑記在build log。

再以 `UnrealEditor.exe <project> -game -nullrhi -nosound -nosplash -nop4 -unattended -ExecCmds="Automation RunTests Runehaven.Rules" -TestExit="Automation Test Queue Empty" -ReportExportPath=<新報告目錄> -ABSLOG=<新log>` 執行。檢查報告每項state與error／warning，不以程序exit=0單獨判定。TS匯出重現用 `node tools/unreal/export-combat-baseline.mjs --check`；只驗證，不覆寫資料。
