# 石臼甲蟲翼膜與體表候選

以既有 [Tripo 試點及 Blender 母檔](../../millstone-beetle/README.md) 為來源，依[核准三視圖](../../../incoming/concepts/level-1-5/millstone-beetle-turnaround.png) 調整上下葉片的長差、折脊與弧形支筋。原 atlas 保留暖黃殼紋，加強綠苔與冷灰石層的區別。腿部以淺灰石色及深藍灰足爪拉出土路上的輪廓。全部修改使用既有兩個材質和三張嵌入貼圖。

由 repo root 執行，可用新的空目錄重建，以免覆寫母檔。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_beetle.py -- assets_raw/world/harbor/pilot/millstone-beetle/creature.blend .local/rebuilt-beetle
python tools/asset_pipeline/validate_glb_asset.py .local/rebuilt-beetle/creature.glb --kind creature --root-name MillstoneBeetle
```

| 試演設定 | 比對結果 |
| --- | --- |
| 磨坊正式相機，位置 `(12.90, 0.00, 43.00)`、角色 `75°`、鏡頭 `0°` | Action 在 0%、25%、36.1111%、100% 取樣閉合、半開、全開與重新閉合。全開可辨更短的上葉與向後延伸的下葉，半開仍有可看見的青色訊號 |
| 正交右側，角色 `0°` | 同四姿態補看片厚度、葉片的偏移和腿趾，閉合及回到閉殼均無可見青色 |
| 比對匯出的 GLB | 唯一位置緩衝變動為 `wing_L`、`wing_R`。六足、關節、反向綁定矩陣及 Idle、Run、Action、Hit 採樣與來源相同。嵌入的色彩與 ORM 變更，法線貼圖相同 |

規格檢查通過，14,992 tris，4,100,556 bytes。來源 GLB SHA-256 `6ae4dc08aea582e4bfdf493739ab5790bd5a4d28b83c7914e27ab128209a88cd`，候選 GLB SHA-256 `df574446674778a715b300473edd0a2c08a183f5d752081a3cd213275a7e25ef`。上述使用 Babylon.js 本機磨坊試演，待獨立 MCP 評審確認。
