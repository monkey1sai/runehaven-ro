# 港外 1–5 級怪物與隨從模型

此紀錄提供 Blender 母檔、輸出 GLB、可重跑的規格檢查與模型動作觀察。檔案雜湊與檢查項目見 [GLB 檢查結果](glb-audit.json)。

| 資產 | 遊戲候選檔 | 模型檢查 |
| --- | --- | --- |
| 石臼甲蟲 | [creature.glb](../../../assets_raw/world/harbor/pilot/millstone-beetle/creature.glb) | 六足仍各自綁骨。左右硬殼各有鉸鏈，兩側各有兩片重疊的青綠色尖葉翼膜。閉殼時翼膜收納在甲下。14,992 三角面，2 個材質。 |
| 荊背獸 | [briarback.glb](../../../assets_raw/world/harbor/pilot/tripo-briarback/briarback.glb) | 以核准三視圖校對，背上保留三根琥珀色棘刺。12,882 三角面，1 個材質。 |
| 纜樁鷺 | [creature.glb](../../../assets_raw/world/harbor/pilot/mooring-heron/creature.glb) | 25 根骨骼控制三段頸、雙翼、尾羽、腳與趾。12,000 三角面，1 個材質。 |
| 骷髏隨從 | [minion.glb](../../../assets_raw/world/harbor/pilot/shore-quality/minion.glb) | 延用既有骷髏外觀。跑步軌驅動雙腿，揮擊軌驅動持劍前臂。12,140 三角面，2 個材質。 |

## 可重放的動作檢查

- 石臼甲蟲的 `Action` 取第 1、10、14、37 幀重放閉殼、半開、全開、復位。對應片段進度為 0、9/36、13/36、1。全開維持至第 25 幀。用同一斜側鏡位確認兩片薄翼的尖端、葉脈和開合，觀察尾部切面是否從半開露出。[新版與舊版正交對照](beetle-wing-comparison.jpg) · [舊版 4da2432b 四幀留檔](beetle-orthographic.jpg)
- 纜樁鷺站在渡口既有 `shore-mooring-slack` 的高樁頂。位置由渡口配置換算，木樁頂心在遊戲世界約為 (2.8981, 1.2110, 66.2891) m。沿用正式遊玩距離、FOV 和高度，將鏡位對準這根樁。以 `Action` 第 1、15、29、35、46 幀檢查站樁、探頭、離樁、落足、復位。[棲位與鏡位資料](../../../src/scenes/harbor/model-stage-heron-perch.json)
- 荊背獸有同一 GLB 的磨坊測試紀錄。該輪 Chrome 操作看到衝撞造成 360 點傷害，仍待驗證閃避與現行切片的畫面表現。[磨坊衝撞截圖](../../../assets_raw/world/harbor/pilot/tripo-briarback/evidence/mill-charge-2.jpg)
- 骷髏隨從的磨坊試演可和死靈法師並列播 `Run`，或面向荊背獸播 `Action`。兩組沿用磨坊取景與候選模型，遊戲內跟跑、出手和返回玩家身邊仍由 MCP 操作確認。

同一組 Blender 正交渲染用色值檢查，甲蟲閉殼和復位皆未找到符合青綠翼膜顏色的像素，半開 4,801 像素，全開 14,852 像素。半開尾端仍可見窄小石色輪廓，主要灰色切面已退到翼膜下。色值計數供同鏡位回歸比較，實際遊玩距離的葉脈可讀性仍須在 Babylon.js 取證。

在專案根目錄執行以下指令可檢查面數、內嵌貼圖、材質、落地尺寸、綁骨、動作名稱和必要骨骼軌。檢查器也會驗證甲蟲左右各自鉸接、半開與全開的旋轉幅度不同、翼膜從收納展至全開後回到原值。

```powershell
python tools/asset_pipeline/audit_shore_creatures.py
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/verify_heron_mooring.py
```

纜樁鷺與木樁都是從試演所用的 GLB 重匯入 Blender。檢查逐格將左右腳趾和足底蒙皮網格投影到真實樁頂，測量整個 `Action` 的 46 幀。落足幀左右腳最低支撐點距木面 −6.99 mm、−0.30 mm，空中幀為 +85.01 mm、+91.70 mm。負值表示腳趾略切進木面，最深為 14.23 mm。站立和探頭幀左右腳最低點分別為 +10.78 mm、−6.27 mm。[逐階段量測與兩個 GLB 雜湊](heron-mooring-contact.json)

正式相機的視覺判讀、獨立模型評分及 MCP 實玩仍待整合後驗收。
