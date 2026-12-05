# 渡口近岸梣樹候選

沿用港口母檔 `route-land.blend` 的樹皮材質與 `build_harbor_route_land.tree` 的主幹、根鬚及六支骨幹。葉冠以三層互相交錯的薄片成形，四組複葉共用內嵌 512×128 葉片圖集，葉脈、筆觸與陰／光配色在貼圖中，使用 glTF Alpha Mask。

- `ferry-riparian-ash.blend` 為可編輯原檔。兩個 Mesh 分開保存樹幹與葉冠，根節點 `Ferry_Riparian_Ash`，單位公尺且原點貼地。
- `ferry-riparian-ash.glb` 通過 prop 規格，每棵 2,608 三角面、463,636 位元組、2 個 PBR 材質。規格上限 3,500 三角面、1.5 MiB、單圖 1024×1024。三棵共送出 7,824 三角面，不重複請求、解碼或配置三套貼圖。
- `ferry-bank-scrub.glb` 保留暖岸研究版中與樹合批的 18 片原灌木葉叢。只在試演場景隱藏 `Lookdev_Riparian_Ash` 及其 primitives，補回此灌木模組及三個新樹實例。灌木世界落點 `[0, -0.1329097, 0]`、Y 旋轉 π、縮放 1。河面、遠山、天空、渡船與通行設定沿用暖岸版。

基準 GLB SHA-256 `04a87c02cefcdf0016f56f67c4688a15671a17bfe6976b297c3a5398ef2f610d`。三棵以同一 GLB 容器實例化，世界座標採 Babylon `[x, y, z]`。

| 實例 | 世界落點 | 統一縮放 | Y 旋轉（弧度） |
| --- | --- | ---: | ---: |
| 西岸近樹 | `[0.72, -0.05676, 62.8]` | 0.86 | 3.14159265 |
| 東岸燈牌後 | `[17.98, 0.14376, 65.65]` | 0.68 | 4.96159265 |
| 西岸第三棵 | `[-1.22, 0.00179, 69]` | 0.70 | 6.00159265 |

比較使用暖岸原相機 `[8.46, 4.60, 51.15] → [8.46, 1.36, 62.30]`、FOV 0.68。另以相機右偏 2.2 m 觀察葉冠厚度，確認樹幹、路牌、渡船與救援路徑可辨。渲染比較仍待場景組的單一瀏覽器驗證。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_riparian_ash.py
python tools/asset_pipeline/validate_glb_asset.py assets_raw/world/harbor/pilot/riparian-ash/ferry-riparian-ash.glb --kind prop --json
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/export_ferry_bank_scrub.py -- <暖岸母檔路徑> assets_raw/world/harbor/pilot/riparian-ash/ferry-bank-scrub.glb
```

## 西岸坡腳灌木修整

在正式相機的西岸遮擋範圍抽查 8 個像素，射線都落在暖岸 overlay 的 `Lookdev_Foothill_Copses`。該網格為坡腳大多面葉團，與渡口原 18 片低矮灌木是不同網格。

`ferry-west-bank-scrub.blend` 是可編輯母檔，保留其餘 14 座坡叢的已減面幾何，並沿西岸坡腳把近岸六座葉團改為低矮分層灌木。檔案 `ferry-west-bank-scrub.glb` 有 614 個三角面、362,700 位元組，通過 prop 檢查。三株梣樹和 18 片原灌木的版本均可與新版共用。

載入時，在原候選樹群上停用暖岸 overlay 的 `Lookdev_Foothill_Copses` 及其所有 primitives，將西岸灌木模組放在 Babylon 世界座標 `[0, -0.6324735, 0]`，Y 旋轉 π，等比縮放 1。西岸兩種版本共用相機、原樹新模型、原 18 片灌木、角色、渡口物件與地面。

本機試演使用 `tools/asset_pipeline/ferry_west_bank_preview.mjs`，會從準備好的隔離 fixture 重用 `9ab0db5` 模型試演源碼。啟動參數為 fixture 資料夾（含該版 `src`、`tools/shore-model-stage` 及原候選資產）和提供 node_modules／public 的暖岸工作樹。入口 `http://127.0.0.1:5270/tools/shore-model-stage/`。載入工作樹渡口配置後，順次選「三棵梣樹候選」及「低矮西岸灌木候選」，可在 0° 與 −30° 觀察後株樹幹。

2026-12-05 使用獨立、有頭 Chrome 的 Playwright MCP 擷取 0°、−30° 的同鏡對照和一次 −30° 恢復基準。畫面使用 WebGL 2，載入前後確認 overlay `04a87c02…`、梣樹 `0cf0243d…`、原灌木 `a7910efa…`；只有新岸灌木模式顯示新模組 `2f9f7d63…`。−30° 可辨後株樹幹及根部，船笠、纜樁、道路和梯子仍可見。後株右後方仍留有較遠的原多面坡叢。重拍可執行 `tools/asset_pipeline/verify_ferry_west_bank_preview.mjs`，其參數為輸出目錄、Playwright MCP 的 `cli.js` 和 MCP SDK 的 `client` 目錄。這是局部構圖證據，完整模型評分由獨立評審判定。
