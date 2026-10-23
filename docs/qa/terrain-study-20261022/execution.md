# 原創林緣小樣執行證據

## 前置與規格
- Blender 5.2.2 LTS，build hash d13f752e3b9c，本機 `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe --version` 已實際執行。
- Unreal MCP inspect runtime_report 一次唯讀呼叫 60 秒逾時；本次 baseline 失敗，沒有維修／重啟／調整 bridge。引擎與 uproject 仍待定位。
- `/root/unreal_duel_preplan` 唯讀檢查 GDD12 與來源報告，設計 ACCEPT；要求候選明記座標系、連續通道寬度與引擎驗證界線。

## 地形初始檢查
- 2026-10-22：第一次 Blender 建立場景於匯出前被必要斷言攔下：`AssertionError: ('Road corridor narrower than 3m', 1.3372468652277785)`。沒有輸出最終 blend／FBX／render；該結果為 FAIL，不以 Blender 的預設 exit_code=0 誤報成功。
- 原因：道路彎向西側，(-5,-12) 岩石的保守碰撞外接圓侵入 1.5m 道路半徑。第一輪修正只將該岩石移到 (-6.5,-12)，不降低通行門檻。後續指令加入 `--python-exit-code 1`，確保 Python 失敗回傳非零。
- Blender extensions cache 在全域 AppData 寫入遭 sandbox 拒絕；未修改 ACL、全域設定或重試提權。這是非必要快取訊息，不能歸為遊戲執行成功或失敗的依據。

## 獨立程序檢查
- 首次 round-trip 前置檢查 FAIL：讀入 blend 後碰撞 collection 在 viewport 隱藏，Blender 未評估其 matrix_world，讀到 identity；不是碰撞數值已驗證錯誤。唯讀診斷同時印出正確 location／scale 與 identity matrix，`view_layer.update()` 單獨無效。
- 第一輪修正：只在暫時驗證程序將 collections 設為可見再更新 dependency graph，檢查實際頂點；不存回母檔、不降低距離容差。後續結果見 validation.json。

後續驗收結果見此目錄其他檔案及小樣 `generated/geometry-checks.json`；Unreal runtime 必須另驗。

## 比例標尺補正
主控視覺自查發現 QA 標尺原本頂端1.8m、底端0.2m，實際幾何高1.6m。修正底端至地面0m，並在建置與獨立驗證同時量測實際 bounds；不涉及正式模組或戰鬥角色。修正前 script／validation 存在 inputs/，重新產生母檔／渲染並重跑必要驗證後再取得有界獨立複核。
