# 石臼甲蟲

1–5 級石臼甲蟲的可編輯 Blender 骨架與待驗收遊戲資產。母模為 Tripo HD 3.5 Detailed 的閉殼多視圖 GLB，SHA-256 為 `7d2181f7147fa6694409fcf2ceb95732025340858866f9bd7ffeeabb77bdb688`。Blender 保留石紋和苔蘚，將兩片硬殼分別接到左右鉸位，兩側青綠翼膜有錯開的薄葉片尖端與脈紋。六足、頭部和觸角沿用各自骨節。

- `creature.blend` 已內嵌工作貼圖，含閉殼待機、交替三足步態、開殼露翼與受擊四軌。
- `creature.glb` 保留 `MillstoneBeetle` 根節點與四軌，站高約 1 m，14,992 個三角面、2 個材質。顏色與法線各為 1024²，材質合併圖為 896²，全部內嵌。
- `Action` 取閉合第 1 幀、半開第 10 幀、全開第 14 幀、復位第 37 幀。 Babylon 讀取成動畫組後，按 `from + (to - from) * fraction` 對齊 `0`、`9/36`、`13/36`、`1`。開放翅膜維持至第 25 幀，之後收回雙殼內。此表供試演比對與後續戰鬥時序設計。
- 半開時翼膜更早覆蓋尾部，腹甲切面與內背板向內收並下沉。以相同 Blender 鏡位比對閉、半開、全開、復位。正式相機的光線、距離與破綻可讀性由獨立驗收確認。[四件模型與動作檢查](../../../../../docs/qa/shore-creatures/README.md)

重建時，在 repo 根目錄先確認 Tripo 原檔已取回 Git LFS 實體，再以 Blender 5.2 執行下列指令。第一步保存已落地的 12,000 面底網，其自訂屬性記錄 Tripo 原檔雜湊。生成器可直接用它重建最終母檔和 GLB。兩個輸出目錄均須為新目錄。

```powershell
blender -t 4 -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_tripo_creature.py -- assets_raw/world/harbor/incoming/millstone-beetle/tripo_base.glb tools/asset_pipeline/creature_layouts/millstone-beetle.json .local/millstone-beetle-study --study
blender -t 4 -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_tripo_creature.py -- .local/millstone-beetle-study/study.blend tools/asset_pipeline/creature_layouts/millstone-beetle.json .local/millstone-beetle
python tools/asset_pipeline/validate_glb_asset.py .local/millstone-beetle/creature.glb --kind creature --root-name MillstoneBeetle --json
```
