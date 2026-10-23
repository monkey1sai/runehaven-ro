# 天堂地形美術：單機 fork 與 REA 來源盤點

日期：2026-10-22。目的：承接「用 REA MCP 復刻天堂地形美術」，回答單機版 fork 是否有可用基底。結論：**有可重用的地圖規則與地形資源檢視工具；目前核對的來源尚未提供一套可直接還原原版外觀的 tile 圖像資源。** 研究已完成本輪有界來源盤點，原樣美術復刻仍 HELD。

## 1. 工具與證據狀態

實際 `mcp__rea__binary_session({})` 回傳：server `rea-agents 6.4.0`，170 MCP tools，active target `open=false`。Ghidra provider 的診斷為 available，安裝版本 12.1.4，JDK 21.0.12.1。這證明本對話能連到 REA 且原生分析前置可用；沒有天堂 binary 被開啟，也沒有對天堂產生 artifact-analysis Evidence ID。

使用 [REA skill](D:/agyGame/.agents/skills/reverse-engineer-anything/SKILL.md) 的分流：完整開源碼用 source 工具直接閱讀；只有來源不足、封裝格式或二進位行為需要時再使用 REA 對指定產物分析。不為了標示「用了 REA」而改分析不相關測試檔、工具執行檔或虛構 Evidence ID。

本輪本機查找僅涵蓋已知專案候選、相關資料夾及三個常見 Windows Uninstall 登錄位置；未找到明確天堂客戶端位置。這是有界負向搜尋，不能推論整台電腦不存在素材。

## 2. 現有 fork：monkey1sai/classic

- 固定 commit：`103e6f6c9dd83545959d8e87d3f59f8de1f40ef0`，與前期研究快照相同；本輪已重新讀回 master。
- GitHub metadata：fork 自 `l1j-en/classic`，GPL-2.0。
- [README](https://github.com/monkey1sai/classic/blob/103e6f6c9dd83545959d8e87d3f59f8de1f40ef0/README.md) 定義它是 Lineage 1 server emulator，目標為 final 2009 US client；單機可以是本機 server＋client 的配置方式，repo 本身不是完整美術客戶端。
- 完整 recursive tree 回傳 `truncated=false`、1534 項；`maps/` 有 567 個檔案。公開 tree 中未見 png/jpg/jpeg/bmp/gif/webp/tga/dds/til/pak/spr 尾碼的檔案。這只是 tree 盤點，不能據此宣稱壓縮檔內也沒有圖像。
- [`TextMapReader.java:72–87`](https://github.com/monkey1sai/classic/blob/103e6f6c9dd83545959d8e87d3f59f8de1f40ef0/src/l1j/server/server/model/map/TextMapReader.java#L72) 將 `maps/<id>.txt` 逐行讀為 byte 陣列；[`L1V1Map.java:200–263`](https://github.com/monkey1sai/classic/blob/103e6f6c9dd83545959d8e87d3f59f8de1f40ef0/src/l1j/server/server/model/map/L1V1Map.java#L200) 以 bit flags 判斷方向可通行性。這能研究阻擋與走位規則，不能由數值推回草地顏色、石路圖案或樹木造型。
- repo 另含 `tool/L1Viewer v1.2.7z`（506,876 bytes）與 `tool/connector/Login_v240.zip`（8,070,145 bytes）；本輪只確認存在，沒有下載／解包／執行。名稱不是內容證據，不把這些檔案當成已找到客戶端美術。

**重用決策：** 保留 classic 作地圖規則與長期玩法研究來源；不把 `maps/*.txt` 轉成圖片後稱為原版地形美術。

## 3. 更直接的工具：tony1223/L1MapViewer

- 固定 commit：`364fcff15ea019e5a9329170aaf7e245404ebba6`，本輪由 GitHub branch API 核對；fork 自 `srwh1234/L1MapViewer`。
- [README](https://github.com/tony1223/L1MapViewer/blob/364fcff15ea019e5a9329170aaf7e245404ebba6/README.md) 列出 S32 多圖層檢視／編輯、PNG 地圖匯出、`extract-tile <tile_idx> <tile_id> <output_dir>`、相鄰區塊渲染。它不需要啟動遊戲 server 才能讀本地檔案，但目前未執行驗證。
- README 的分層模型：Layer1 為 64×128 菱形地板 tile；Layer2 裝飾；Layer3 為 64×64 通行等屬性；Layer4 為樹木／房屋等物件；Layer5／7 擴充資料。這是該工具描述與解析模型，不冒稱每個天堂版本都相容。
- [`TileProvider.cs:165–171`](https://github.com/tony1223/L1MapViewer/blob/364fcff15ea019e5a9329170aaf7e245404ebba6/Helper/TileProvider.cs#L165) 由外部 ClientDataSourceManager 或 `L1PakReader.UnPack("Tile", "<id>.til")` 載入圖磚；[`L1PakReader.cs:127–147`](https://github.com/tony1223/L1MapViewer/blob/364fcff15ea019e5a9329170aaf7e245404ebba6/Reader/L1PakReader.cs#L127) 明確要求 idx 與對應 pak 都存在。**S32 地圖編號／圖層資料不等於 tile 像素。**
- 完整 recursive tree：144 項、`truncated=false`；`tests/assets/8100/7fff8000.s32` 為 50,439 bytes。圖像檔只有六個程式 icon；tree 未附 Tile.idx、Tile.pak 或 til 圖像檔。沒有從該 fixture 推定具備完整美術來源。
- README 要求 .NET 10 SDK 才能自行建置；framework-dependent 版本另需 runtime。專案沒有在本輪安裝／編譯／執行，CLI 功能是 source／README 證據，非本機成功紀錄。
- GitHub license 欄位為 null，完整 tree 未見 LICENSE／COPYING；這表示本輪沒有查到明確程式授權，不能直接把它的程式碼納入 Runehaven。沒有對素材使用權作推定。

**重用決策：** 首選的格式／分層研究與素材檢視工具候選。可先沿其結構理解地面、裝飾、遮擋物與通行層的關係；實際原版 PNG 還原需相容 client 的 idx＋pak＋map。選用工具不代表把未確認來源的圖像當成可發布資產。

## 4. 補充：PakViewer

[`Calvin0189/lineage_resource_pak_viewer`](https://github.com/Calvin0189/lineage_resource_pak_viewer) README 支援 PAK／IDX 列表與匯出、SPR 動畫預覽、TIL tile 檢視；可作單項資源檢查工具。此次核對 main README 與 metadata，沒有固定 release 或執行下載。API 的 parent 為 `tony1223/PakViewer`，license=null；不依搜尋摘要推測 fork 方向或授權。

它能讀資源不代表附帶資源；也沒有在本輪驗證其輸出符合目標天堂版本或可直接匯入 Unreal。完整 S32 場景研究優先採上節 L1MapViewer，單個 tile／sprite 再評估此工具。

## 5. 復刻落地範圍與剩餘輸入

| 部分 | 已有依據 | 可以做的事 | 尚不能宣稱 |
|---|---|---|---|
| 地圖邏輯 | classic maps、TextMapReader／L1V1Map | 研究邊界、方向與阻擋，供原創地圖驗證 | 已恢復原作地形圖像 |
| 分層與拼圖格式 | L1MapViewer source／README | 地面、裝飾、物件、通行層的結構研究 | 所有版本都相容或已成功渲染 |
| 原版外觀 | 缺少指定版本 idx＋pak＋map | 取得目標後以唯讀方式逐層檢查、固定 hashes | 從 fork 程式碼直接生成原版像素 |
| Unreal 重建 | 前輪固定鏡頭／WASD 設計 | 以地表材質、裝飾與遮擋物分層重建小樣 | 已建立／啟動 Unreal 場景 |

推薦採 **classic 的規則研究＋L1MapViewer 的地圖分層研究＋Unreal 原創重建**。第一個樣板可限草地、土路與樹林邊緣，維持固定斜俯視與清楚的戰鬥可讀性；這是建議範圍，沒有在本輪生成或宣稱完成。

若要求像素／素材忠實還原，必要輸入仍是可供本機研究的相容版本客戶端資料：至少 `Tile.idx`、`Tile.pak` 及目標 `map` 區塊，另依所選物件補 sprite 資源。若改採公開畫面觀察與原創重製，成果應標成風格重建，不能稱為 REA 還原出原版資產。

## 6. 實際驗證與未做項目

VERIFIED：REA 本對話呼叫、provider diagnostics、兩個固定 repo commit、完整 tree、上述 source／README 內容。主控自行補證，另有唯讀 researcher `/root/lineage_art_sources` 提供候選搜尋；這不是候選產品的獨立程式審查。

NOT_RUN：天堂客戶端／viewer binary 的 REA 分析、圖像解碼、遊戲執行、Unreal 場景、視覺相似性與實玩驗收。沒有把 server maps 或 S32 fixture 硬標為已取得原版美術。沒有 commit／push／PR、安裝全域工具或啟用網路遊戲。
