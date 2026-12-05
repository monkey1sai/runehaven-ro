# 死靈法師獨立裁片候選

依[已核准三視圖](../../../../../../docs/art_bible/hero-necromancer-turnaround.png)實際裁掉主體的舊肩殼、外袍面與書袋表面。肩、左右前襬、左右後襬與書袋都是各別可編輯的 Blender 網格，背襬由腰線落到兩個分開的尖端，前襬抬高露出膝部。袍片有內襯、金色斜紋與封邊，書袋共用武器的頂點色材質，新增了有厚度的翻蓋與五片硬扣結構。

衣片使用原有 Torso／Shoulder 或 Pelvis／Hip／Knee 蒙皮，匯出使用同一個骨架與兩個材質。保留武器節點 `Grip_R`、`Gear_primary`、`Gear_primary_Mesh`、`Gear_alternate`。

由 repo root 執行。首個輸入為 `d6f8c116b582913f8c4b09d1e04afe95c74e16f6` 的 Blender 母檔，第二個輸入是原[Tripo Detailed 分片](../../../../../../docs/art_bible/necromancer_detailed_coat.md) GLB (`f6221e243b14b1e669883ebd7c28243790bc520b01449608948b82adaf28f536`)。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/tailor_harbor_necromancer.py -- assets_raw/world/harbor/pilot/tripo-heroes/necromancer/necromancer.blend .local/necromancer-tripo-native.glb .local/necromancer-tailored
python tools/asset_pipeline/validate_glb_asset.py .local/necromancer-tailored/necromancer.glb --kind hero --json
```

GLB 規格檢查通過，12,688 三角面、2 個 PBR 材質、3 張內嵌 1024² 貼圖、3,496,744 bytes。SHA-256 `b18964d659c784514992d6e0eef3f91c664be871790fe4fc2282f1e55d149d06`。骨架、逆綁矩陣、四段動作的時間與取樣、兩件原持具與 Detailed 候選逐位元一致。

靜態比對使用同高核准圖與 Blender 正交前側後圖，另縮到 145 px 檢查剪影。四個動作各取五幀，局部幾何檢查仍找出少量身體與外袍相交的面。需要在磨坊正式相機複核 Run、Action 的腿與手、兩主手切換，以及 G14／G15 穿脫。
