# Tripo 手動交接

這裡收使用者選定的 Tripo 原始基底。美術審稿看兩張總覽，Tripo 的 Multi-view to 3D 使用各自獨立的三張 PNG。

此專案也可透過 Tripo Studio 官方 MCP 連線。Codex 使用專案級 HTTP 端點 `https://msapi.tripo3d.ai/mcp` 與瀏覽器 OAuth，憑證由 Codex 管理。此次授權涵蓋連線和唯讀工具探索。試點停在審圖；使用者可在網頁手動生成並交回 GLB，若改為委託 Codex 代為生成，先確認核准圖、資產與可用點數。[Tripo 官方連線指南](https://www.tripo3d.ai/product-doc/mcp/mcp-guide)

| 試點 | 審稿總覽 | 上傳用圖片 | 選好後放置的檔案 |
|---|---|---|---|
| 野蠻人 | [三視圖](concepts/barbarian/turnaround.png) | [前](concepts/barbarian/front.png) · [側](concepts/barbarian/side.png) · [背](concepts/barbarian/back.png) | `barbarian/tripo_base.glb` |
| 荊背獸 | [三視圖](concepts/briarback/turnaround.png) | [前](concepts/briarback/front.png) · [側](concepts/briarback/side.png) · [背](concepts/briarback/back.png) | `briarback/tripo_base.glb` |

1. 概念圖確認後，在 Tripo Studio 的多視圖模式為每個資產各開一次生成。依正面、實際側面和背面放進對應欄位，保留同一組圖的比例、站姿和朝向。本批兩張側圖的鼻尖皆朝畫面左方，顯示主體左側，放 Left 欄；Right 留空。不要把整張總覽當成一個視角上傳。[Tripo 多視圖說明](https://www.tripo3d.ai/help/features/how-to-use-multi-view-input-effectively)
2. 所選模型或方案提供相應選項時，優先選低面數／乾淨拓樸（Smart Mesh 或 Retopo），開啟貼圖與 PBR，保留 UV，關閉自動綁骨和動畫。選 GLB，附帶完整材質貼圖。若介面以四邊面顯示數量，以 Blender 匯出後的三角面數為最後依據。[Tripo 模型與拓樸選項](https://www.tripo3d.ai/product-doc/model-generation/multi-view-to-3d)
3. 用網頁預覽繞模型一周。野蠻人檢查空手、手臂與腰間留空、肩甲方向及五官；荊背獸檢查四足分離、蹄底平齊、三根背刺接到脊背與肩甲分層。挑輪廓與解剖最完整的一版。
4. 保留下載的 GLB 原始位元組，將選中的檔案命名為 `tripo_base.glb`，放入表列位置後交接。後續 Blender 整理從副本開始，可編輯來源與遊戲匯出檔另存。入件為製作素材，正式港口載入器只接收通過驗收的遊戲 GLB。[整理、預算與驗收](../../../../docs/art_bible/3d_asset_pipeline.md)
