# 德魯伊荊籽金核候選

從 `../skill-materials.blend` 取出 `FX_Wrath`。沿用原荊籽的前後長度與錨點，橫向和上下截面各放大 1.43 與 1.55 倍，在同一顆種籽上配置暖金亮面與深琥珀邊緣。兩片葉與前尖的頂點、索引、變換和材質皆逐位元與原 GLB 相同。模型保留 `FX_Wrath`、`Wrath_Seed`、`Wrath_Thorn`、`Wrath_Leaf_L`、`Wrath_Leaf_R`。互動事件與遊戲載入契約沿用原本程式。

| 試演版本 | GLB SHA-256 |
| --- | --- |
| 既有荊籽 | `595d35c8751b2b90157d5853cd17266aededac1dc7059f24c0f14ef8f404fac1` |
| 金核候選 | `5cc0aebfe2df3a0ad73772a1e43c86e1c0c023fd4643fba0523c7c44de3449a2` |

金核候選通過 `validate_glb_asset.py --kind skill`（102 個三角面，14,268 位元組）。可編輯母檔是同目錄的 `wrath.blend`，由 `tools/asset_pipeline/build_wrath_gold_core.py` 重建。

正常本機模型試演選「磨坊技能 → 德魯伊荊籽」，再從「荊籽外觀」切換既有荊籽／金核候選。每次切換後按「技能出手」或「技能命中」，證據列可核對 GLB SHA-256、事件時間和末端距離。在正式遊玩鏡位與原始事件座標下，比對綠背甲上的金核辨識度。
