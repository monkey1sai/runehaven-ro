# Unreal 場景戰鬥接合 3A

狀態：**本機功能及引擎scripted驗收完成，獨立技術審查ACCEPT，無剩餘阻斷問題。** strict FPS斷言保留FAIL，真人自然操作／人耳音效未驗；不能稱所有品質門檻全數PASS。開始日2026-10-22，後續執行跨至2026-10-23。

## 範圍與來源

使用者接受場景接合切片。沿用2A已核發profile與2B唯一戰鬥核心，新增森林訓練模式、兩職技能HUD、選敵、真實場景距離／LOS／位移查詢及事件回饋。固定出招對手不是戰術AI。未接v2迴避／招架、正式獎勵、保存；沒有push、PR、merge或外部寫入。

工作區 `D:\agyGame\.worktrees\combat-greybox-20261021`。規格見 `docs/gdd/17_unreal_scene_combat_3a.md`。本輪前控制來源12檔已逐檔核對並複製到 `baseline/`，原manifest為 `baseline/control-source-manifest.json`；不可再拿舊manifest核對已修改的場景整合檔而宣稱舊來源沒變。

## 實作及操作

- F4玩家／F5對手職業、F7同成本六素質模板、F3開始，戰中禁止改配點或重置補滿；F8結束後可重開。
- WASD／左鍵地面移動、右鍵環繞、滾輪縮放、Home重設；Tab／左鍵可見敵人選取。
- 依技能列按1–6、Q/E/R，X取消讀條、T普攻、F6固定對手出招。法師5打斷、E閃移；劍士4震懾、5集氣、6突進。
- 敵情須30m內且LOS成立；隱藏模型與公開資訊，保留碰撞。敵方只顯示公開HP比例、讀條及光環。
- Esc暫停／Enter繼續；超過250ms的執行停頓保留時間並安全暫停。初始化及恢復先建立新frame邊界，保留既有核心時鐘、資源／CD與fractional accumulator。

## 證據界線

可見Unreal程序透過引擎InputKey／Slate事件與實際碰撞、導航、核心執行；部分測試fixture調整站位／遮擋物，另有測試專用合法對手命令。沒有直接改HP以模擬死亡。這些是引擎scripted驗證，不是真人OS鍵鼠、自然操作、可聽音效或舒適度通過。聲音只核對播放請求；人耳音效仍待確認。

畫面擷取有同步readback成本，與無截圖的功能／60秒效能測試分開。擷取窗口若觸發安全暫停，另跨frame驗證完整核心snapshot不變後，以Enter恢復。執行中其他停頓不自動恢復、不降低250ms門檻。

## 失敗與修正記錄

| 證據 | 結果與歸因 |
|---|---|
| build-01.log | 編譯FAIL：UE TObjectPtr推導、導航context const及UHT不完整型別；已修正 |
| build-02/03/04.log | 編譯PASS；不代表場景驗收通過 |
| automation-01 / scene-01.log | TEST_FAILURE：測試迭代temporary JSON的陣列造成生命週期崩潰；已改保留snapshot |
| automation-02 | 1 PASS／1 FAIL，7斷言失敗；SceneOccluded.png證實4.1秒安全暫停後的連鎖，非7個已定位產品缺陷 |
| build-05.log | 新效能測試TSharedRef誤用ToSharedRef編譯FAIL；build-06已修正PASS |
| automation-03 | 1 PASS／2 FAIL；初始化舊Delta誤觸guard、截圖窗口停頓，以及另一次wall277ms未定位停頓 |
| 獨立診斷 | 接受初始化frame錨點／測試分離；無證據支持同步導航重建假設，保留導航查詢及guard並加入慢指令計時 |
| build-07.log | 編譯PASS，但-gather未發現新增AcceptanceTests.cpp；不可宣稱新增兩測試已編譯／執行 |
| automation-04 | 8 PASS／2 FAIL；兩項失敗為MouseControls舊fixture點入新準備面板，以及strict FPS邊界。其餘2A/2B四項、移動方向、LiveTraversal、場景Interaction／Selection通過 |
| build-08/09.log | -NoUBTMakefiles已實際編入AcceptanceTests；修正滑鼠fixture改點無HUD地面，保留真Slate輸入及原到達要求；編譯PASS |
| automation-05 | MouseControls／Terminal／Visuals 3/3 PASS。死亡由合法技能造成；位移障礙、960×540點擊與獨立畫面凍結回歸通過 |
| build-10 / automation-06 | 新局／終局清除held keys、旋轉與前次位移方向，並收小遮住對手頭的提示面板；Interaction／Terminal／Visuals 3/3 PASS |
| build-11 / automation-07 | 截圖複核發現恢復後仍殘留Frame stall文字；只於Resume成功且為暫停相關訊息時更新，保留終局與技能狀態；編譯PASS，Interaction／Visuals 2/2 PASS、0 errors/warnings/notRun |

獨立候選審查指出三P2：縮放HUD的舊固定禁點區、致命回饋與終局原因被吞／覆寫、缺持續攻防色環。三項皆已修正並有runtime回歸，最終提示文字回歸亦通過。

按受影響範圍綜合證據，12項唯一測試中11項功能／規則測試有PASS，Performance的一項strict FPS斷言保留FAIL；不是同一次執行12項全綠。Rules四項、方向／LiveTraversal／Selection使用automation04；MouseControls使用05；Terminal使用06；Interaction／Visuals使用07。未修改2A／2B核心，無新變更的檢查未重跑。

## 60秒戰鬥效能（原值保留）

`automation-04/ScenePerformance.json`：1920×1080，暖機10秒後3600 frames／60.00083700195秒，59.9991630097 FPS，p95=17.78170094ms，全程focus 3600/3600。

嚴格 `FPS >= 60` 斷言為 **FAIL**；p95≤20ms與完整60秒／focus通過。維持原 `t.MaxFPS=60`／`r.VSync=1`。獨立review將此單一斷言評為本機功能切片的非阻斷效能邊界：相對60Hz名義區間多0.837ms，對cap邊界與排程／取樣端點敏感；沒有證據說計時器不準。未降低assert、未加幀率上限、未關vsync，也不重跑挑最好數字。不得宣稱全套PASS或嚴格平均至少60已達標。

該效能樣本來自build07；後續只補測試、輸入生命週期清理、縮短HUD面板及恢復提示。最終build11未重新量測效能，不將先前樣本冒稱最終binary效能測定。

## 保全與交付界線

`preservation.json`共32項核對均一致：2A 10檔、2B 7檔、舊控制baseline副本12檔、主工作區3個保護檔。主／worktree Codex設定非註解有效行相同。本輪只修改既有session專屬worktree，未stage／commit／push，也未清理其他session的worktree或共享依賴。

`source-manifest.json`固定13檔候選，binary另由 `build-11-binaries.json`記錄。橘色BURST倒數在土色地面對比偏低為已知非阻斷視覺限制；三AI、v2招架、獎勵與保存屬後續未實作範圍。

最後重新執行既有 `tools/terrain/launch_unreal_forest.ps1` 開啟1280×720可見互動視窗（PID7852），未加任何測試自動操作。使用者實玩／人耳音效問題已提出，未收到回覆前保持NOT_RUN。

## 重現

工具鏈為 `D:\Epic Games\UE_5.8\UE_5.8`，`RunehavenEditor Win64 Development`，專案 `unreal/Runehaven/Runehaven.uproject`。新增C++檔後採 `-NoUBTMakefiles` 強制來源重發現；build保留 `-WaitMutex -NoHotReload -MaxParallelActions=4 -NoUBA -NoXGE`。

可見引擎執行參數：`/Game/Forest/Maps/ForestEdge -game -windowed -ResX=1920 -ResY=1080 -WinX=20 -WinY=20 -nosplash -nop4 -unattended -ExecCmds="Automation RunTests Runehaven" -TestExit="Automation Test Queue Empty"`。每次使用獨立 `ReportExportPath`／`ABSLOG`，JSON內各test state及errors才是判定依據，程序Exit=0不能代替測試PASS。

本輪未建立其他writer worktree。既有worktree仍承載未合併成果，應保留。
