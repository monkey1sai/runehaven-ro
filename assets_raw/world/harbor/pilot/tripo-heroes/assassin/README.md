# 刺客兜帽、背襬與靴頭候選

以 `6f61961` 的 Tripo 刺客母檔為基底。將過高的鼻樑突出點移低，沿核准三視圖重畫眉眼與兜帽交界，並降低臉部舊法線貼圖的突起。側視靴尖前伸 10 mm，頭部後側外緣增加約 16 mm。後襬銀紋按分片與斜衣邊投回原 UV。保留武器、休止骨架、蒙皮與動作採樣時間。

[同一 Blender 鏡位的修正前後與核准概念細節](assassin-trim-detail.png)

核准圖的臉型、更銳利的帽沿縫線以及手指仍比現行低模清楚。背襬紫灰色底布沿用既有立體布褶，銀線在兩側弧面的濃淡仍有差異。最前靴尖停在 153.9 mm，距 G15 外掛靴約 158.8–159.3 mm 的休止前緣有至少 4.8 mm。靴長仍比概念稍短。

## 重建

在 Blender 5.2.2 執行，輸入為從 Git 物件 `6f61961:assets_raw/world/harbor/pilot/tripo-heroes/assassin/assassin.blend` 還原並完成 Git LFS 實體取檔的母檔。在本地先另存為 `.local/assassin-baseline.blend`。工具會確認母檔及核准概念的 SHA-256。

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --threads 3 --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_assassin.py -- `
  .local/assassin-baseline.blend docs/art_bible/hero-assassin-turnaround.png .local/assassin-trim-candidate
python tools/asset_pipeline/validate_glb_asset.py .local/assassin-trim-candidate/assassin.glb --kind hero --json
```

## 預算與相容

11,955 三角面、2 個 PBR 材質、3 張內嵌 1024×1024 貼圖。GLB 有 `Root_Hero`、`Grip_R`、`Grip_L`、雙主手及左手匕首掛點，保留 `Idle`、`Run`、`Action`、`Hit`。新舊 GLB 的 15 骨休止矩陣、階層、inverse bind 矩陣、四段動畫的時間和採樣資料、蒙皮權重完整吻合。逐幀最低點落在距地約 0–20 mm。[角色逐幀量測](rig-check.json)
