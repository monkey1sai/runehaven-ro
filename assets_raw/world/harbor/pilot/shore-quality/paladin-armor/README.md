# 聖騎士護甲與後袍候選

本候選沿用核准三視圖 `docs/art_bible/hero-paladin-turnaround.png`、Tripo 皮膚網格與既有 UV 烘焙。護膝向前最多延伸 25 mm，藍色後袍下緣延長最多 35 mm。鋼甲提亮，金邊加暖，布面反光降低。原法線貼圖保留。

## 重建

在專案工作樹根目錄以 Blender 5.2 執行以下指令。來源必須包含晨光槌，完整雜湊由建置腳本檢查。

```powershell
blender --background --factory-startup --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_paladin_armor.py -- --source assets_raw/world/harbor/pilot/shore-quality/paladin.blend --source-sha256 812808b625bd7243dfaef9485724e7d33b411c32d9dffb04f5f6ab27bd4cdebc --out .local/rebuild-paladin-armor
python tools/asset_pipeline/validate_glb_asset.py .local/rebuild-paladin-armor/paladin.glb --kind hero
```

## 證據

- 定稿 GLB SHA-256 為 `33160f1043a115ddb3a03fdcc487c17fa79b9701979b159911501b6235a7cc36`。
- GLB 13,638 三角面、2 個 PBR 材質、3 張內嵌 1024² 貼圖、2,944,048 bytes，底端離地約 0.28 mm。
- `contract-check.json` 記錄與原版相同的 24 個節點姿態、15 根骨頭綁定、三組持具網格、蒙皮權重，與四組動畫每項 45 個通道的時間和取樣值。動畫通道結果涵蓋揮擊時序。
