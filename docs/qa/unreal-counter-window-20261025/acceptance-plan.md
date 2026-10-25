# 片2可見引擎驗收輸入與預期

測試前固定；本片只增加診斷，不修改Classic／v4策略或既有演練。引擎使用本session專屬worktree的ForestEdge、1280×720可見遊戲視窗，每套UI測試各自新程序。依GDD24分開離線比較幾何與真實UE NavMesh／LOS，不能宣稱逐座標重播歷史FArena。

1. `Runehaven.Scene.CounterWindows`：玩家STR40劍士、AI對手INT40法師，其餘1、各135點，v4 aggressive反應300ms。固定正常800cm出生距離，由AI自行選擇控制及後續主攻，要求五秒內合法正傷害與原deadline／command／core證據。新局AI先不啟用，腳本以guard→shift→burst→interrupt→control→fire→frost依合法資格支出資源，兩主攻皆資源不足後才開v4；要求實際AI選擇回能相關pending、原300ms反應及回能完成事件。第三局柱體兩側位置(100,100)/(600,100)，要求AI公開DTO不可見、完整admission UNKNOWN；恢復(0,-300)/(0,500)後要求新觀測可見。這是歷史空窗的同種機制可見重現，不冒稱FArena座標完全同局重播。預期六張圖與各自core／trace／probe；AI觀測hook只複製，不執行命令。
2. `Runehaven.Scene.Exercises`：重用上一片已驗的固定INT40法師演練輸入及正常模式、F3／Tab／5／E／1／6與地面點擊。成功打斷真實回能、成功逃生後主攻傷害、實際柱體遮蔽回能三演練皆由合法核心事件及實際空間結果判定。包括空打斷不算成功、未完成／重玩、暫停時鐘、縮放HUD入口回歸。這是「有反制且實際造成後續效果」的正向機制驗收，不以腳本演練PASS代替AI策略優劣。
3. `Runehaven.Scene.V2`：既有劍士雙方對練、迴避／招架、自動攻擊切換與暫停一致性回歸；法師操作由前兩套實際情境覆蓋。

新CounterWindows截圖先明確Pause，核對時鐘凍結，再一次Resume；維持正常stall／focus保護。既有Exercises在結束／入口狀態截圖，另驗暫停時鐘；既有V2保留原CaptureUntil截圖流程及暫停切換檢查，不冒稱它的每張圖另驗凍結。原生引擎InputKey與共用螢幕點擊路徑屬scripted實玩；自然OS輸入、人耳音訊與本片FPS均獨立列NOT_RUN，不用它們的缺口偽稱失敗或通過。每張圖由主控實際開啟檢視，保留失敗receipt，不改原預期。
