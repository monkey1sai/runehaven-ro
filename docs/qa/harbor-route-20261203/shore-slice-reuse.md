# 第一切片沿用的既有港口場景

切片模型驗收以 `95bb16090c4ce4257cf4a1aca03ebb03a6db372b` 的城門、堤道及地標為場景基線。三個 GLB 和對應的 Blender 母檔自 `2de47dd` 起在 Git 中保持相同內容。下表數值來自 LFS 實體，三角面以 GLB 各圖元的索引數除以三後加總。

| 正式資產 ID | GLB 與 Blender 母檔 | GLB bytes | 三角面 | GLB SHA-256 | Blender SHA-256 |
| --- | --- | ---: | ---: | --- | --- |
| `harbor-courtyard` | `stage.glb`、`stage.blend` | 3,533,964 | 44,886 | `8b9c3504c61359763eb5b7583482efb26bad70819a231730f428582758371481` | `be0c0703967db57d379beb4c2de83ba44c1fb1477130ca0d9fb98d75d61d5381` |
| `harbor-causeway` | `route-land.glb`、`route-land.blend` | 4,141,176 | 69,181 | `50a008d6e649fe6afaa3e6c14e1e4230d27a33b99997626d5950b142548e4a43` | `fe1a9a65cb737074c240ffcb50c35af71926cff4dd57d4781098affeffe4902c` |
| `harbor-road-landmarks` | `route-landmarks.glb`、`route-landmarks.blend` | 1,832,884 | 16,248 | `95e639ef0bf205750a920287783f6bad61a2067b6687835b33dd3deda7f9a2bd` | `86165eaac9f0b4092956444b927f22fe6388f611466a3b67cd75617f3e8a464c` |

依資產管線範圍，新製或替換的建築獨立模組及地形地塊才以 12,000 三角面及 3 MiB 檢查。這三份沿用現有正式載入單元。對三包整檔套用 `architecture` 診斷時，前兩包超過 3 MiB，第三包超過 12,000 面。若後續替換或獨立載入其中的物件，按該次輸出的模組驗證完整預算。現有場景仍須與切片候選一起通過實際遊玩鏡頭的對照及整場效能量測。[正式資產管線](../../art_bible/3d_asset_pipeline.md) · [資產註冊](../../../src/data/world/harbor-assets.ts)

切片試演沿用港口入口載入的三包、現有 Node 命名與場景位置。點地以 `Ground`、`Road_` 等網格名稱選取位置，角色通行沿用現有道路邊界和障礙判定。三包中，城門練習庭的鋪面和石牆在 `stage.glb`，橋面與欄杆在 `route-land.glb`，磨坊、城門塔與渡船在 `route-landmarks.glb`。[港口場景](../../../src/scenes/harbor/scene.ts) · [道路判定](../../../src/scenes/harbor/route-navigation.ts)

## 水車輪軸與同鏡位取證

Blender 5.2.2 背景檢查確認 `Route_Mill → Mill_Wheel → Mill_Paddles`，輪軸 `Mill_Wheel` 是 Empty，定位為 Blender 公尺座標 `(6.38, 37.35, 1.62)`，槳葉網格相對輪心為 `(-0.285, 0, 0)`。匯出的 glTF 輪軸定位為 `(6.38, 1.62, -37.35)`，父子關係相同。GLB 沒有關鍵幀軌道。Babylon 正式入口在畫面更新時讓 `Mill_Wheel` 繞本地 X 軸以每秒 0.52 弧度旋轉。[港口場景](../../../src/scenes/harbor/scene.ts)

在獨立 QA 存檔從練習庭沿橋面與堤道進磨坊。依舊圖固定遊戲鏡位，截取八輻輪與磨坊牆同時入鏡的側視，相隔約 0.75 秒取第二幀。核對輻條約轉 22°，同時輪心與磨坊梁柱的位置穩定。橋頭畫面須看見路面和雙側欄杆，並以點地與鍵盤各通過一次。將同一工作樹版本、GLB 雜湊、MCP 操作與實際截圖一併送審。[城門](gate.jpg) · [堤道](causeway.jpg) · [磨坊側面](mill.jpg) · [水車側視](wheel.jpg) · [渡口](ferry.jpg)

已完成既有模型的 SHA-256、索引數、輪軸結構及場景程式核對。歷史截圖只作場景與取景參考；五職入口及相機程式自歷史取證版已有變動。切片候選的同版 MCP 取幀、視覺評分與整場效能待整體試演時補上。
