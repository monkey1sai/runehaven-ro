# 荊背獸 Tripo 遊戲候選

[可編輯 Blender 母檔](briarback.blend) · [Briarback GLB](briarback.glb) · [核准圖、基底與候選三視圖](evidence/briarback-turnaround.png) · [五段衝頂姿勢](evidence/briarback-charge.png)

Tripo 多視圖基底保有三根前高後低的琥珀背刺、重疊苔蘚肩甲、短獠牙及四足。保留這些輪廓與 UV，將明顯錯開的前後蹄位校到自然站姿，略加厚下腿與肩甲外輪廓。降低材質金屬感與強反光以保留手繪塊面。以原荊背獸的 17 骨結構與四段動作接線，重新擬合骨點和權重。

| 驗項 | 結果 |
| --- | --- |
| 規格 | 12,882 三角面、1 個 PBR、3 張內嵌 1024² 貼圖、4,170,936 bytes。Blender 高 1.29 m，四足落地，正面朝 −Y。 [檢核輸出](evidence/validation.json) |
| 蒙皮 | 17 骨。每個頂點正規化到最多 4 根骨；前後四足各三根骨。Idle／Run／Action／Hit 獨立播放。 |
| 動作 | 第 9 幀壓低肩頸，頭骨高度 .468 m。第 15 幀前撲頂擊，頭骨升至 .884 m 並向前 .335 m。逐幀讀取 GLB 蒙皮最低點，Idle、Action、Hit 在地面，Run 在 0–.027 m。 [姿勢取樣](evidence/rig-audit.json) |
| 隔離磨坊 | 本機 1440 × 900 的 Chrome 由正式建角選單建立臨時野蠻人，前往磨坊並按挑戰。替換資產回應 HTTP 200，頁面錯誤 0，正常鏡距可辨出背刺、肩甲與頭肩變化，最後 UI 顯示受傷 360。 [壓低蓄力](evidence/mill-charge-2.jpg) · [抬頭](evidence/mill-charge-3.jpg) · [命中後](evidence/mill-charge-4.jpg) · [試演資訊](evidence/mill-preview.json) |

磨坊試演用現有 Babylon.js 與正常遊戲相機，在隔離本機站以相同資產 URL 載入候選。正式站及本機正式遊戲資產仍是現行版本。正式鏡頭取樣不含長時間效能與避開圈的情境。三視圖仍可見顏色與刻痕細節差異，完整模型階段需交獨立評審。

## 重建

原始取 `assets_raw/world/harbor/incoming/briarback/tripo_base.glb`，SHA-256 `69f224966a6479c17eac3522d43436e707d2c9eb2b7012344555cae197dbca95`。原始包含 4,865,614 面、三張 8K 貼圖與 Meshopt 壓縮。先用專案既有 GLB 工具 `d2922b812295426bdc3fcb711d8ac1b921835659` 的未綁骨中間模式，解碼、保留 UV 並減至 12,892 面。該步輸出仍是基底，正式規格檢查在綁骨後執行。

```powershell
$optimizer = 'D:/path/to/glb-mill-acceptance/tools/asset_pipeline/optimize-glb.mjs'
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$source = 'assets_raw/world/harbor/incoming/briarback/tripo_base.glb'
$reduced = '.local/briarback-reduced.glb'
$output = '.local/briarback-reproduction'
node --max-old-space-size=4096 $optimizer $source $reduced --experimental --no-quantize --kind creature --ratio .00265 --simplify-error .035 --max-texture 1024 --texture-format png
& $blender -b --factory-startup --python-exit-code 2 --python tools/asset_pipeline/build_harbor_tripo_briarback.py -- $reduced $output
python tools/asset_pipeline/validate_glb_asset.py "$output/briarback.glb" --kind creature --root-name Briarback --json
```

Blender 5.2.2 使用新目錄重跑，GLB 與候選同為 SHA-256 `8765d71db0047fdeaa9e3328d437e760eba0344af7a9c67cf162ad072abf39ed`。
