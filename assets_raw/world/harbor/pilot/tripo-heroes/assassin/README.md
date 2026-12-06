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

## v3 穿刺與副手接刃

大陸手機側視角實打顯示，先前主手刀尖在出刀時偏離目標方向 0.43 m，副手又向外張開。這版下沉蓄力後把右臂送向正前，左肘回收護身。以 Blender 模型座標量測，`Action` 第 15 幀兩套主手的刀尖前伸 0.870／0.879 m，離前向中線 14／19 mm，副手於第 19 幀向前接刃。雙腳沿用原動畫的腳踝位置和腳掌朝向。`Action` 的每幀最小離地高度在 −3 至 +3.5 mm，四段動畫的起訖時間與原版相同。`Idle`、`Run`、`Hit` 的逐通道採樣資料，以及網格、材質及骨架的靜態資料都與原版相同。`Action` 中原先固定的部分骨骼旋轉改為逐幀採樣。遊戲戰鬥系統決定命中時機及射程。

以 `8598f90` 的同路徑母檔作為輸入，從 Git LFS 取回實體並另存到 `.local/assassin-v1.blend`。修正腳本會檢查輸入 SHA-256。原版 GLB SHA-256 為 `41949ffe34b6e387978954633f9c91703eb52901874423582a1ebd0003a1e7f2`，本版為 `ff3c129ffce740e2a42b01126e00b6550dbd093ac9c72271753ed52f349c2535`。由獨立實玩以磨坊路線近距離交戰複驗。

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --threads 3 --python-exit-code 1 --python tools/asset_pipeline/refine_assassin_action.py -- `
  .local/assassin-v1.blend .local/assassin-v3
python tools/asset_pipeline/validate_glb_asset.py .local/assassin-v3/assassin.glb --kind hero --json
```

## v4 副手刃鋒

在 v3 的副手鋼刃頂點色上加冷銀色刃緣，兩面靠近斜刃較亮，劍面保留原灰藍明度，從披風和地面陰影前經過時仍可辨認。沿用原有共用武器材質。比對 GLB 確認只有副手鋼刃的 `COLOR_0` 數值改變，握柄、護手、主手、網格輪廓、骨架和四段動畫資料均與 v3 相同。輸出 GLB SHA-256 為 `9c6a40d4eb9f0a1307d930c8cf93cd963d3b876fc82743563f41c554d29e349f`。

```powershell
& $blender -b --factory-startup --threads 3 --python-exit-code 1 --python tools/asset_pipeline/refine_assassin_offhand_edge.py -- `
  .local/assassin-v3/assassin.blend .local/assassin-v4
python tools/asset_pipeline/validate_glb_asset.py .local/assassin-v4/assassin.glb --kind hero --json
```
