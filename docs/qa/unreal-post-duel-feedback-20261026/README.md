# 戰後戰術摘要與配點回饋驗收

本任務於2026-10-26開始、2026-10-27續行。規格：[GDD26](../../gdd/26_post_duel_feedback_plan.md)。base `ea3951de6cfe93ae4f2244b3b8a5015b9c2ebf66`；分支 `feat/post-duel-feedback-20261026`。

## 當前狀態

- 規格獨立預審 ACCEPT；實作仍待最終獨立審查，不能將預審當作程式通過。
- baseline01：舊DLL `A1BB62CD9100B0A6481C8C82CBB29AEA0EDC21CA458ADF6DF1FBA48767534534`，14 tests PASS、failed/notRun=0。只支持修改前基線。
- 本輪Web242及tools52 PASS、Web build PASS；來源見各原始log。
- build01／02：compiler長等待中止，非PASS。保留原log、精確PID／建立時間／I/O及停止收據。獨立診斷未證實根因，沒有清cache或改全域配置。
- build03：單次 `-NoPCH`恢復實際編譯進展，但缺少明確include而FAIL。build04補兩個include後，再揭露兩項完整型別include缺失而FAIL；原log保留。
- build05：四個直接include經獨立checkpoint ACCEPT後，NoPCH正式編譯exit0、Result Succeeded。新DLL `35CF46875F9968EC80F2A853F4E1DC523DFB283BD979A0C4CB97BC9D6B8FC9CC`。只支持build，不代表runtime通過；原PCH與全域設定均保留。
- automation01：新DLL的6個Feedback原生測試（含場景終止fixture）全部PASS，failed/notRun/test warnings=0。
- visible01：Feedback操作suite 1/1 Success，兩局事件帳獨立重算PASS；但獨立看圖揭露F1撞到引擎wireframe，完整畫面gate REJECT，不能以suite綠燈宣稱畫面無問題。原始圖與log保留。
- 2026-10-27最新使用者要求「用mcp打開視窗於背景驗收, 不要啟動於前景」。此後不再啟動前景遊戲；Unreal MCP runtime_report逾時60秒，未證實bridge連線；ComputerUse輸入會自動activate，不用於本次背景輸入。Node MCP可直接啟動已安裝UE，GPU操作擬用RenderOffScreen背景離屏渲染；一般OS背景視窗仍未驗。
- build06／07：專案內精確移除預設F1 wireframe綁定，加初始非線框、局中拒絕、原生F1開啟／關閉dispatch後viewmode保持斷言；增量NoPCH build均exit0。最終DLL `E177E9A2FE7D4055539EB9A3A82D33335CCC93EB076989F9FD07A6040989B30A`。
- Node MCP regression01啟動exit1且無UE log，非PASS；修正引號及stdout保全後regression02揭露sandbox無法寫預設cache而exit3、尚未進入tests。兩次失敗原樣保留。
- 獨立診斷確認支援的每程序 `-ddc=InstalledNoZenLocalFallback -LocalDataCachePath=<task-local>` 可使用工作區內獨立cache；沒有改global／ACL／權限或停用可寫檢查。regression03 log讀回精確task-local路徑Writable，最終DLL的38/38原生PASS、exit0。
- background01：最終DLL的GPU Feedback 1/1 Success、exit0，D3D11_SM5／RTX4060Ti，五張正常森林材質截圖；F1衝突關閉，兩局raw帳及歷史獨立重算PASS，1280×720／1024×768已驗。獨立來源及此runtime gate ACCEPT。
- background02九流派及background03三演練：各1/1 Success、exit0，使用相同最終DLL與背景離屏GPU方式。九流派18份雙職業選擇、四次合法攻擊及三演練原始事件另由封存程序逐項稽核。
- 本提交為本機候選快照；最終封存／精確版本審查、同head CI、完整還原及merge須另外核對。遠端最終結果保存於本session `.local/post-duel-feedback-delivery-20261026`，不能將本機測試當成remote gate。

## 證據界線

新摘要是最多兩局的產品記憶體資料；本資料夾檔案由QA harness輸出，不是產品存檔功能。HUD只顯示已觀測效果、自己的資源與已凍結配點／公開設定，不讀敵人隱藏資源或CD。傷害事件可能包含overkill，不能稱為實扣HP。

依最新不啟動前景要求，透過Node MCP執行Unreal背景離屏GPU渲染，以原生InputKey及同一HUD點擊處理驗收；未建立一般OS遊戲視窗，未驗自然OS鍵鼠、人耳音訊或本片FPS。Unreal MCP bridge連線未證實。終止fixture直接控制模擬時間及合法排程，屬確定性adapter驗證，與GPU操作驗收分列。

## 獨立審查與修正紀錄

1. GDD26執行契約預審ACCEPT，重點為自身支付白名單、同步事件可見性、逐事件與總帳、fault不產生完整結果。
2. 初稿source review REJECT兩項P2：F1尚未dispatch便Pause截圖；比較鍵缺實際出生位置。已分phase等待並assert、加入雙方actualSpawn xyz及History反例。增量review確認兩項在來源層關閉。
3. 新terminal fixture review REJECT：120000ms的queued command會先被既有Ended guard擋下，不能當已執行致死。已改驗119999ms合法致死與120000ms timeout分開，並核對最後damage時間、不改scheduler；增量source checkpoint ACCEPT，實跑另列。
4. visible01獨立審查REJECT新F1與引擎預設wireframe衝突。專案DefaultInput.ini精確移除綁定、加入渲染守衛；build07／regression03／background01及五張正常材質圖獨立ACCEPT。原始wireframe圖及失敗紀錄不刪。
5. 獨立debugger確認Node MCP sandbox與原全域cache寫入前置條件不符，接受支援的task-local DDC修正，並獨立讀回Writable／38Success／exit0。

## 外部交付 Authorization Envelope

依使用者逐片實玩後正常合併主線的有效要求：Destination為private `monkey1sai/runehaven-ro`、base `main`、本片branch `feat/post-duel-feedback-20261026`。Purpose為GDD26正常PR交付與完整還原。Allowed operations是必要commit/push/LFS upload/create或update本片PR、讀CI／review／protection、條件全滿後正常squash merge及核對main；還原沿用明確核准 `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0` 的乾淨獨立clone。Data僅本片來源、規格與去秘密QA證據；Forbidden是公開切換、憑證讀出、global/permission改動、force/admin bypass、遠端刪除、部署、付費與正式獎勵／保存。Stop conditions是版本漂移、未解阻斷、未通過必要實玩／CI／review／restore，或真實新增授權／平台限制。

## 保留與授權

共享main、既有AGENTS.md／交接.html／依賴／未追蹤QA保留。配置內容讀取的既有拒絕未繞過，配置一致性不宣稱已重新驗證。還原目的地沿用明確核准的獨立clone；外部交付前另讀回乾淨狀態及精確head。正式成長、裝備、掉落、獎勵及保存不在本片。
