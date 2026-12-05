# 灣岸修船場

`shipyard.blend` 是可編輯母檔，`shipyard.glb` 用於 Babylon.js。場景用公尺，遊戲內原點設在 `(-95, 0, 73)`。船身朝西南，雙木軌依實際地形降至 `(-121, 5)` 的海床，最後 13 公尺以木橫板接到海面。絞盤、繩索和板材放在軌道旁，留出玩家巡查入口。保留原陸地與海面資料。

沿用 `harbor-landmark-modules.blend` 的 Honey cedar 與 Cream-cut limestone 材質。來源無付費生成。可用 Blender 的背景模式重建。

```powershell
blender --background --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_continent_shipyard.py
```
