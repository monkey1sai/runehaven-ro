# 港口木橋手繪木紋候選

沿用核對過的港口 `route-land.blend`。橋面 30 片板、欄杆 18 件木構、橋下 10 件木構共用一張 512×512 的內嵌手繪木紋。依各木件長向展開，筆觸較寬，板與板保留輕微冷暖差。三種橋木材質移除高頻法線貼圖，由原板縫和木件倒角呈現厚度。

- 正式基準 GLB SHA-256 `50a008d6e649fe6afaa3e6c14e1e4230d27a33b99997626d5950b142548e4a43`。
- 候選 GLB SHA-256 `fc1ef896b3e5807964c022dcbe029524b2368d27538aa7756c5f4beb7666e242`。4,318,328 bytes，約增加 173 KiB。
- 匯出核對 15 個節點及 69,181 個三角面位置與幾何法線一致。橋面 300、欄杆 2,024、橋下 1,060 三角面，板縫、轉角、欄杆與接路沿用原幾何。
- `harbor-route-navigation.test.ts` 與 `harbor-movement.test.ts` 共 17 項通過。兩個固定橋端鏡位的 Babylon.js 畫面均讀到預期 GLB SHA，背景 Chrome 測試無頁面例外。

## 試演與交付

這份整段地形保存初次材質比較的母檔和證據版本。遊戲資產試演使用符合單體預算的 [港口木橋模組](../bridge-module/README.md)。

## 重建

Blender 5.2 執行以下指令。最後一個參數須是尚未建立的輸出資料夾。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_bridge_wood.py -- assets_raw/world/harbor/route-land.blend .local/bridge-replay
Get-FileHash .local/bridge-replay/route-land.glb
```
