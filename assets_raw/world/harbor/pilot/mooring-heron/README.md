# 纜樁鷺

1–5 級纜樁鷺的可編輯 Blender 骨架與待驗收遊戲資產。母模為 Tripo HD 3.5 Detailed 多視圖 GLB，SHA-256 為 `83993871f695e5eeb86a9c92c16abb71f77cf2dcec952a46ac69aeb5478959ea`。保留原模型的藍灰羽毛、青色羽帶、象牙胸羽及長喙。

- `creature.blend` 已內嵌工作貼圖。骨架有三段 S 形頸、雙翼、尾羽、雙腿、八根趾節。動作軌涵蓋警戒、快步、啄擊後收翅落樁、伏身抓樁及受擊。
- `creature.glb` 保留 `MooringHeron` 根節點和 `Idle`、`Run`、`Action`、`Hit`，站高約 1.6 m，12,000 個三角面、1 個 PBR 材質及三張內嵌貼圖。材質合併圖為 768 × 768，顏色與法線各為 1024 × 1024。檔案 3,852,628 bytes，SHA-256 為 `b2682feeff2f625e6750230a5b541814194403f5f81bb047e7bc7c8682c658e2`。
- `Action` 從第 1 幀算起，第 15 幀雙腳站穩啄刺，模型最低點 −0.8 mm。第 29 幀收翅往下，最低點仍高於接觸面 92 mm。第 35 幀伏身趾握，最低點達接觸面 0 mm。整合時須將實際樁頂與該接觸面對齊。

重建時，在 repo 根目錄下以 Blender 5.2 執行下列指令，輸出目錄須為新目錄。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_tripo_creature.py -- assets_raw/world/harbor/incoming/mooring-heron/tripo_base.glb tools/asset_pipeline/creature_layouts/mooring-heron.json .local/mooring-heron
python tools/asset_pipeline/validate_glb_asset.py .local/mooring-heron/creature.glb --kind creature --root-name MooringHeron --json
```
