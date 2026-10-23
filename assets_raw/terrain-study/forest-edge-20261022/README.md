# Original forest-edge terrain sample

本作原創草地／土路／林緣小樣；不是天堂原版 tile／sprite 還原。研究依據與採用界線見 `docs/research/lineage-terrain-20261022.md`，製作規格見 `docs/gdd/12_terrain_art_sample.md`。

## 內容

- `textures/T_ForestAtlas.png`：原創 imagegen albedo atlas，sRGB；左上草地、右上泥土、左下石面、右下綠葉。UV 取四象限內緣，避免取樣交界。此生成貼圖未宣稱數學上無縫；重複邊界與遠距 mip 表現需在 Unreal 實機確認。
- `generated/ForestEdge_Original.blend`：32m×32m 母場景，內嵌貼圖；公尺制、Z-up、固定正交鏡頭。來源模組與碰撞 collection 預設隱藏；場景實例獨立顯示。
- `generated/forest-edge-preview.png`：實際 Blender Cycles 1920×1080 渲染；不是 Unreal 截圖。
- `generated/fbx/`：9 個獨立模組，每個 FBX 最多一個 render mesh 和對應 UCX，另包含嵌入貼圖。地面碰撞為頂面 Z=0 的 32m 方形薄盒；土路是純視覺覆層、草叢不阻擋；樹幹與岩石有簡單凸碰撞，樹冠不阻擋角色。
- `generated/placement.json`：原點、單位、軸向、旋轉式、pivot、縮放、相機與每個實例。所有擺放位置由固定 seed 產生。
- `generated/navigation.json`：1m 原創通行格，對 0.4m 角色半徑採保守整格測試；另有至少 3m 寬道路的連續碰撞間距檢查。它不是 classic 原生方向 bit flags，也不取代 Unreal NavMesh／實際角色碰撞。
- `generated/geometry-checks.json` 與 `docs/qa/terrain-study-20261022/validation.json`：幾何及獨立程序 round-trip 證據。

## 重建

在本 worktree 根目錄用 PowerShell：

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --threads 4 --python-exit-code 1 --python tools/terrain/build_forest_edge.py
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --threads 4 --python-exit-code 1 --python tools/terrain/verify_forest_edge.py
```

重建只覆寫這份小樣 `generated/` 內的固定成果；請先另存手動修改的母檔。沒有下載、執行網路內容或讀取金鑰。生成腳本不呼叫外部模型 API。

## Unreal 接合狀態

**尚未在 Unreal 匯入／運行。** 本機 MCP 已載入，但 runtime_report 查詢逾時；引擎與 `.uproject` 路徑仍待提供。沒有建立 `.umap`、設定 bridge 或宣稱實玩完成。

後續在獨立 `/Game/Runehaven/TerrainSample_20261022` 目錄先匯入 `SM_ScaleCube_1m.fbx`，核對寬高深各 100cm，再測非對稱的地面／土路軸向；證實 FBX importer 的軸向／手性轉換後才映射 placement。來源公尺乘 100 是長度換算，不足以證明旋轉和手性正確。Unreal 的 Rotator 使用角度，manifest 使用弧度。

逐模組檢查材質、UV 與 UCX；保留 Import Uniform Scale=1 為待驗起點，勿為了讓畫面看似正常而只縮放 actor 掩蓋單位錯誤。土路／草叢關閉碰撞；樹木的角色碰撞使用 UCX，樹冠遮擋視線／相機策略另行接合。生成 lightmap UV／材質光照選項由實際引擎版本決定，本小樣沒有宣稱具備 lightmap UV 或 LOD。

依 [Epic FBX Static Mesh Pipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/fbx-static-mesh-pipeline-in-unreal-engine)，單一 FBX 多 render mesh 的自訂碰撞存在只讀第一個的限制，因此本小樣逐模組輸出。FBX 版本相容性、Unreal 材質重建、尺度與碰撞仍需引擎內驗證。

## 材質生成紀錄

工具：內建 imagegen，沒有使用 `.env` 或第三方付費 API。原圖與一次修正保留在使用者本機 generated_images；專案採修正後檔案，SHA256 `365D4BB35E4E6850E6E040FD4A4C1E4F52889ABBAEE5D986413DC372AE0D3380`。

初始 prompt：四等分方形 albedo atlas，左上低彩度 olive/sage 草地、右上 ochre 泥土、左下灰色苔岩、右下深綠橡葉；正交表面、均勻光線、無文字／邊框／場景／角色，原創早期奇幻 RPG 手繪質感、低對比。要求 2048，但實際尺寸以 geometry-checks.json 為準。

修正 prompt：保留四象限與其餘材質，只將右下枯棕葉改成有生命的 dark sage／olive green 密集小橡葉，非秋季、不含黃棕色、無背景空隙；維持平光與原有風格。視覺檢查已確認綠葉方向；不主張其他象限像素完全未變。
