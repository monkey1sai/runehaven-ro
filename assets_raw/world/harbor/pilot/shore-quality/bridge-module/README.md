# 港口木橋模組

從 [手繪木橋母檔](../bridge-wood/README.md) 匯出橋面、欄杆與橋下支撐，保留木紋、欄杆石帽、金屬帶、每塊板縫與幾何。Blender 母檔與 GLB 都只包含三組網格和 `Harbor_Bridge` 根。

通過 `architecture` 規格檢核，3,384 三角面、5 個 PBR 材質、699,620 bytes，三張內嵌貼圖為 512²、256²、256²。經節點變換後，支撐底部局部 Y 為 0.00000006 m。世界錨點由 [組裝清單](bridge-assembly.json) 指定為 `(0, -0.86, 13.5)` m，還原河床下的支撐與 Y=0 m 行走面。

## 本機 A/B

```powershell
npx vite --mode bridge-review --host 127.0.0.1 --port 5484 --strictPort
```

- [原木橋](http://127.0.0.1:5484/tools/shore-model-stage/)
- [手繪橋模組](http://127.0.0.1:5484/tools/shore-model-stage/?bridgeWood=painted)
- [載入同一候選的本機遊戲](http://127.0.0.1:5484/?bridgeWood=painted)

在試演台選「橋南往北」或「橋北往南」，點「定位場景取景」。原版顯示 `route-land.glb`，手繪版顯示 `bridge.glb` 及其完整 SHA。引擎載入原港口陸地，驗證三組新橋網格的世界包圍盒與三角面數，再停用舊橋三節點，讓新網格接手點擊、遮擋及陰影。遊戲沿用原本的路徑和碰撞規則。

## 重建與驗證

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/export_harbor_bridge_module.py -- assets_raw/world/harbor/pilot/shore-quality/bridge-wood/route-land.blend .local/bridge-module-replay
python tools/asset_pipeline/validate_glb_asset.py .local/bridge-module-replay/bridge.glb --kind architecture --json
```
