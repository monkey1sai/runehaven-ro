# 符文港與河谷路線的 Blender 來源

正式入口使用六份可編輯的 Blender 母檔，全境尺度白盒另有一份。對應 GLB 位於 `public/assets/world/harbor/`。

| 母檔 | 遊戲中的內容 |
| --- | --- |
| `stage.blend` | 石灰岩鋪面、藍石鑲邊、岸牆、港燈、旗幟、碼頭、帆船、燈塔與遠島。石材、雪松、布料和潮水各有內嵌色彩與法線貼圖。 |
| `traveler.blend` | 旅人臉部、頭髮、兜帽、繡邊斗篷、皮靴、背卷與指南針。以雙腳之間為原點。 |
| `dummy.blend` | 訓練木人的本地衍生母檔，保留靶布、原始圖集與樞紐，加上木紋、皮革、繩結與接縫。 |
| `sky.blend` | 360° 晨空，內嵌原創 3072 × 768 晨雲貼圖，使用不受場景光源影響的材質。 |
| `route-land.blend` | 從城門延伸的石板路、木橋及欄杆、河岸樹、磨坊土徑和遠丘。阻擋樹的樞紐位於遊戲 (1, 0, 22)。 |
| `route-landmarks.blend` | 北門雙塔、半木構磨坊、水車和渡船。水車以 `Mill_Wheel` 為旋轉中心。 |
| `world-blockout.blend` | 全境尺度白盒的地面、路帶、兩條分支、山城、聖所及位置標記。與白盒試走程式共用 `src/data/world/world-blockout.json` 的道路資料。 |

木人源自資產庫 `mmo-asset-pipeline` 的 `deliveries/runehaven-training-dummy-v003/v001/dummy.blend`。本地衍生版從 `COL_Runehaven_Dummy` 匯出，保留 `ROOT_Dummy_Floor`、`SM_Cloth_Target`、部件樞紐與 `MAT_RunehavenAtlas`。原母檔 SHA-256 為 `e2c88de820012fcade8ce80645b2fa310cd77b7787aafb803352b3229d05d727`。遊戲檔內嵌 PNG 的 SHA-256 為 `2292731aaf0d3fd3c988630cccca329c2c3b1720d3e5d6b1550880efb0f3307e`，與原交付的 `dummy-atlas.png` 一致。

在 repo 根目錄用 Blender 5.2.2 LTS 執行下列命令可重建七份母檔與七個 GLB。第一個命令讀取原版木人並在本地產生衍生版，也可用 `--asset stage`、`--asset traveler` 或 `--asset dummy` 指定單件。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor.py -- --dummy D:/mmo-asset-pipeline/deliveries/runehaven-training-dummy-v003/v001/dummy.blend
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_sky.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_route_land.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_route_landmarks.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_world_blockout.py
```

一單位為一公尺。Blender Z 軸朝上，人物正面與庭院開口朝 −Y。GLB 採 Y 軸朝上。Babylon 匯入後調整朝向，使靶面、兜帽與庭院開口面向世界 −Z 的遊戲相機。`Ground_Courtyard` 範圍為 X ±6、Z ±4、Y = 0。點選岸牆、港燈或碼頭物資也能產生鄰近的可走落點。旅人高約 1.64 m，木人高約 1.20 m。
