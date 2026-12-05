# 石臼甲蟲直行步態候選

候選沿用 `4901dc05` 的模型、貼圖、開殼、復位與受擊姿勢。重新製作 `Run`，以前左、中右、後左與另一組對側三足交替支撐。支撐時腳掌沿角色局部座標向後的速度，抵銷試演沿直線前進的 3.65 m/s。抬足時腳掌向前跨步。每循環 0.25 秒，直行根節點共前進 0.9125 公尺。試演和玩家速度沿用現行值。

## 量測結果

以 Babylon.js CPU 蒙皮逐幀測六足的實際足底，並向磨坊道路投射地面射線。資料以 120 Hz 取樣，以下接地觀測帶為距地 ±20 mm，滑距是同一段連續近地的腳掌中心平面移動路徑長。

| 指標 | `4901dc05` | 直行候選 `3a0d7cfe` |
| --- | ---: | ---: |
| 直行 59 幀至少三足接地 | 0 幀 | 59 幀 |
| 左／右中足最低離地 | 56／55 mm | 4／4 mm |
| 六足每足抬起的最高值 | 45–109 mm | 68–75 mm |
| 直行最長近地滑距 | 339 mm | 66 mm |
| 急轉最長近地滑距 | 985 mm | 760 mm |

新版六足沿直線的最低離地介於 1–4 mm，個別最長近地滑距介於 22–66 mm。急轉時雖然持續接地，內外側的腳掌仍會被角色旋轉拖移。急轉的後續實作需要以實際方向和移速決定下一個落足點，支撐期間鎖在世界座標上，並檢查不同角度、速度和突然轉向的情況。

## 重建

以 Blender 5.2.2 執行，輸入 `assets_raw/world/harbor/pilot/shore-quality/millstone-beetle-front-window/creature.blend`，指定新的輸出資料夾。母檔在 `Run` 軌使用 24 格方便逐格調整，重建腳本將匯出的 `Run` 取樣壓到 0.25 秒。

```powershell
blender --background --factory-startup --python-exit-code 1 `
  --python tools/asset_pipeline/refine_harbor_beetle_run.py -- `
  assets_raw/world/harbor/pilot/shore-quality/millstone-beetle-front-window/creature.blend <new-output-folder>
python tools/asset_pipeline/validate_glb_asset.py `
  <new-output-folder>/creature.glb --kind creature --root-name MillstoneBeetle --json
```

候選 GLB 的 SHA-256 為 `3a0d7cfeb434290095ab2711b5e07a3fda75c4696812c94c177e7704a7906874`。規格檢查通過，共 14,992 三角面、2 個材質與 3 張內嵌貼圖。前版和候選的網格屬性、材質、貼圖，以及 `Action`、`Idle`、`Hit` 動畫資料比對完全一致。
