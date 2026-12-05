# 磨坊木材與屋瓦候選

從既有 [route-landmarks.blend](../../route-landmarks.blend) 打開同一個磨坊，在 `Mill_HalfTimber`、`Mill_Shakes` 和 `Mill_Paddles` 換成新材質。先做一種深橡木的 [原圖](mill-side-before.jpg)／[單材質樣張](mill-side-wood-sample.jpg)，確認細條壓紋消失。樣張的深橡木偏暗，完成版已修正其色彩轉換，再套用亮木和屋瓦。

- **深橡木及亮雪松**沿各根梁、輻條和輪板自己的長軸安排色紋。不同部件有獨立的色差，倒角略提亮。將細紋留在底色，移除了原先造成規律浮紋的法線貼圖。
- **青綠屋瓦**保留原瓦片輪廓，改用較低頻的藍綠色塊及瓦片間的冷暖變化。粗糙度維持霧面，亮雪松的倒角保留較柔和的高光。

| 鏡位 | 前後圖 | 眼點與目標，Babylon 公尺座標 |
| --- | --- | --- |
| 正式距離水輪側面 | [原版](mill-side-before.jpg) · [候選](mill-side-after.jpg) | `(14.55, 2.65, 36.75)` → `(6.38, 1.62, 37.35)` |
| 磨坊正面斜看 | [原版](mill-front-before.jpg) · [候選](mill-front-after.jpg) | `(7.80, 4.55, 27.75)` → `(6.90, 1.50, 37.10)` |

本機 Chrome 直接執行港口 `startHarbor`，以路由切換原始與候選地標 GLB。畫布 1525×763，垂直視角 0.68 弧度，光照、霧、玩家參考位置 `(9.6, 0, 38)` 與水輪初始相位相同。水輪側視取景依[固定鏡位紀錄](../../../../../docs/qa/harbor-route-20261203/shore-fixed-inspection.md)。這批是背景瀏覽器實際渲染的材質對照，正式可見 MCP 審查與評分另行驗收。

可編輯 [Blender 候選](mill-material-study.blend) 和 [Babylon 候選 GLB](mill-material-study.glb) 保留既有地標的場景階層。四張新底色貼圖都是內嵌 256×256，GLB 為 2,300,216 位元組。Babylon 讀回輪心為 `(6.38, 1.62, 37.35)`。[逐節點三角面比較](geometry-comparison.json)逐一校對原 GLB 的父子關係、矩陣及三角形頂點。原合併地標 GLB 已有 16,248 個三角面，其中磨坊三個網格合計 12,930。這次保留輪心、輪廓、水輪和地標碰撞所用三角面，因此整包仍超出單件 `architecture` 的 12,000 面預算。石灰牆與基座仍可見原本的表面起伏，細部光澤待獨立評審於同一版遊戲畫面裁決。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_mill_material_study.py
```
