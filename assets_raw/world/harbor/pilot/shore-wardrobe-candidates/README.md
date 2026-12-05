# 港外 1–5 級服裝與磨刀匠候選

G14 旅裝背心、G15 河灘靴均按五職既有 Tripo 衍生 Blender 主檔的身形與骨架貼合。各職的 `wardrobe-fit.blend` 保留可編輯身體、骨架與服裝，`g14-vest.glb` 與 `g15-boots.glb` 各只匯出裝備及其骨架。背心的褐色面料、三道黃銅扣、側束帶與背部交叉接縫，以及河灘靴的青色靴口、外側扣和鞋底紋，取自港外 1–5 級原創三視稿。

磨刀匠的 `gate-armorer/gate-armorer.blend` 與 `gate-armorer/gate-armorer.glb` 由專屬三視圖經 Tripo 生成，再用 Blender 減面、壓貼圖、量身校骨與製作 Inspect 動作。灰鬚、皮圍裙和後背 X 帶沿用三視圖設計。Tripo 生成結果有額外的腰包，皮革光澤與手部工作動作待正式遊戲相機校正。[三視圖與原始檔紀錄](../../incoming/gate-armorer/README.md)

## 規格驗證

| 資產 | 版本 | 三角面數 | GLB 大小 | GLB 結構 |
|---|---:|---:|---:|---|
| G14 旅裝背心 | 五職各一 | 832 | 85,572–87,408 B | 15 關節、1 材質、頂點色 |
| G15 河灘靴 | 五職各一 | 880 | 93,660–95,652 B | 15 關節、1 材質、頂點色 |
| 磨刀匠 | 一份 | 11,000 | 3,575,084 B | 15 關節、1 材質、3 張內嵌貼圖、Inspect 動作 |

`validate_glb_asset.py` 的 accessory 檔案 10/10 通過，hero 檔案 1/1 通過。另讀回 GLB 的 JOINTS_0、WEIGHTS_0、Root_Hero 和雙手 Grip 節點。Blender 逐幀取樣確認五職 G14 和 G15 隨跑步骨架移動，且五職 G14 隨技能姿勢變形。

Blender 三視檢視仍能看到貼身裝備邊緣與原服裝重疊，肩部較明顯。遊戲換裝時須處理原來受覆蓋的衣甲區塊，並用正式相機檢查五職的待機、走跑及技能動作。遊戲相機、MCP 操作與獨立評分均待驗。

建置使用 Blender 5.2，將 `--source` 指向該職已校骨的 Blender 主檔並提供新的輸出資料夾。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_wardrobe_candidates.py -- --source path/to/hero.blend --output path/to/new-candidate
```
