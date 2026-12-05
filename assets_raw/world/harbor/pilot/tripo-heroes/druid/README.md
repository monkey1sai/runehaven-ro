# 德魯伊右手持杖候選

原候選 `f96751f3…` 的指尖在 `Action` 中段反折，握柄從手背穿出。沿 Tripo 原網格的手掌與手指作連續彎曲，兩把杖的軸線都移到握柄四周的手指之間。腕部在 `Elbow_R`、`Grip_R` 間逐漸交接，握柄周圍的掌指固定由 `Grip_R` 帶動。保留 15 根骨頭、休止骨架與四段動作時序，微調 `Action` 第 9、15、20 幀的右腕轉向，使杖冠在攻擊中段避開臉部。

[Action 50% 正交前視與磨坊正式距離](grip-action-comparison.png) · [四段動作與兩把杖的正視](grip-clip-samples.png) · [模型試演的雜湊與鏡位紀錄](stage-trace.json)

截圖來自本機港外模型試演的 Babylon.js WebGL 2，使用隔離的背景 Chrome。正交前視的局部圖從同一畫面以等倍率裁出，用於比較手掌輪廓。這組圖提供候選模型證據，正式場景操作與獨立評分需在整合版執行。

## 重建與檢查

沿用 Blender 5.2.2，以及原始 `assets_raw/world/harbor/incoming/druid/tripo_base.glb` 的 SHA-256 `cd25196a9b6b9d53e87f4b198beebdc53fe79df8d2920e02879c2d88887f171e`。共用的 `tools/asset_pipeline/build_harbor_barbarian.py` 需包含 `make_rig(body, layout=None)` 和具備 `clips` 參數的 `animate`。這兩個相容介面來自 `9059b8fbdde32fda4b330d1e3072333dd3dae4b9`，可由該 Git 物件定位。以整合工作樹既有的相容檔執行下列命令。

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --threads 3 --python-exit-code 1 --python tools/asset_pipeline/build_harbor_tripo_hero.py -- `
  druid assets_raw/world/harbor/incoming/druid/tripo_base.glb .local/druid-grip-candidate `
  --heading -90 --joints tools/asset_pipeline/rig_profiles/harbor-tripo-druid.json
python tools/asset_pipeline/validate_glb_asset.py .local/druid-grip-candidate/druid.glb --kind hero --json
```

匯出通過 14,748 三角面、兩種材質、三張內嵌 1024×1024 貼圖、`Root_Hero` 與雙手掛點規格。兩把杖各取握柄四象限的 41 個近握柄頂點。量測包含 134 格，其中 `Idle` 49 格、`Run` 33 格、`Action` 31 格、`Hit` 21 格。相對握柄的最大偏移約 0.00046 mm，門檻為 0.1 mm。這項幾何檢查量測握柄與手部的相對位置，法杖與場景的碰撞另由實玩觀察。[逐段量測資料](rig-check.json)

## 山梣枝杖與萌芽長杖

山梣枝杖使用分開的兩枝木叉。萌芽長杖加上有厚度的青黃色新葉，葉尖朝人物外側。修改範圍是兩把杖的上段網格。原握柄、`Grip_R`、`Gear_primary`、`Gear_alternate` 各自對位。角色本體、貼圖、綁定矩陣及四段動作的逐點資料均與護肩修正版一致。G14、G15 沿用既有的獨立 GLB。[五職圖板](../../../../../../docs/art_bible/five-hero-lineup.png) · [德魯伊造型規則](../../../../../../docs/art_bible/five-hero-redesign.md)

使用已還原 LFS 的 `44be722` 德魯伊母檔，SHA-256 `8653ead5774a66b84a1ae69e169a42ce212f511c6b42ab028edfb34d5da6a2d5`。建模腳本輸出至獨立候選資料夾。

```powershell
& $blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_druid_staves.py -- $baselineBlend .local/druid-staves
python tools/asset_pipeline/validate_glb_asset.py .local/druid-staves/druid.glb --kind hero
```

若已核准的後繼母檔改了人物但保留原兩杖，可指定 `--expected-source-sha` 核對該母檔。握柄 41 點經過 134 幀的最大相對位移為 0.000454 mm。[兩杖的匯出及原資料比對](staff-check.json)
