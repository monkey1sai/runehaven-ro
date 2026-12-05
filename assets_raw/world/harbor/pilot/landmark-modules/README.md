# 港口獨立地標候選

城門、磨坊和渡口依現有地標分組各自匯出和請求，可分別載入、擺放及釋放。磨坊包含原建築、屋瓦與水輪。這組候選以[材質研究母檔](../mill-material-study/mill-material-study.blend)為來源，原有合併版及材質比對仍可用。

| 建築模組 | 三角面 | 位元組 | PBR 材質 | Babylon 世界放置點（X、高度、Z） |
| --- | ---: | ---: | ---: | --- |
| [城門](city-gate.glb) | 2,044 | 766,328 | 9 | `(0, -0.40, 6)` |
| [磨坊與水輪](watermill.glb) | 11,446 | 1,545,748 | 10 | `(3.01, -0.51, 38)` |
| [渡船與岸燈](ferry-landing.glb) | 1,274 | 468,724 | 10 | `(6.14, -0.90, 64.63)` |

三件各通過[正式 `architecture` 驗證](architecture-validation.jsonl)，皆在單件 12,000 三角面、3 MiB 內。建築沒有 1–2 個材質的限制，該限制適用人形和怪物。每件六張貼圖均內嵌 256×256。各模組在自己的座標中最低點為 0 m，原本低於岸面的基座和船底由世界放置點還原。各檔各自封裝貼圖會重複收錄共用圖集，三檔合計 2,780,800 位元組，尚未測試遊戲整場載入／效能。

磨坊只去除四壁輪廓內 106 塊瓦的下蓋與底部倒角，共 1,484 個三角面。外露出簷、瓦頂、牆、輪、橋與道路均使用原位置及表面。匯出時以原研究 GLB 比對，所有非屋瓦三角面和子節點矩陣完全相同，屋瓦保留原三角面的子集。磨坊仍帶 `Mill_Wheel`，放回場景後輪心應位於 `(6.38, 1.62, 37.35)`。

## Babylon 載入

使用 [landmark-modules.json](landmark-modules.json) 的三個 URL 與放置點，逐一 `ImportMeshAsync`。沿用港口的 Y 軸 `Math.PI` 包裝節點，在完成旋轉後以表中的世界座標平移。如果在共用旋轉節點的子層設定局部位置，局部座標為 `(-X, 高度, -Z)`。將三批 mesh 合併交給原有材質、陰影及相機防遮擋程式，路徑與碰撞資料仍取自既有路線。

[水輪側面原材質研究](mill-side-study.jpg) · [獨立模組版](mill-side-module.jpg)


[磨坊正斜原材質研究](mill-front-study.jpg) · [獨立模組版](mill-front-module.jpg)

相機沿用[材質研究中兩個鏡位](../mill-material-study/README.md)，以本機隔離 Chrome 的 WebGL 2 載入。三次獨立資產請求均回傳 HTTP 200，頁面與主控台無錯誤，水輪中心與參考相同。以正式相機防遮擋程式比對城門、磨坊和渡口的九個玩家位置、各 16 個方位與三個距離，432 組鏡臂縮放值的最大差為 0。[取樣結果](camera-probe-comparison.json)只涵蓋這些相機位置。完整獨立實玩及評分仍待驗收。

## 重建

可編輯 [Blender 場景](harbor-landmark-modules.blend)保留原世界擺位，以三個 `Route_` 根節點分組。用正規化原點輸出個別 GLB 時，場景重建依清單加回放置點。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_landmark_modules.py
Get-ChildItem -LiteralPath assets_raw/world/harbor/pilot/landmark-modules -Filter *.glb | ForEach-Object {
    python tools/asset_pipeline/validate_glb_asset.py $_.FullName --kind architecture --json
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```
