# 反制窗口診斷：片2交付

## 結果與範圍

本片增加可追溯的反制後診斷、完整固定72局重現及可見Unreal代表情境，不增加v5，不修改Classic／v4策略、素質公式、技能成本或反應時間。正式成長、XP、裝備卡片、獎勵、掉落與保存仍未接合。基線為PR12合併main `6effceec24b9ea0c0f698c8f612a52f7f5ba2ddb`。

最終矩陣與歷史九欄（input、雙方issued、core、rng、training、attack、eligibility、finalPositions）逐case完全一致；同輸入probed／unprobed也一致。219個控制／打斷窗口分為198完整、21截尾：209有觀察到正傷害、8截尾未傷害、2完整窗未觀察到完整施法資格。82次成功shift另表，不把位移當控制，不加總重疊窗口的傷害或時長。

兩個完整空窗皆始於40900ms。打斷前179資源，支付100後79；學派鎖定、移動與不可見等限制依當時觀測分列。45892ms完成回能後，45900ms自身已可施法，但敵情仍不可見，完整admission為UNKNOWN。這不足以證明存在持續合法且被錯失的反擊機會，因此不強行修改AI。自身與完整資格各只記首個返回原因，100ms觀測與名義施法完成時間不能證明未來幾何或替代結果。

## 最終本機驗證

- `build05.txt`：Unreal Development Editor建置成功。DLL SHA-256 `ED5B96D9DB864A6BFFC53BEF1B8DBA685FB537F79ACBE24D35241BD9AB79CD0C`。
- `matrix02`：31個原生測試成功，含72局診斷、Rules／AI／Exercise／Comparison.Contracts／Geometry；0失敗／warning／notRun。最終報告在 `diagnosis-final-72`，manifest保存逐檔雜湊及72份完整壓縮case。
- `tool-tests.txt`：52工具測試PASS，包含本片7個診斷反例測試；`web-build.txt`成功。
- `visible03`：CounterWindows成功。玩家STR40劍士／對手INT40法師，其餘1，各spent=135；AI自行控制後2500ms計畫、2800ms執行Frost、4791ms造成229傷害；資源29時5800ms計畫、6100ms執行recover、7892ms恢復400。原300ms排程及技能／command／cast／effect索引完整相連。柱體遮蔽時公開DTO無敵人、admission為null，恢復視線後才取得新觀測。六組截圖／core／trace／probes保留。
- `visible04`：重用三演練、未完成／重玩／暫停與縮放入口回歸。`visible05`：重用劍士迴避／招架、自動攻擊及暫停切換回歸；最終結果以各index及delivery-binding為準。

這些是可見遊戲程序中的原生InputKey／既有操作路徑與真實NavMesh／LOS驗收；不是歷史FArena幾何的逐座標重播。自然OS滑鼠鍵盤、人耳喇叭輸出、本片FPS均NOT_RUN。敵方法力未顯示在目標HUD，29→429由core與probe支持，不冒稱畫面直接顯示。既有V2截圖沿用CaptureUntil，不宣稱每張另驗暫停凍結。主控逐張檢視最終截圖，獨立review另行核對原始資料。

## 失敗與保全

`build01`因測試區域變數遮蔽成員而編譯失敗，修正名稱後通過。新增cpp在build03增量建置未被發現，`visible01`無匹配測試，不算PASS；使用引擎官方支援的`-gather`重新發現，build04／05及visible02／03通過。所有舊收據／失敗log保留，未刪除cache或降低門檻。baseline01、matrix01、diagnosis-72、visible02是較早DLL的輔助證據，最終以matrix02與visible03／04／05的相同DLL為準。

## 遠端交付與環境

同head必要CI、精確還原與PR合併須分別讀回；本機PASS不代表已合併。使用既有明確核准的獨立clone `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0`，先確認乾淨，再fetch／detached checkout／LFS驗證；不使用alternates或reference cache。最終完整head收據與合併讀回保存在本session `.local/counter-window-delivery-20261025`。

共享main的AGENTS.md、交接.html及依賴保留；本session worktree有既有未追蹤QA、工具、引擎產物與任務收據，且本輪沒有破壞性清理授權，保留並由主控管理。先前config內容讀取拒絕未被繞過，有效配置一致性未重新核實；本片沒有更改配置或權限。待本片所有交付門檻完成，下一片才是九種同成本流派的遊戲內選擇與說明。
