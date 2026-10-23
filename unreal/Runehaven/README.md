# Runehaven — Unreal 林緣對練

原生 Unreal 林緣切片：WASD／左鍵尋路、右鍵環繞、滾輪縮放、碰撞、失焦暫停與可關閉的流光。
目前已接入劍士／法師技能、STR／AGI／VIT／INT／DEX／LUK 同成本流派、迴避／招架、三種戰術 AI、控制遞減／解控、打斷／假唱及資源回復。正式升級、裝備卡片、獎勵與保存尚未接入。

當前規格依序見 GDD17–20；最新交付入口為 `docs/qa/unreal-baseline-delivery-20261023/README.md`。歷史 QA 與原始資產 README 記錄的是當時階段，未完成文字不代表目前狀態。

## 開啟遊戲

在本 worktree 執行：

```powershell
.\tools\terrain\launch_unreal_forest.ps1
```

啟動器預設使用這台電腦的 UE 5.8 安裝位置；另一台可用 `-EditorExe` 指定完整執行檔路徑。
它只開此 worktree 的原生遊戲視窗，不啟動 MCP bridge 或 Web server。
需要編輯場景時，直接用 UE 5.8 開啟 `Runehaven.uproject`。

| 操作 | 結果 |
|---|---|
| W / A / S / D | 依畫面方向移動；斜走不加速 |
| 滑鼠左鍵點地 | 尋路到目的地並繞障礙；WASD立即接管 |
| 按住滑鼠右鍵水平拖曳 | 以人物為中心360度環繞，保持55度俯角 |
| 滾輪 | 視寬16–48m，向上拉近、向下拉遠 |
| Home | 回復初始角度與32m視寬 |
| Esc | 暫停／繼續 |
| 視窗失焦 | 暫停並清除按鍵與移動速度 |
| Enter | 明確繼續；回到視窗本身不會自動恢復 |
| F2 | 開關道路兩側流光；不切換 Unreal 光照模式 |

鏡頭保留55度俯角、初始32m水平視寬，可手動旋轉與縮放；沒有鏡頭延遲、震動、景深或動態模糊。
樹幹、岩石與四側場界阻擋移動，遮住角色的樹冠會淡化。
角色、HUD和音效仍是功能原型，美術品質與真人舒適度需持續實玩確認。

## 重建

已驗環境：Unreal 5.8.4、MSVC 14.44.35222、Windows SDK 10.0.26100、.NET Framework 4.8 SDK。
`EngineAssociation` 固定5.8；本機 Epic 安裝位於 `D:\Epic Games\UE_5.8\UE_5.8`。

1. 使用該引擎的 `Build.bat RunehavenEditor Win64 Development -Project="<絕對路徑>\Runehaven.uproject" -WaitMutex` 建置。
2. 原始 FBX、atlas 與 placement 位於 repo 的 `assets_raw/terrain-study/forest-edge-20261022/`。
3. 使用完整 Editor 初始化後的 `-ExecutePythonScript="<repo>\tools\terrain\import_unreal_forest.py" -unattended -nop4 -nullrhi -nosound` 匯入；不要改用 `-run=pythonscript`，該模式缺少本工具需要的 Editor subsystems。
4. 匯入器只管理本 worktree 的 `Content/Forest`，並驗證專案、關卡owner及目前關卡身分。重建會取代該生成地圖；手工新增內容應放另一張關卡。
   匯入後用相同 Editor 入口執行 `tools/terrain/configure_unreal_controls.py`，建立導航範圍、同步建好網格並驗證中心可達後才保存；不能只新增空導航物件。
5. 自動化以遊戲模式啟動：`-game -windowed -ResX=1280 -ResY=720 -ExecCmds="Automation RunTests Runehaven.Forest" -TestExit="Automation Test Queue Empty" -ReportExportPath="<報告路徑>"`。必須讀報告的 failed 數量；process exit 0 不能單獨代表測試通過。

`.uasset`／`.umap` 使用 Git LFS；建置輸出、Saved、Intermediate、DDC不納入版本管理。
本次 QA、失敗歷史、來源雜湊與獨立審查見 `docs/qa/unreal-forest-foundation-20261022/`。
自動測試與引擎截圖不代表真人按鍵、實際喇叭輸出或不頭暈已驗收。

## 規則資料 2A（歷史移植入口）

`DuelRules.h/.cpp` 提供驗證後的規則目錄與不可變 profile 工廠，處理合法 Base20／Job10 裸裝配點、衍生數值、PvP 量值、traits 與兩職完整技能。後續 `DuelCombat`、`DuelAttack`、`DuelTraining`、`DuelBrain` 與 `DuelScene` 已接合時序、攻防、AI 及實際場景；下列命令只驗證最初的資料層。

1. 在 repo 執行 `node tools/unreal/export-rule-baseline.mjs`，從既有 TS 產生 `SourceData/catalog.json`、對照 fixtures 與來源 hash；`--check` 比對重現性而不改檔。
2. 建置後，以完整 Editor 的 `-ExecutePythonScript="<repo>\tools\unreal\import_rule_catalog.py" -unattended -nop4 -nullrhi -nosound` 產生 `/Game/Rules/DA_DuelRules2A`。資料資產是生成物，數值修改須回到來源並重新驗證。
3. `-game -nullrhi -nosound -ExecCmds="Automation RunTests Runehaven.Rules" -TestExit="Automation Test Queue Empty" -ReportExportPath="<報告路徑>"` 執行純資料驗證。它不需要玩家輸入，不代表實玩。

滑鼠控制證據：`docs/qa/unreal-controls-20261022/`；規則資料證據：`docs/qa/unreal-rules-2a-20261022/`。
