# 港外第一區道具與隨從候選

| 候選 | Blender 母檔 | GLB 與驗證 |
| --- | --- | --- |
| 死靈骷髏 | [skeleton-minion.blend](skeleton-minion.blend) | [minion.glb](minion.glb)，12,140 三角面，2 個 PBR。16 根舊骨骼與原四段動作，骨件使用單權重保留原本堅硬的形狀。 |
| 晨光權槌 | [morninglight-mace.blend](morninglight-mace.blend)、[paladin.blend](paladin.blend) | [獨立權槌](morninglight-mace.glb) 2,156 面，減面前 3,268 面。握柄至下柄區 92 個唯一頂點均保留。含權槌的[聖騎士](paladin.glb)為 13,638 面，保有四段動作、兩把主手與副手盾。 |
| 斧弧、骨矛、聖擊、荊籽 | [skill-materials.blend](skill-materials.blend) | [斧弧](axe-sweep.glb)、[骨矛](bone-spear.glb)、[聖擊](holy-strike.glb)與[荊籽](wrath.glb)均通過核心 PBR 檢查。四件的網格頂點位置、局部變換、透明模式與 alpha 數值和舊版逐值一致。 |

[骷髏同鏡位動作](evidence/minion-compare.png) · [權槌與特效同鏡位預覽](evidence/prop-vfx-compare.png) · [規格輸出](evidence/validation.json) · [骷髏取樣包圍盒](evidence/skeleton-pose-bounds.json)

匯出後以 Blender 5.2.2 重新匯入，對照待機、跟跑、出刀及回位。七個取樣的骷髏包圍盒數值在 0.01 mm 精度下相同。特效發光強度改用核心 glTF 可表達的範圍，實際亮度須在 Babylon.js 原場景確認。現有遊戲仍載入正式資產。候選的遊戲鏡頭、掛件穿模、握點與命中時序待驗。

## 重建

輸入使用原有 `assets_raw/world/harbor/creatures.blend` 與 `mill-effects.blend`，聖騎士母檔使用四職候選 `814673a` 的 `assets_raw/world/harbor/pilot/tripo-heroes/paladin/paladin.blend`。以下均為已取回 Git LFS 內容的母檔：

| 輸入 | SHA-256 |
| --- | --- |
| creatures.blend | `702b65e78df94afdad2358041c0d2b4069b93ec115d71ab49a67f2c902eeb937` |
| mill-effects.blend | `721811ac4f3173d55b1cd76e7f02e8f1ea067135af0c988b27e870b4fc8ae984` |
| paladin.blend | `7902350be8c76fb0062ca1415c57deafdc1e9cafb6ba2305be564561cc8e0b66` |

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$paladin = 'D:/path/to/hydrated/paladin.blend'
$output = '.local/shore-quality-reproduction'
& $blender -b --factory-startup --python-exit-code 2 --python tools/asset_pipeline/build_shore_quality_candidates.py -- `
    --source 'assets_raw/world/harbor' --paladin $paladin --out $output
python tools/asset_pipeline/validate_glb_asset.py "$output/minion.glb" --kind creature --root-name Skeleton_Minion --json
python tools/asset_pipeline/validate_glb_asset.py "$output/morninglight-mace.glb" --kind weapon --json
python tools/asset_pipeline/validate_glb_asset.py "$output/paladin.glb" --kind hero --json
foreach ($name in @('axe-sweep', 'bone-spear', 'holy-strike', 'wrath')) {
    python tools/asset_pipeline/validate_glb_asset.py "$output/$name.glb" --kind skill --json
}
```

用新的輸出資料夾重建已確認七個 GLB 的 SHA-256 與此批候選完全一致。
