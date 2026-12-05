# 港門磨刀匠

沿用 `codex/level20-journey` 的 `919a5ea` 專屬 Tripo 蒙皮候選，保留 `Inspect`。30 fps 的 `Sharpen` 動作在第 1–31 格往返 0.22 m。`Sharpening_Blade` 掛在 `Grip_R`。刀背抬高 32°，右腕順著刀面轉動，左掌壓在靠近刀尖的鋼面。9 cm 寬的刀面以銀白刃口、藍灰鋼面及深色刀背拉開明暗。

[可編輯母檔](gate-armorer.blend) · [遊戲候選 GLB](gate-armorer.glb) · [接觸頂點誤差摘要](contact-check.json)

`validate_glb_asset.py --kind hero` 通過，11,056 面，3,591,952 bytes，2 個材質，3 張 1024² 內嵌貼圖。GLB 比對確認人物網格、UV、蒙皮權重、`Inspect` 與 `Sharpen` 取樣時序與舊版一致。SHA-256 `f02b25cd138b37a6cc68e93d23a34207a819796791c514f080c7f416b01550ba`。

[磨刀台母檔](sharpening-station.blend)與[磨刀台 GLB](sharpening-station.glb)沿用磨坊的雪松木、灰石材質。台面為木板與橫枨結構，磨刀石由兩端止擋固定。擺放時讓磨刀台與角色共用根節點原點、朝向及縮放，播放 `Sharpen`。

重匯入磨刀匠與磨刀台 GLB 後，31 格的刀刃測點與實際石面間距均為 0.50 mm，刀刃沿 X 方向移動 0.22 m。刀柄與刀刃在石面工作區內無穿插，兩掌的蒙皮頂點偏離目標分別至多 0.00 mm（右）、1.96 mm（左）。[逐格量測與檔案雜湊](sharpening-contact-check.json)

磨刀台通過 `--kind prop`，180 三角面、539,164 bytes、2 個 PBR 材質、4 張 256² 內嵌貼圖。正式遊戲鏡位仍須播放 `Sharpen` 檢視手臂、台面與刀刃相對位置。

## 重新輸出

從保留的候選母檔執行，為阿葵與磨刀匠各指定自己的新目錄。磨刀匠來源為 `919a5ea` 中的同名母檔，SHA-256 `de9011820f476dda913f6be450a9642145509360dd246379fc4a57fcc97539de`。以 Blender 5.2.2 重建，角色與原磨刀台的 GLB 雜湊均與驗收一致。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_shore_npc.py -- --source ../wardrobe-models/assets_raw/world/harbor/pilot/shore-wardrobe-candidates/akui/akui.blend --output .local/akui
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_shore_npc.py -- --source ../level20-journey/assets_raw/world/harbor/pilot/shore-wardrobe-candidates/gate-armorer/gate-armorer.blend --output .local/gate-armorer
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/build_harbor_sharpening_station.py -- --landmark assets_raw/world/harbor/route-landmarks.blend --armorer .local/gate-armorer/gate-armorer.glb --output .local/gate-armorer
```
