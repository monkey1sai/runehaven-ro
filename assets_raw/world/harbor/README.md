# 符文港訓練庭院 Blender 來源

`stage.blend` 與 `traveler.blend` 是本專案的原創可編輯母檔，未引入外部素材。`COL_Harbor_Stage` 由石板場、潮水、矮牆、提燈及碼頭用品構成。`COL_Harbor_Traveler` 是具兜帽、斗篷、皮靴與行囊的靜態人物，以雙腳之間為原點。

木人沿用資產庫 `mmo-asset-pipeline` 的 `deliveries/runehaven-training-dummy-v003/v001/dummy.blend`。從 `COL_Runehaven_Dummy` 重新匯出，保留 `ROOT_Dummy_Floor`、`SM_Cloth_Target`、三個部件 pivot 與單一 `MAT_RunehavenAtlas`。原母檔 SHA-256 為 `e2c88de820012fcade8ce80645b2fa310cd77b7787aafb803352b3229d05d727`，重新匯出後內嵌 PNG SHA-256 為 `2292731aaf0d3fd3c988630cccca329c2c3b1720d3e5d6b1550880efb0f3307e`，和原交付的 `dummy-atlas.png` 一致。

Blender 5.2.2 LTS 從 repo 根目錄執行以下命令。`--dummy` 指向可讀取的交付母檔。此命令重建本目錄的兩件母檔並寫入 `public/assets/world/harbor/` 的三件 GLB。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor.py -- --dummy D:/mmo-asset-pipeline/deliveries/runehaven-training-dummy-v003/v001/dummy.blend
```

一單位為一公尺。Blender Z 軸朝上，兩件人物正面及庭院開口朝 −Y。GLB 正面轉為 +Z 且 Y 軸朝上。Babylon 預設左手系匯入後，三件的實例 wrapper 都轉 Y 軸 π，讓靶面、兜帽與庭院開口朝向位於世界 −Z 的遊戲相機。只讓 `Ground_Courtyard` 節點所展開的網格參與地面點選，其範圍為 X ±6、Z ±4、Y = 0。旅人高 1.64 m，木人為 0.85 × 1.20 × 0.55 m（寬 × 高 × 深）。
