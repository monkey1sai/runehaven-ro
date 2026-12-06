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

## v2 雙匕首出手

磨坊相機原先難從雙刃位置分辨蓄力、出刀和收勢。這版先壓低重心蓄力，右手順著胸肩轉向斜斬，左肘收在身前隨後接刃。雙腳沿用原動畫的腳踝位置和腳掌朝向。`Action` 的每幀最小離地高度在 −3 至 +3.5 mm，四段動畫的起訖時間與原版相同。`Idle`、`Run`、`Hit` 的逐通道採樣資料，以及網格、材質及骨架的靜態資料都與原版相同。`Action` 中原先固定的部分骨骼旋轉改為逐幀採樣。場內命中時機仍由遊戲戰鬥系統決定。

以 `8598f90` 的同路徑母檔作為輸入，從 Git LFS 取回實體並另存到 `.local/assassin-v1.blend`。修正腳本會檢查輸入 SHA-256。原版 GLB SHA-256 為 `41949ffe34b6e387978954633f9c91703eb52901874423582a1ebd0003a1e7f2`，本版為 `42f22f1bf65a5eb88411e0ecfbec113d19880ee41d7c47a3b4156e561de00381`。在可見 Chrome 中以正式磨坊相機固定取景，兩種主手裝備分別比對 `Action` 的 25%、50%、75%，兩種配裝均使用左手匕首。固定取景供視覺複評，完整實玩另行驗收。

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --threads 3 --python-exit-code 1 --python tools/asset_pipeline/refine_assassin_action.py -- `
  .local/assassin-v1.blend .local/assassin-v2
python tools/asset_pipeline/validate_glb_asset.py .local/assassin-v2/assassin.glb --kind hero --json
```
