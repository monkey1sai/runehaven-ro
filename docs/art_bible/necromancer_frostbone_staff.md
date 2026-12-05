# 死靈法師霜骨法杖

依 [五職核准立繪](five-hero-lineup.png)，杖首由兩支暖象牙色骨叉朝上彎起，一顆青晶直立在中央銅座。叉尖之間及晶體兩側保留空隙。晶面的明暗來自頂點配色和即時場景光。杖柄保留原有握皮、握把幾何和 `Grip_R` 下的雙武器掛點。

## 重建候選

可對 `e68acace`、`2298a6a6` 或沿用相同掛點和原霜骨杖的 Blender 角色母檔執行。套用一次後，以輸出的可編輯母檔做後續修改。

```powershell
blender --factory-startup --background --python-exit-code 1 `
  --python tools/asset_pipeline/refine_harbor_frostbone_staff.py -- `
  .local/necromancer-baseline.blend .local/necromancer-frostbone
python tools/asset_pipeline/validate_glb_asset.py .local/necromancer-frostbone/necromancer.glb --kind hero
```

兩個來源皆通過角色 GLB 規格，均為 12,731 個三角面、2 個 PBR 材質、3 張 1024² 內嵌貼圖。逐項比較骨架、綁定、角色網格屬性、材質貼圖、四組動作與第二把魂燈法杖，輸出資料均與各自基線相同。60 個握把頂點坐標不變，四組動作逐影格檢查杖身皆在地面之上。

- `e68acace` 候選 GLB SHA-256 `223510c5dc40d6c06dd31ee62e99c8704d72bfd61d206e4bd0b49c47d5b5f0c4`
- `2298a6a6` 候選 GLB SHA-256 `37519125ca7d1b3471ab624aa5527726216ff79a3e954f441048ad4b710d1bce`

## 獨立裁片與霜骨杖組合

同一配方套用於獨立裁片候選 `b18964d6` 的母檔（SHA-256 `e587e57695b1d6651c0c2c6d45887b74b922134ae95195a5b56c84ecd3a5eadf`）。組合檔另存於 `assets_raw/world/harbor/pilot/shore-quality/necromancer-tailored-frostbone/`，原有 `e68acace` 加霜骨杖版本留作對照。組合 GLB SHA-256 為 `e763c9d46161162c451e4dcfb1afb435efcd1a26e037a3e296d902beb95e33ff`，11,748 個三角面、2 個 PBR 材質、3 張內嵌 1024² 貼圖，共 3,483,656 bytes。

七件裁片含書袋、角色蒙皮、貼圖、四組動作及魂燈法杖的 GLB 資料與原裁片候選一致。Babylon.js NullEngine 載入組合 GLB 和現有 G14／G15，以磨坊試演的連骨函式掛到本體；四組動作各取 25%、50%、75% 共 12 個樣本，兩件裝備各 15 根骨頭均隨本體節點，兩把法杖均連到 `Grip_R`。本測試驗證掛點和動畫，磨坊正式相機仍需檢查新外套和穿戴外觀。

## 細金藤紋袍底候選

依 [核准角色三視圖](hero-necromancer-turnaround.png) 恢復袍底彎藤，將原本凸起的粗金折線換成布面色塊與細金紋。四件裁片的蒙皮三角面保持原位。`assets_raw/world/harbor/pilot/shore-quality/necromancer-tailored-hem/` 包含 Blender 母檔、GLB 和逐項資料比對。GLB SHA-256 為 `bf712b57565c7e6ac62b74229367095a1a707b2bfc4c7f46f30d1b28125cd78f`，11,684 個三角面、2 個 PBR 材質、3 張 1024² 內嵌貼圖，共 3,479,364 bytes。

Babylon.js 磨坊試演以相同遊戲相機、朝向與動作進度對照兩版。正常距離仍可見袍底金色，細藤圖案在近照較清楚，背面站姿的左片有一小段紋樣受原有布片重疊遮掩。試演畫面驗證裁片與法杖外觀，獨立評審另行實玩。

```powershell
blender --factory-startup --background --python-exit-code 1 `
  --python tools/asset_pipeline/refine_harbor_necromancer_hem.py -- `
  assets_raw/world/harbor/pilot/shore-quality/necromancer-tailored-frostbone/necromancer.blend `
  .local/necromancer-hem
python tools/asset_pipeline/validate_glb_asset.py .local/necromancer-hem/necromancer.glb --kind hero
```
