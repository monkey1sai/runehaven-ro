# 骷髏隨從揮擊候選

在[原骷髏母檔](../skeleton-minion.blend)的 `Action` 裡重做預備、下斬和收劍。預備時短劍從肩側往外帶，左腳向前約 21 cm，右腳留在原地。出手時骨盆向目標前移約 14 cm，持劍手向前下方伸展，收勢時左腳與劍回到原站姿。片段起訖姿勢與原版一致。

GLB SHA-256 `5dd6ae59295d97a9612d422398d95cc997de7522a20d1eaea0ce3c16973e8867`。模型、蒙皮、骨架、材質及 `Idle`、`Run`、`Hit` 的匯出資料與 [e835b341](../minion.glb) 相同。`Action` 仍為 30 fps，從第 1 格開始、第 30 格復位。第 14 格沿用磨坊程式的擊中時點。此候選不改遊戲的跟隨、移動、傷害與延遲規則。

以 [逐格量測](action-check.json) 核對右腳全段維持地面、左腳在第 9 到 21 格定足、劍尖於第 14 格到達最前。Babylon.js 磨坊正式鏡位對照 27.6%、44.8%、55.2%、69.0% 四個姿態，使用相同荊背獸及相機設定。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/refine_harbor_minion_action.py -- assets_raw/world/harbor/pilot/shore-quality/skeleton-minion.blend .local/minion-action
python tools/asset_pipeline/validate_glb_asset.py .local/minion-action/minion.glb --kind creature --root-name Skeleton_Minion
```
