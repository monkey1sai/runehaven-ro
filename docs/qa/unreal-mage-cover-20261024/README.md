# 掩體遮蔽切片 A

由 PR8 已合併的 main `577c29f361d2750443d667df2e6510c75adde59d` 建立 `feat/mage-cover-20261024`，範圍依 GDD22 A。只讓法師回復選點依公開敵位和已知柱體預測遮蔽，失視或暴露後停止該次路線再回復；保留反應延遲與絕對期限。所有戰鬥公式、成本、六素質與正式升級／裝備卡片／獎勵保存邊界不變。

F11 在開局前切換 Classic／Cover v3 EXP；Classic 仍預設。v1／v2 資料及歷史實驗保留，v3 不是已批准的人類 PvP 平衡。WASD、左鍵移動、右鍵旋轉、滾輪縮放與技能資格 HUD 沿用。

## 驗證進度

- `build01.txt` 初版建置成功；`automation01/index.json` 23 項原生回歸成功，0 failed／notRun／test warnings。
- 獨立審查找出行進中失視後重新看見敵人可能重啟路線，已將 v3 取消狀態保留到回復並加回歸；`build02.txt` 成功。最新 AI／固定矩陣結果另以 `matrix01` 實際報告為準。
- 報表工具原來只綁定 caseId 與內部相等，未拒絕一致改錯的 seed／角色／配點。已補完整 canonical input、版本及精確列數檢查；`tools-tests02.txt` 42 項 PASS。145重複列原本仍會被檔案排他建立攔截，不能誇大成完整假 PASS。
- `web-build01.txt` 成功；沒有變更 Web 玩法。
- `matrix01/index.json`：最新9項AI回歸與固定144局，共10項Success、0 failed／notRun／test warnings。144重播全符，72歷史v2六區塊完全一致；1002筆v3掩體計畫獨立稽核PASS。148檔／144gzip與41來源hash已經獨立reviewer核對。
- `visible01/index.json`：可見 Unreal MouseControls／MageStatus／TacticalAI 三項 Success，0 failed／notRun／test warnings。實際繞柱停點 `(433.750,270.288,102)` 的引擎 LOS=false，合法回復成功；六場兩職業三風格對練皆v3，原生F11局中拒絕更換及局後切回Classic通過。
- `delivery-binding.json`：45來源／25份新鮮產物hash；純矩陣與可見UE的C++／資料／DLL完全相同。主控檢視實際cover-recover及法師保守對練截圖。測試透過原生 InputKey／同一合法 AI adapter，沒有冒稱自然OS鍵鼠。
- 最終本機獨立技術sign-off **ACCEPT**，見 `review.md`；同head CI／合併狀態仍以後續PR讀回為準。
- `remote-restore.json`：內容head `cadd7af4e4f07bc0cf2892321230fef5e8a83523` 由遠端完整clone至新路徑 `D:/agyGame/.local/mage-cover-restore-20261024-cadd7af`，2874 tracked clean；520 LFS＋1913原始bytes檔，共570819568 bytes全符，獨立LFS cache、無reference／alternates、fsck PASS。後續收據commit僅更新文件；提交前不自稱最終head遠端驗證。

|固定樣本指標|v2|v3|
|---|---:|---:|
|法師勝／敗|8／64|10／62|
|資源不足存活時間|47.07%|42.65%|
|回復開始／完成|233／146|202／128|
|回復遭打斷|67|45|
|成功位移次數／成本|97／14550|102／15300|

見 `comparison-144/report.md` 及完整analysis。兩版死亡時間不同，絕對事件次數不能單獨解讀為發生率；目前也未與Classic作同輪比較。v3未晉升為預設，不宣稱真人PvP平衡通過。

## 指標與限制

報表沿用精確事件帳的存活毫秒與資源不足時間、5秒反制傷害窗口，另列回復開始／完成／取消／敵方打斷、成功 shift 的 cast-launched 次數與實際固定成本。取消包含主動取消，不能全部當成打斷。每個 v3 掩體計畫由 perceivedAt 公開觀測獨立重算線段與柱體交點；預測合格不代表反應後敵位、導航沿途或15cm抵達容差內任意停點都安全。

可見引擎 scripted 與自然 OS 鍵鼠、人耳音效、新舒適度、FPS 分開。後四者沒有新增驗證時為 NOT_RUN。A 必須完成合併讀回後才可開始 B。

## 授權與保全

Destination：既有 private `monkey1sai/runehaven-ro`、任務分支、base main；Purpose：使用者逐片真實啟動驗收後合併。Allowed：本機編輯／測試／可見 Unreal、commit／push／PR／CI、獨立空 LFS cache 完整 clone、精確 head 正常 squash merge／fetch讀回。Data：本作程式與驗收證據。Forbidden：force/admin bypass、公開切換、刪除遠端、部署、付費、讀出憑證或全域權限修改。Stop：阻斷發現、必要驗證失敗、head/base漂移與實際平台限制。

主區 AGENTS.md／交接.html、共享依賴與配置、周邊未追蹤檔保留。有效專案設定相符，原始hash差異僅多兩個空白行。獨立審查紀錄見 `review.md`。
