# 聖騎士銀鋼肩甲候選

依 [核准三視圖](../../../../../../docs/art_bible/hero-paladin-turnaround.png)，沿用鳶形盾定版 `79f2aa14` 的角色本體。肩甲外側輪廓向兩側延伸至多 49 mm，肩冠抬高至多 34 mm，原肩甲的銀鋼在現有 UV 區域提亮以分開藍布和金邊。

| 資產 | SHA-256 |
| --- | --- |
| 比較基線 GLB | `79f2aa1437663b7a4fc7cf5042501bf2afc4572c1b2d9f8aa4cf294d0e3dfc7c` |
| 候選 Blender 母檔 | `a999c16b9817b9dce4ba242829b1f3fb67232d64a8b44621bca3470301365499` |
| 候選 GLB | `dffe650d05a8ce88f215933833518d4d6e5fa4632d7175c74b79bd21ac111fee` |

## 重建與複驗

在專案根目錄用 Blender 5.2.2 執行：

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_paladin_pauldrons.py -- --source assets_raw/world/harbor/pilot/shore-quality/paladin-shield/paladin.blend --output .local/rebuild-paladin-pauldrons
python tools/asset_pipeline/validate_glb_asset.py .local/rebuild-paladin-pauldrons/paladin.glb --kind hero --json
```

規格檢查通過，12,923 三角面、2 個 PBR 材質、3 張內嵌 1024² 貼圖、2,899,100 bytes。[契約比對](contract-check.json) 核對 24 個節點與 15 根骨頭、四段動畫每段 45 個通道、原三件持具、蒙皮和 UV，以及原法線貼圖。

[接觸比對](clearance.json) 取 Blender 原動畫的 126 個整幀，對肩部網格與三件持具、同骨架 G14 和 G15 做 BVH 交會。盾側下帶維持基線幾何，Action 的最壞交會仍為原 16 個肩部三角。G14 原有局部重疊保留，四段動作的交會上限均減少。雙主手與 G15 皆為零。記錄限於全三角相交與原動作整幀，無穿透深度數值。

在本機模型試演用「本機候選模型」載入定版與候選，保持磨坊、正式遊玩鏡位、主手一及相同視窗比例，比較 Idle 和 Action。
