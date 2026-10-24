# Runehaven — Unreal 林緣對練

原生 Unreal 林緣切片：WASD／左鍵尋路、右鍵環繞、滾輪縮放、碰撞、失焦暫停與可關閉的流光。
目前已接入劍士／法師技能、STR／AGI／VIT／INT／DEX／LUK 同成本流派、迴避／招架、三種戰術 AI、控制遞減／解控、打斷／假唱及資源回復。正式升級、裝備卡片、獎勵與保存尚未接入。

當前規格依序見 GDD17–22；最新切片入口為 `docs/qa/unreal-mage-escape-20261024/README.md`。歷史 QA 與原始資產 README 記錄的是當時階段，未完成文字不代表目前狀態。

技能列會顯示當下受阻原因，例如缺少目標、射程、視線、資源、移動或讀條；Ready表示目前可以施放，實際按鍵仍重新判定。預設AI維持Classic；開局前按F11可切換Escape v4 EXP，局中不能切換。v4沿用v3的掩體判定，並要求法師AI逃生至少增加200cm距離且保留一次主傷害資源；玩家手動技能不受此AI政策限制。歷史版本與固定對照結果完整保留，實驗版本不自動成為正式預設。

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

## 從已提交的 Content 建置

已驗環境：Unreal 5.8.4、MSVC 14.44.35222、Windows SDK 10.0.26100、.NET Framework 4.8 SDK。
`EngineAssociation` 固定5.8；本機 Epic 安裝位於 `D:\Epic Games\UE_5.8\UE_5.8`。

1. clone 後執行 `git lfs pull`，確認 `Content/Forest/Maps/ForestEdge.umap`、規則 Data Asset 與來源 fixtures 已還原；不能用 LFS pointer 當作可執行資產。
2. 使用該引擎的 `Build.bat RunehavenEditor Win64 Development -Project="<絕對路徑>\Runehaven.uproject" -WaitMutex` 建置，再以本目錄上方啟動器開啟遊戲。
3. 自動化以遊戲模式啟動：`-game -windowed -ResX=1280 -ResY=720 -ExecCmds="Automation RunTests Runehaven.Forest" -TestExit="Automation Test Queue Empty" -ReportExportPath="<新的報告路徑>"`。必須讀報告的 failed 數量；process exit 0 不能單獨代表測試通過。

已提交 Content 包含完成匯入的場景、材質與導航；一般建置不重新生成它們。原始 FBX、atlas、placement 與歷史生成腳本保留作來源。`import_unreal_forest.py`、`configure_unreal_controls.py`、`verify_forest_edge.py` 及非 `--check` 匯出器是原切片的一次性產製工具，含原 worktree owner／固定歷史 QA 輸出，**不要在目前 checkout 或新 clone 直接重跑**。重新生成需另立切片，先把輸出隔離到新目錄並保護既有 Content／凍結證據；本交付不宣稱這些工具已能跨 checkout 一鍵重生。

`.uasset`／`.umap` 使用 Git LFS；建置輸出、Saved、Intermediate、DDC不納入版本管理。
本次 QA、失敗歷史、來源雜湊與獨立審查見 `docs/qa/unreal-forest-foundation-20261022/`。
自動測試與引擎截圖不代表真人按鍵、實際喇叭輸出或不頭暈已驗收。

## 規則資料 2A（歷史移植入口）

`DuelRules.h/.cpp` 提供驗證後的規則目錄與不可變 profile 工廠，處理合法 Base20／Job10 裸裝配點、衍生數值、PvP 量值、traits 與兩職完整技能。後續 `DuelCombat`、`DuelAttack`、`DuelTraining`、`DuelBrain` 與 `DuelScene` 已接合時序、攻防、AI 及實際場景；下列命令只驗證最初的資料層。

1. 在 repo 執行 `node tools/unreal/export-rule-baseline.mjs --check`，比對既有 TS 生成的規則、fixtures 與來源 hash，不改寫歷史 QA。
2. `/Game/Rules/DA_DuelRules2A` 已隨 Content 提交。數值修改須回到來源並另建候選、驗證與匯入，不直接改凍結對照資料。
3. `-game -nullrhi -nosound -ExecCmds="Automation RunTests Runehaven.Rules" -TestExit="Automation Test Queue Empty" -ReportExportPath="<新的報告路徑>"` 執行純資料驗證。它不需要玩家輸入，不代表實玩。

滑鼠控制證據：`docs/qa/unreal-controls-20261022/`；規則資料證據：`docs/qa/unreal-rules-2a-20261022/`。
