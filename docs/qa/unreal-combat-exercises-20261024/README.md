# 可重玩攻防演練驗收

範圍：GDD23 片1，固定法師 INT40／其餘1、135點、45秒的打斷恢復／逃生反擊／繞柱恢復。Free training、核心規則與既有 AI 策略保留。沒有正式成長、發獎或保存。

## 版本與結果

- base main：`cda8a040e3e31da5ab16fdd0524f018e3f57eb74`。
- `source-binding.json` 綁定本片10個變更 source/data 檔案；build06 成功，最終 DLL `0D6617EE2CB7A6EB07701649CE7F6687DE7F72ADB9E4B59AE604F206786ED222`。`delivery-binding.json`另核對55個native source/data與136個原始證據檔案。
- baseline01：原有 Rules／Training／AI 23成功、0失敗；原始 DLL 與命令在 launch receipt。
- automation01：上述回歸加5項演練測試，共28成功、0失敗。其後僅調整 HUD文字及驗收 harness 初始化／清理；判定器和純測試內容未再變更。
- web-build01：現有網頁資料一致性、TypeScript與Vite build成功，不能代替 Unreal 驗收。
- visible03及最終DLL的visible09：各以全新可見 Unreal 1280×720，`Runehaven.Scene.Exercises` 1成功、0失敗。1024×768縮放入口也有截圖。此為引擎派送按鍵及玩家共用地面點擊 handler 的 scripted 遊玩，不是自然 OS 鍵鼠。
- 舊功能的獨立程序回歸及最終交付讀回另列 `delivery.md`；未列成功前不算完成。

| 目標 | 可見實機事件 | 結果 |
|---|---|---|
| 打斷恢復 | 4020ms enemy Recover 被 interrupt 取消，同刻 player→enemy interrupted | PASS |
| 逃生反擊 | 640ms Shift真實距離收益399.772cm；2651ms Frost造成229傷害，距離與5000ms窗口合格 | PASS |
| 繞柱恢復 | 玩家經地面點擊實際移動超過100cm；720ms在LOS阻擋下開始Recover，2512ms仍遮蔽並回復150魔力 | PASS |
| 失敗與重玩 | 空斷不通過；F8保留INCOMPLETE；F3清除舊結果；暫停前後clock相同 | PASS |
| 配置與介面 | 演練拒絕F7/F10/局中F12；模式面板點擊不觸發移動；Free回合正常；兩解析度點擊正確 | PASS |

最終圖像／摘要／core／trace 均在 `visible09/exercise-*`，三個結果與上表相同。成功依核心事件及實際幾何，不依截圖檔名、按鍵或動畫。原生回歸不代表自然玩家主觀舒適度、人耳音效或FPS量測；三者本輪未驗，不宣稱PASS。引擎啟動log存在環境警告，automation的0warnings不代表完整引擎log零warning。

## 失敗保全與修正

1. build01 FAIL：新測試使用此引擎不存在的ApplicationContextMask，以及TSharedRef誤呼叫ToSharedRef。改用既有ClientContext與正確Serialize參數，build02成功；未更動測試期望。
2. visible01 FAIL：harness送Tab後同次Update立即Pause；FlushPressedKeys清掉未處理選取，之後Interrupt無目標。escape／cover完成，但整套仍FAIL。改為Resume後送Tab並在Interrupt前斷言實際選取。該輪 `interrupt-pass` 檔名是舊harness預設名稱，內容明確是INCOMPLETE，不能當成功證據；新輪改result命名。
3. visible02 FAIL：五個UI測試共用世界，MouseControls雖成功但點到新增模式面板、留下mode1；EscapeValue的F11因此被固定演練拒絕。Exercises再F12成mode2卻等待mode1的Recover，95秒phase9逾時；未到Shift操作。其失敗清理沒有回Free，後續MageStatus／V2繼續受污染。不是「四個功能都退化」的證據。
4. 獨立debugger核對 report／trace 與 `visible02/shared-world-evidence/ControlsMoving.png`，確認MouseControls結束前mode1。具體是哪個候選點擊座標仍未記錄，不作精確斷言。新Exercises用正常F12 handler建立／清理Free；各可見UI套件使用全新遊戲程序。combined suite仍記FAIL，不宣稱已修復整個共用世界測試架構。
5. visible04 單獨 EscapeValue FAIL：log 10:19:29.748記錄 `delta=400.000ms wall=423.994ms clock=300`，既有stall保護啟動；舊harness下一階段沒有Resume，F8／StartRound／control命令均被拒。獨立debugger確認鏈條；截圖是否導致停頓僅為時間相鄰推論。只改harness在blocked／short截圖前Pause、驗證clock凍結、正常Resume後核對舊局停止／新局clock0。沒有調高stall門檻或每tick自動Resume。
6. build05與visible05：EscapeValue獨立回歸PASS，真實收益400cm、資源830→680（成本150）。保留400ms停頓失敗；此修正不代表FPS問題消失或效能驗收PASS。
7. visible06的MageStatus亦因426.244ms stall被暫停，選取後顯示Paused而非Ready，記FAIL。對其Capture採用相同明確Pause／clock斷言／一次Resume流程；build06、visible07 PASS。visible08的V2迴避／招架與暫停回歸PASS。未修改產品stall保護或玩法公式。

## 獨立審查

`/root/unreal_delivery_review` 完成GDD23預審（終局時序P2修正後ACCEPT）、程式審查ACCEPT與文案／Tab時序增量ACCEPT；未參與實作。`/root/exercise_runtime_diagnosis` 唯讀核對第二輪污染並認可程序隔離與正常handler清理方向。最終來源／runtime／交付證據sign-off另記delivery。

## 配置與保留

主區AGENTS.md、交接.html、共享依賴及其他未追蹤QA均未納入。完整讀取兩份`.codex/config.toml`被自動核准審查拒絕，未改用其他方式讀取；本輪配置一致性未重新核實，沒有設定修改。本片沿用既有可用引擎及工具。
