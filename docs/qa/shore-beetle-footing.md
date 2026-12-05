# 石臼甲蟲的六足落地量測

在含 `src/scenes/harbor/model-stage-run.ts` 的港外切片工作樹執行。以下重放使用 `a9c8e986de95f770428b405db74f5968f8402ad1` 的試演場程式、Babylon.js 9.38.1 和場景 GLB。使用目前要審的甲蟲 GLB 路徑取代 `$model`，輸出檔與資料夾使用新名稱。

```powershell
New-Item -ItemType Directory -Force .local | Out-Null
$model = 'path/to/creature.glb'
$stage = git rev-parse HEAD
node node_modules/esbuild/bin/esbuild tools/asset_pipeline/audit_beetle_footing.ts --bundle --format=esm --platform=node --target=node22 --outfile=.local/audit_beetle_footing.mjs
node .local/audit_beetle_footing.mjs $model public .local/beetle-gait.json $stage
python tools/asset_pipeline/report_beetle_footing.py .local/beetle-gait.json .local/beetle-gait-report
```

報表使用 matplotlib。原始 JSON 每秒記 120 筆，列模型、三個場景 GLB 的 SHA-256 及各足的足底頂點索引、世界 X/Y/Z、底下地面的高度和離地量。L/R 是骨架左右側，1/2/3 對應前、中、後足。每足以 `hip`、`shin`、`tarsus` 的蒙皮權重辨識網格，再取靜止足底 12 mm 範圍內的點。每幀用 Babylon 更新網格，取這組點的 XZ 中心與最低 Y，並從 XZ 中心向下挑取場景裡的 `Ground`／`Road_` 網格。連續落在 ±20 mm 觀測帶的點是候選支撐期，報表列該時段中心的路徑長和淨位移。孤立一幀無法量出滑移。20 mm 是此輪量測的分帶，讓貼地的時段可比較。

`df574446` 和 `4901dc05` 在 229 筆重放的足底與地面座標逐值相同，量得地表皆為 Y=0。首個 Run 循環為 200–1,200 ms，根節點前進 3.650 m。左、右中足最低離地 55.7、55.5 mm，全循環無近地候選時段。在 841.67–1,266.67 ms 的 0→89.901° 轉身，左前足的最長近地時段滑移 250.3 mm，右前足滑移 984.6 mm。首循環各足均未低於地表。

此工具驗證 Move／Run 的足底軌跡。動作品質、Hit 恢復和瀏覽器內遊玩的視覺表現另依實機取證。
