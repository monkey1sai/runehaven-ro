# 聖騎士港衛紋章盾候選

按照 `docs/art_bible/five-hero-lineup.png` 製作 0.762 m 長、0.400 m 寬的鳶形盾。保留原本的 `Grip_L → Gear_offhand` 掛點與握柄，靛藍盾面加入暖金金屬包邊、鉚釘、燈塔和兩道浪紋。盾面與金屬邊沿用角色原有持具材質，以倒角和頂點色呈現高光及凹槽。重做後的盾共 349 個三角面。

## 重建

在專案工作樹根目錄用 Blender 5.2.2 執行。來源是保留雙主手的聖騎士護甲母檔。工具核對來源 SHA-256 並將結果寫入另一個目錄。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_paladin_shield.py -- --source assets_raw/world/harbor/pilot/shore-quality/paladin-armor/paladin.blend --output .local/rebuild-paladin-shield
python tools/asset_pipeline/validate_glb_asset.py .local/rebuild-paladin-shield/paladin.glb --kind hero --json
```

## 檢查

- GLB SHA-256 為 `79f2aa1437663b7a4fc7cf5042501bf2afc4572c1b2d9f8aa4cf294d0e3dfc7c`。整個角色 12,923 個三角面、2 個 PBR 材質、2,903,356 bytes、3 張 1024² 內嵌貼圖。
- `contract-check.json` 比對雙主手、角色網格、24 個節點、15 骨與四段動畫的每個時間和取樣值。
- `clearance.json` 逐格記錄盾的可見板面與角色、G14 背心及 G15 雙靴的相交。G15 在四段皆無交會，G14 跑步和出手無交會。G14 待機、受擊時仍有局部交會。不同盾網格的三角面個數用於定位動作，不用來推算穿透深度。
