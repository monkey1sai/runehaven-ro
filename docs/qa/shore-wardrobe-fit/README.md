# 港外五職衣靴貼合檢查

先以 `919a5ea` 的衣靴為基準，從同一批角色來源重建五職 G14 背心與 G15 河灘靴。聖騎士採用同骨架、含晨光權槌的候選母檔。新版依身體截面和肩部表面安排背心空間，保有 V 領、黃銅扣、交叉背線與青綠飾片。靴筒從各職腳踝鄰近頂點取得膝部的權重，鞋底繼續跟隨腳骨。共用的內嵌 PBR 貼圖使黃銅、布料和皮革具有不同的粗糙度與金屬度。

前景 Chrome 在野蠻人 Run 25% 觀察到原鞋鞋尖從 G15 鞋底露出。回查五職發現舊靴底離地 9 mm，原鞋可伸到地面。每隻新靴的鞋底依原鞋最低點下移 2.5 mm，沿用原來的鞋長、鞋寬和骨架權重。野蠻人另收下兩層上背邊緣；德魯伊背心沿用 `cbe59a3`。

## 可重放的檢查

`fit-check.json` 比較前景驗收用的 `cbe59a3` 和修訂版。先以 Blender 原始四段動畫的網格相交計算衣靴接觸，每幀每個服裝面計一次，袖孔和靴口內襯的接觸也會列入。肩區是靜止位置高於肩骨起點下方 0.10 m 的背心面。再於 Run 25% 與整段 Run 的各整數幀，從腳骨正面往原鞋尖取樣點發射射線，統計在射線抵達原鞋尖前未被新靴遮住的點。五職共取樣 477 個鞋尖頂點。

| 職業 | 逐幀取樣 | 最多露出的原鞋尖頂點（左／右） | 肩區相交面次 | 靴相交面次 | 四段動畫最低靴底 |
|---|---:|---:|---:|---:|---:|
| 刺客 | 115 | 9／9 → 0／0 | 1,685 | 5,551 → 6,802 | −6.4 mm |
| 野蠻人 | 126 | 0／4 → 0／0 | 3,593 → 3,341 | 6,929 → 5,165 | −17.5 mm |
| 德魯伊 | 134 | 10／5 → 0／0 | 3,563 | 10,365 → 6,472 | −23.4 mm |
| 死靈法師 | 126 | 0／6 → 0／0 | 1,656 | 5,670 → 2,016 | −17.1 mm |
| 聖騎士 | 126 | 14／10 → 0／0 | 2,148 | 6,875 → 3,818 | −8.6 mm |

五職待機時靴底低於地面 5.2–6.7 mm。德魯伊全動作最低達 −23.4 mm，實機應留意地表遮擋。刺客新靴的相交面次增加，正前方鞋尖取樣均已遮住，仍應以遊戲鏡頭跑步驗收靴口與外側輪廓。

`assets-check.json` 記錄五件角色、十件衣靴及本機荊棘指環的 GLB 規格與 SHA-256。各職的主、副手主武器是 `Grip_R` 下的 `Gear_primary` 與 `Gear_alternate`，聖騎盾和刺客副刃是 `Grip_L` 下的 `Gear_offhand`。兩階指環共用既有造型，同檔通過配件規格。衣靴每件保留 15 骨骨架與正規化蒙皮、單 PBR 材質、內嵌粗糙度及金屬度貼圖。G14 有 860 或 888 個三角面，G15 為 880 個。

野蠻人和德魯伊的背心另用 `--clear-shoulder-armor` 調整。此版將肩帶往頸側收窄，左袖孔為肩甲留出空間，並以畫面可讀的深淺前片、雙縫線、三道黃銅扣與交叉側束帶還原概念圖。背心以 860 個三角面保留這些細節。評審可在遊戲中穿脫比較肩飾是否仍完整，以及轉身和出招時肩帶是否貼合。

```powershell
$Blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$Pilot = 'assets_raw/world/harbor/pilot'
& $Blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_wardrobe_candidates.py -- --source "$Pilot/shore-quality/paladin.blend" --output .local/paladin-fit-next
& $Blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_wardrobe_candidates.py -- --source "$Pilot/tripo-heroes/druid/druid.blend" --output .local/druid-fit-next --clear-shoulder-armor
& $Blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_wardrobe_candidates.py -- --source "$Pilot/barbarian/barbarian-game.blend" --output .local/barbarian-fit-next --clear-shoulder-armor --trim-back-edge
& $Blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/check_harbor_wardrobe_fit.py -- --baseline 'path/to/cbe59a3-wardrobe' --candidate "$Pilot/shore-wardrobe-candidates" --output .local/wardrobe-fit-next.json
python tools/asset_pipeline/validate_glb_asset.py "$Pilot/shore-wardrobe-candidates/paladin/g14-vest.glb" --kind accessory --json
```

## 實機評審待確認

同一 Run 25% 正面對照已在 Blender 看見野蠻人棕色鞋尖被黑色底紋完整遮住。Action 50% 後斜角對照仍可看到野蠻人上背有短浮邊，修邊後肩區相交面次減少約 7%。聖騎士上半身需同時檢查武器與盾牌轉動。五職以正式鏡頭檢查穿脫、起步、轉身、出手、屈膝及落腳。高立領與完整肩片的參考圖吻合度，以及新靴在正式引擎的表現，仍待獨立評審確認。
