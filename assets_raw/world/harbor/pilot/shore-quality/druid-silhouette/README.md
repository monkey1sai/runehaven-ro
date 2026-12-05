# 1–5 級切片｜德魯伊髮冠與葉肩候選

以核准的 [德魯伊三視圖](../../../../../../docs/art_bible/hero-druid-turnaround.png) 為參考。鎖定雙杖基準 GLB `ea877426d7c8b7efeb8c8ace1bcba54d80a73156dc15f45e276b5cc1dde14abe`，其 Blender 母檔 SHA-256 為 `0c6e015afff49620a41f94cc19679d1e2130df978b159a71d89deab695309de1`。

- 中性骨架與 Idle 0%、50%、100% 的頭骨俯仰差低於 0.000001°。面部局部收下巴、抬眉骨並整理眼窩、鼻樑與鬍鬚的前後層次。
- 七束順向髮束定義頭冠及後腦輪廓，五片有弧度的葉片構成左肩至後背的疊層。兩組新增幾何沿用原蒙皮和貼圖配置。
- GLB 保留基準兩杖的幾何與轉換、原 15 個關節與逆綁矩陣、四軌動畫、材質和貼圖位元內容。兩把杖各 41 個握把取樣點，四軌最大相對漂移 0.000000454 m。
- 候選 GLB 為 11,910 tris、2 材質、3 張內嵌 1024² 貼圖、3,527,280 bytes。SHA-256 為 `19d3b52c83e4e0058ae79182d6520a6ce7454ad4343c220fa95ac129889f81ca`。獨立重建的 GLB 位元一致。
- 本機 Babylon 磨坊相機以相同角度與動畫時點作 A/B。正常倍率主要看出髮冠和葉肩，眉眼分層由正交近景確認。正交檢視仍有鼻頰陰影、下眉緣偏暗及鬍鬢略厚。切片整體實玩、評分與發布依既有驗收流程。

從 repo 根目錄執行，`<base.blend>` 為上列原雙杖母檔，輸出資料夾須為新路徑。

```powershell
blender --background --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_druid_silhouette.py -- <base.blend> .local/druid-silhouette-rebuild
python tools/asset_pipeline/validate_glb_asset.py .local/druid-silhouette-rebuild/druid.glb --kind hero
```
