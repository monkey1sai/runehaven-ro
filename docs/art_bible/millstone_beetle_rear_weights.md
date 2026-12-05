# 石臼甲蟲後足蒙皮候選

以 `3a0d7cfe` 為基底，從左右後足實際落地的足爪頂點沿網格邊搜尋，依距離漸退到原權重。左側調整 49 個頂點，右側 43 個。重新識別的足底區域平均為 92% 同側末足骨與 8% 同側脛節，身體權重降為零。舊版足底左右約有 39–41% 綁到身體，末足骨各約 25%。骨長、網格位置與拓樸、材質、貼圖和四段動畫逐位元一致。

## 同一求解器比對

用固定世界座標接觸求解器 `79b434a`、相同 3.65 m/s 路徑及 Babylon.js 蒙皮，在原試演磨坊道路以 120 Hz 量測。第一次以求解器原有判則識別足底，第二次在同一求解結束後單獨量測前版的相同足底頂點索引。第二次的最長連續支撐滑距如下。

| 路徑 | 舊版左右後足最差滑距 | 新版左右後足最差滑距 |
| --- | ---: | ---: |
| 直行 | 36.0 mm | 2.2 mm |
| 左轉 90° | 115.5 mm | 7.5 mm |
| 右轉 90° | 69.4 mm | 14.2 mm |

三條路徑中，新版的固定足底樣本在支撐期離地 4.0–7.1 mm。依求解器自動識別的完整足底量測，最大目標誤差為 0.2 mm。兩種量法採樣範圍不同。用磨坊遊戲鏡位另擷取 `Idle` 和 `Hit` 各 8 個姿勢，對照模型位置 112×105 像素區域，所有畫面相同。膝面的翻折仍需另外驗收。

## 重建

用 Blender 5.2.2 指定前版母檔，並輸出至新資料夾。

```powershell
blender --background --factory-startup --python-exit-code 1 `
  --python tools/asset_pipeline/refine_harbor_beetle_rear_weights.py -- `
  assets_raw/world/harbor/pilot/shore-quality/millstone-beetle-run/creature.blend <new-output-folder>
python tools/asset_pipeline/validate_glb_asset.py `
  <new-output-folder>/creature.glb --kind creature --root-name MillstoneBeetle --json
```

候選 GLB SHA-256 是 `2051b4e2617f257ecdf9fb901de21b2c07eb62ca120ad1e5b677cb783b663a8d`。正式規格檢查通過，共 14,992 三角面、2 個材質、3 張內嵌貼圖。

獨立評審以正常試演的相機與原有 Run 動作，對兩個版本各跑一次起步、轉向、急停及受擊，記錄 47.56 秒。新版後足在轉向仍有貼地掃動，接觸維持 6/10。保留這份可編輯母檔供後續配合轉身步伐調校。遊戲試演繼續採用 `3a0d7cfe`；上文的毫米數值適用於實驗用足部求解器。
