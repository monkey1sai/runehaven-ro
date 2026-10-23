# Unreal 林緣基底 — 本機驗收

2026-10-22。範圍依使用者「回到遊戲開發」及 `docs/gdd/13_unreal_forest_foundation.md`；這是第一個原生 Unreal 森林／移動切片，尚未移植雙職業戰鬥與六素質，也沒有正式獎勵或保存。

## 結果

| 主張 | 結果與證據 |
|---|---|
| UE5.8.4原生編譯 | PASS；`build-pass.txt`，MSVC14.44.35222、Windows SDK10.0.26100、.NET Framework4.8 SDK |
| 原創資產匯入 | PASS；`import-verification.json`、`import-editor-06.log`；9個FBX、173個來源instances |
| 尺度／軸向／旋轉 | PASS；100cm方塊；軸矩陣`[[1,0],[0,-1]]`最大誤差0.000122cm，次佳候選46.889cm；3種樹與2種岩石的非零旋轉實例world bounds核對通過 |
| 原生自動化 | PASS；`automation-04/index.json`，Directions與LiveTraversal共2項成功，0失敗、0略過、0測試warning |
| 實際移動 | PASS；畫面方向WASD、斜走正規化；含初始加速的0.6秒樣本，直走480.63cm/s、斜走480.59cm/s，設定最大速度500cm/s |
| 碰撞 | PASS；真實角色capsule sweep命中3種Oak、2種Rock與4側場界，不把打到其他物件計作目標成功；全部匯入UCX數量核對 |
| 鏡頭 | PASS；俯角55度、固定旋轉、當幀跟隨；100cm投影像素驗證32m為水平視寬 |
| 暫停／清鍵 | PASS（引擎事件）；LostFocus→停止速度與清鍵、ReceivedFocus保持暫停、Enter經輸入binding明確恢復、無舊按鍵漂移 |
| 流光／遮擋 | PASS；F2實際隱藏128個流光actors且不變更光照模式；樹冠遮擋計數及淡化截圖 |
| 渲染與記錄 | `render-final.png`、`canopy-final.png`；`playtest-04.log`未出現材質編譯失敗、Log Error、Fatal或非預期viewmode切換 |
| 60秒前景靜止場景 | 3601frames、平均16.67ms（60.0FPS）、p95 17.92ms，全部sample有焦點；1280×720、DX11、RTX4060Ti、60FPS上限與VSync。截圖完成後等2秒才取樣 |
| 獨立交付審查 | ACCEPT；兩項P2已修正並獨立關閉，40檔manifest重新計算一致；最終收據見`independent-review.md` |
| 使用者初次舒適度 | USER_CONFIRMED；可玩視窗開啟後，使用者回覆「目前舒服，可以沿用」，確認固定鏡頭與角色大小；不延伸為長時間舒適度或全部人工QA通過 |

## 證據界線

- 上述自動化是原生引擎內部輸入事件、實際渲染及可見遊戲視窗。使用者另已確認初次鏡頭舒適度；**完整真人按鍵清單、真實OS失焦／回焦、人耳音效及長時間舒適度仍未確認**。本環境未開放原生桌面控制，沒有以其他OS自動化繞過。
- 程序腳步音效已有事件觸發及音訊資產，不能據此聲稱喇叭實際聽得到。音效需使用者確認。
- 60秒是單一靜止森林的前景樣本，不是戰鬥、長時間壓力、不同解析度或其他裝置的效能保證。
- 畫面與角色是可玩原型，尚未達概念圖的最終美術品質。半透明排序是per-instance，未全面驗證所有樹木重疊情境。
- 使用官方C++及Python Editor Scripting；MCP stdio已安裝不代表Editor bridge已連通。本次未啟用尚未完成認證驗證的MCP橋接。
- 尚未打包Shipping版本、push、建立PR或合併；worktree有本次及前輪未提交成果，需保留，不能清理。主工作區AGENTS.md、交接.html與專案Codex配置雜湊已核對不變。

## 修正歷史

1. 缺少NetFxSDK使首次UBT停止；保存`build-baseline-missing-netfx.txt`。驗Microsoft Installer簽章後只加`Microsoft.Net.Component.4.8.SDK`；首次passive未提升回5007，正常UAC執行exit0，再編譯成功，未改ACL／重開機。
2. 依UE5.8本機標頭修正C++名稱遮蔽、TObjectPtr及automation API；保留初次source編譯記錄。
3. Python屬性讀法修正後發現commandlet不提供所需Editor subsystems；改官方完整Editor的`-ExecutePythonScript`，沒有停用匯入檢查。後續四輪完整Editor匯入均PASS。
4. 獨立review指出一幀鏡頭落後及忽略load_level失敗的重建風險；改後置camera更新及owner/map/load驗證。第一輪live測試因teleport尚未穩定就取camera基準失敗；移到0.5秒後取基準，保留0.1cm容差，後續通過。
5. 第二輪操作測試雖通過，畫面與記錄仍揭露F2觸發Unlit、流光接線缺失；精確移除F2 debug binding、驗材質連線，加入viewmode回歸。另以投影像素抓出MaintainY視寬差異，明確設定MaintainXFOV。
6. 實際畫面發現透明樹冠破面，啟用UE內建每instance三角面排序。最後重跑包含排序成本的60秒樣本；不能沿用排序前數字。

來源與生成UE資產SHA256見`source-manifest.json`。raw `.log` 為本機保留證據，可能被repo的log忽略規則排除；公開或遠端交付前另依授權整理，這裡不宣稱已完成遠端還原。
