# 符文港與河谷路線的 Blender 來源

正式入口使用八份可編輯的 Blender 母檔。專案另保留全境尺度白盒與早期旅人。對應 GLB 位於 `public/assets/world/harbor/`。

| 母檔 | 遊戲中的內容 |
| --- | --- |
| `stage.blend` | 石灰岩鋪面、藍石鑲邊、岸牆、港燈、旗幟、碼頭、帆船、燈塔與遠島。石材、雪松、布料和潮水各有內嵌色彩與法線貼圖。 |
| `heroes.blend` | 五職的既有建角模型、持具與動作，原模型各自匯出至 `heroes/`。 |
| `pilot/barbarian/barbarian-game.blend` | 野蠻人試點的蒙皮模型、兩把戰斧與四段動作，自 `Root_Hero` 匯出至 `heroes/barbarian-tripo.glb`，供試點分支的建角和戰鬥共用。 |
| `creatures.blend` | 骷髏隨從與荊背獸，各自保留可編輯骨架，分別匯出至 `creatures/minion.glb` 和 `creatures/enemy.glb`。 |
| `mill-effects.blend` | 磨坊五職的斧刃弧光、聖擊、穿刺、骨矛、自然之怒，以及衝頂警示圈和荊棘指環，分別匯出至 `effects/`。七份[來源記錄](../../../src/data/world/harbor-mill-effects.ts)標明各自集合、GLB 與節點。 |
| `traveler.blend` | 早期練習庭用的旅人，保留臉部、兜帽、繡邊斗篷、皮靴、背卷與指南針。 |
| `dummy.blend` | 訓練木人的本地衍生母檔，保留靶布、原始圖集與樞紐，加上木紋、皮革、繩結與接縫。 |
| `sky.blend` | 360° 晨空，內嵌原創 3072 × 768 晨雲貼圖，使用不受場景光源影響的材質。 |
| `route-land.blend` | 從城門延伸的石板路、木橋及欄杆、河岸樹、磨坊土徑和遠丘。阻擋樹的樞紐位於遊戲 (1, 0, 22)。 |
| `route-landmarks.blend` | 北門雙塔、半木構磨坊、水車和渡船。水車以 `Mill_Wheel` 為旋轉中心。 |
| `world-blockout.blend` | 全境尺度白盒的地面、路帶、兩條分支、山城、聖所及位置標記。與白盒試走程式共用 `src/data/world/world-blockout.json` 的道路資料。 |

木人源自資產庫 `mmo-asset-pipeline` 的 `deliveries/runehaven-training-dummy-v003/v001/dummy.blend`。本地衍生版從 `COL_Runehaven_Dummy` 匯出，保留 `ROOT_Dummy_Floor`、`SM_Cloth_Target`、部件樞紐與 `MAT_RunehavenAtlas`。原母檔 SHA-256 為 `e2c88de820012fcade8ce80645b2fa310cd77b7787aafb803352b3229d05d727`。遊戲檔內嵌 PNG 的 SHA-256 為 `2292731aaf0d3fd3c988630cccca329c2c3b1720d3e5d6b1550880efb0f3307e`，與原交付的 `dummy-atlas.png` 一致。

### 五職可見部件與裝備掛點

| 職業與集合 | 身形、頭髮與頭部 | 身上固定的衣甲與配件 | 主手原裝 → 替換裝備 | 副手 |
| --- | --- | --- | --- | --- |
| 野蠻人 `COL_barbarian` | 寬肩、裸臂、高髮髻、編鬍 | 單肩獸皮、皮革胸帶、骨珠腰帶、護脛 | 鐵脊戰斧 → 餘燼破斧 | 空手 |
| 聖騎士 `COL_paladin` | 厚實身形、短髮 | 疊片板甲、金色港徽、斗篷 | 港衛長劍 → 晨光權槌 | 紋章盾 |
| 刺客 `COL_assassin` | 窄肩、側梳瀏海、蒙面巾 | 交叉胸帶、背巾、貼身護具 | 暗潮短匕 → 赤紋彎刃 | 短匕 |
| 死靈法師 `COL_necromancer` | 細長身形、銀鬢、尖兜帽 | 高領、肋骨形滾邊、寶珠、長開衩背袍 | 霜骨法杖 → 魂燈法杖 | 空手施法 |
| 德魯伊 `COL_druid` | 鬢捲、葉片髮夾 | 葉形肩飾、分瓣短披肩、橡實墜、草藥袋 | 山梣枝杖 → 萌芽長杖 | 空手 |

母檔的物件名稱帶職業前綴，匯出時以 `Root_Hero` 為根。`Gear_primary` 與 `Gear_alternate` 都直接掛在 `Grip_R`，遊戲依選擇顯示其中一組。聖騎士的盾與刺客的副手短匕固定在 `Grip_L`。固定服裝和配件跟隨頭、軀幹或四肢的關節。五職、骷髏隨從 `Skeleton_Minion` 和荊背獸 `Briarback` 都有 `Idle`、`Run`、`Action`、`Hit` 四組動作。骷髏隨從高約 1.65 m，荊背獸高約 1.29 m。

### 重建方式

在 repo 根目錄用 Blender 5.2.2 LTS 執行下列命令。第一個命令讀取原版木人並在本地產生衍生版，也可用 `--asset stage`、`--asset traveler` 或 `--asset dummy` 指定單件。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor.py -- --dummy D:/mmo-asset-pipeline/deliveries/runehaven-training-dummy-v003/v001/dummy.blend
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_sky.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_route_land.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_route_landmarks.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_world_blockout.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_heroes.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_barbarian.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_creatures.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_mill_effects.py
```

一單位為一公尺。Blender Z 軸朝上，人物正面與庭院開口朝 −Y。GLB 採 Y 軸朝上。Babylon 匯入後調整朝向，使靶面、兜帽與庭院開口面向世界 −Z 的遊戲相機。`Ground_Courtyard` 範圍為 X ±6、Z ±4、Y = 0。點選岸牆、港燈或碼頭物資也能產生鄰近的可走落點。旅人高約 1.64 m，木人高約 1.20 m。
