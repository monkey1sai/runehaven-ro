# 石臼甲蟲半開弱點候選

以前版石臼甲蟲 `df574446` 為基底。兩片硬殼只在 `Action` 第 10 幀增加開角，兩側前緣的膜片延伸到眼睛外側的殼緣。半開會先露出窄帶，進入全開後才展現完整膜片。前版的臉與琥珀色眼睛、六足、全開角度、收殼時序、兩套材質與貼圖沿用。

## 從可編輯母檔重建

使用 Blender 5.2，輸入前版 `millstone-beetle-surface/creature.blend`，其 SHA-256 為 `b0387b7e4e0c3807e3335b5b81e6431d5aede8cc844bf0f32c8193e66ff86937`。指令中的輸出資料夾必須是尚未建立的新位置。

```powershell
blender --background --factory-startup --python-exit-code 1 `
  --python tools/asset_pipeline/refine_harbor_beetle_front_window.py -- `
  <source-folder>/creature.blend <new-output-folder>
python tools/asset_pipeline/validate_glb_asset.py `
  <new-output-folder>/creature.glb --kind creature --root-name MillstoneBeetle --json
```

候選 `assets_raw/world/harbor/pilot/shore-quality/millstone-beetle-front-window/creature.glb` 的 SHA-256 為 `4901dc052e28cbc83e005b94a89a90c047bf3137ec42a07e80462b1dc80fbd55`。規格檢核通過，共 14,992 三角面、2 個材質與 3 張內嵌貼圖（1024²、1024²、896²）。保留 `Idle`、`Run`、`Action` 和 `Hit` 動畫。

## 同鏡位比對

用 Babylon.js 磨坊遊戲鏡位載入 `df574446` 與候選，模型固定在 `12.90, 0.00, 43.00`，從 0° 和 75° 擷取 `Action` 0%、25%、36%、100%。各方向在固定 108×107 像素區域計數，使用 `G−R ≥ 18`、`B−R ≥ 17`、`|G−B| ≤ 24`。此計數用來輔助同鏡位目視比對。

| 方位 | 0% 閉合 | 25% 半開 | 36% 全開 | 100% 復位 |
| --- | ---: | ---: | ---: | ---: |
| 0° | 0 → 0 | 19 → 154 | 381 → 553 | 0 → 0 |
| 75° | 0 → 0 | 267 → 512 | 902 → 1045 | 0 → 0 |

正面半開時，青色膜位於臉兩側與甲殼之間；全開時依然能看見膜片分層與足爪。候選的技術檢查與作者同鏡位取證已完成，最終採用由獨立評審決定。
