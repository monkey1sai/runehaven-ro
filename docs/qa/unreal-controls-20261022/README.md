# Unreal 滑鼠操作驗收 — 2026-10-22

候選位於 `codex/combat-greybox-20261021` 專屬 worktree，基底 HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`。規格：[14_unreal_mouse_controls.md](../../gdd/14_unreal_mouse_controls.md)。未提交來源與地圖由本目錄 manifest 定位；舊森林 QA 保留為歷史版本。

## 行為與證據

- WASD 保留畫面方向／等速；左鍵點地走完整導航路徑，WASD 立即取消路徑。拒絕 HUD、畫面外、牆外、過大投影落差及不完整路徑；卡住會停止。
- 按住右鍵水平拖曳可環繞 360°，俯角仍為 55°；滾輪視寬 16–48m，初始 32m，Home 還原。
- 暫停／失焦清除移動、路徑與旋轉；回焦不自行恢復。HUD 顯示控制、導航狀態與目的地標記。
- `build-final.txt`：UE 5.8.4、MSVC 14.44.35222、Windows SDK 10.0.26100，build PASS。
- `navigation-editor-05.log`、`navigation-setup.json`：正常等待引擎載入鎖解除，原生 Build 完成後保存。40cm／180cm 導航尺寸與角色一致。生成成功不冒充遊戲尋路驗證。
- `automation-05/index.json`：MouseControls 1/1 PASS，8.31 秒。新遊戲重新載入保存地圖後有 171 個導航 polygon；不由測試偷偷補建。
- `automation-06/index.json`、`playtest-06.log`：Directions、LiveTraversal、MouseControls **3/3 PASS**，總 76.39 秒。包含引擎 Slate 左鍵輸入、實際 capsule 繞樹、旋轉後 WASD、縮放投影、Home、暫停與失焦。
- 完整回歸：直走與斜走皆約 480.56cm/s（包含起停），5 種障礙與 4 面邊界、128 個流光物件通過。1280×720 原生渲染、60 秒前景靜止取樣 3600 幀，平均 60.0FPS、p95 17.42ms；這不是戰鬥負載或完整 1080p 對練效能驗收。
- `close.png`／`wide.png`／`moving.png`：由引擎在分開的穩定影格擷取；實際檢視確認近遠差異、控制提示與目的地標記。
- `test_unreal_controls_callback.py`：使用 UE 內附 Python 執行 4 項單元測試，涵蓋建置／儲存重入、等待鎖、查詢／儲存失敗與報告寫入失敗的清理，4/4 PASS。

## 失敗與修復保全

01 發現導航尺寸及 MouseX FOV 縮放錯誤；02–04 揭露新 Recast 資料未完成建置就存檔。獨立審查另指出原 CaptureDuringRightMouseDown 會讓未捕捉狀態的左鍵 Press 不經遊戲控制器，已改成 CaptureDuringMouseDown 並以 Slate 路徑測試。

navigation-editor-03 被原生 AsyncLoadLock 擋下；04 在保存地圖時 callback 重入，產生矛盾 PASS／FAIL。原混合報告完整保留為 `navigation-attempt-04.json`。05 以一次性 guard 及 Build 前 unregister 修正，沒有解除引擎鎖、放寬導航尺寸或刪除錯誤來通過。

## 證據界線

目前提供可見 Unreal 視窗中的引擎輸入／實際場景驗證。宿主沒有原生 OS 滑鼠工具；Slate 測試沒有處理平台回傳的捕捉 reply，不能宣稱真實 Windows 滑鼠捕捉、使用者新增旋轉舒適度或人耳音效已驗。使用者先前的「目前舒服，可以沿用」只支持原固定鏡頭基線。正式獎勵與保存未接。

獨立審查與使用者追加回饋另列，不以此 builder 文件自證 ACCEPT。
