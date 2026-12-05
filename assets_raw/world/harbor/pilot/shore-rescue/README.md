# 港外淺灘救援道具候選

適用於 1–5 級的磨坊下游與渡口。模型以[救援道具設計圖](../../incoming/concepts/level-1-5/rescue-props-candidate.png)為外型參考。纜樁取用圖中的單柱、木橫栓與金麻繩，短梯採四根踏桿，石臼保留穿孔、同心刻線與局部苔斑。尺寸與預設姿勢依港口既有模組尺度配置，正式渡口的錨點位置須在完成獨立模型審查後校對。

| 遊戲模型候選 | 三角面數 | 大小 | 編輯／擺放基準 |
| --- | ---: | ---: | --- |
| `shore-mooring-slack.glb` | 1,560 | 431,296 B | `Shore_Mooring` 貼地，`Rope_Anchor_Left`、`Rope_Anchor_Right` 標示繩頭掛點。 |
| `shore-mooring-taut.glb` | 1,560 | 從規格報告讀取 | 拉緊繩保留同一支柱原點，左右繩頭標為 `Rope_Anchor_Left_Taut` 與 `Rope_Anchor_Right_Taut`。 |
| `shore-bank-ladder.glb` | 940 | 591,172 B | `Ladder_Hinge` 定義旋轉支點，`Lower_Bank_Ladder` 從立起 67° 轉至平放，四級踏板有深色防滑前緣。 |
| `shore-millstone-bank.glb` | 700 | 316,336 B | 石臼網格有穿孔，`River_boulder_from_harbor` 為可獨立取用的岸石。 |
| `shore-driftwood.glb` | 208 | 262,548 B | `Shore_Driftwood` 置於貼地中心，木紋沿樹幹延伸，兩端保留不規則斷裂輪廓。 |
| `shore-rescue-rope.glb` | 3,300 | 242,876 B | 三股麻繩各有絞距、明暗與 UV，捲圈末端自然鬆開。 |
| `shore-wood-cleat.glb` | 264 | 271,444 B | `Shore_WoodCleat` 為木板上表面安裝位置。 |

所有道具共用[可編輯 Blender 檔](shore-rescue-modules.blend)，每個 GLB 對應一個 scene。港口來源為 [route-land.blend](../../route-land.blend) 的 `Shore_RiverStones` 岸石幾何、風化木、鐵件與樹皮材質，以及 [route-landmarks.blend](../../route-landmarks.blend) 的雪松、灰石、麻繩與渡口塗料。岸石取既有網格的一個連通區重新縮放和配置 UV，其餘結構依設計圖在 Blender 組裝。材質與貼圖已隨工作檔封裝，匯出貼圖為內嵌 256×256。

七個 GLB 均通過 `validate_glb_asset.py --kind prop`。一般模型最低點為 0 m，盤繩最低點約 0.002 m。翻梯的四個 `Tread_*` 與八個 `Ladder_Grip_*` 隨梯身一同轉動。水平放下後，各踏面和握點距地 0.278 m。

前一版 [Babylon.js 道具預覽](babylon-shore-props.jpg)可對照翻梯和繩索的起始外觀。新版的 [GLB 幾何檢查](geometry-check.json)逐件記錄雜湊、三角面和貼圖，直接從動畫軌取樣 26 幀，確認翻梯沿局部 X 軸由 67° 順序降到 0°，支座維持固定。水輪的 `Mill_Wheel` 以橫軸轉動，只有 `Mill_Paddles` 掛在下方，屋體與屋頂獨立。

## 渡口場景比對

| 畫面 | 依據與可核對項目 |
| --- | --- |
| [渡口近景基準](babylon-ferry-baseline.jpg) · [候選近景](babylon-ferry-candidate.jpg) | 隔離的本機 Chrome 以 `startHarbor` 渲染既有舞台、天空、道路、地標，沿用產品相機、光線、霧與陰影。依[既有渡口畫面](../../../../../docs/qa/harbor-route-20261203/ferry.jpg)重建位置，基準和候選相機相同，眼點 `(8.46, 4.60, 51.15)`，目標 `(8.46, 1.36, 62.30)`，視角 `0.68 rad`。參考圖與舊截圖的原始相機數值無紀錄，這裡採視覺對位。 |
| [由土路接近渡口](babylon-shore-approach.jpg) | 同一地圖用原有遊戲相機從上游看，短梯、盤繩、繫纜座與石臼可見。 |
| [區域俯視](babylon-shore-overview.jpg) | 同組 GLB 的美術檢視鏡位，暫停霧化以辨認橋、磨坊水輪、岸線及渡船；視角只用來比對地標位置。 |
| [渡口概念](../../incoming/concepts/level-1-5/ferry-camera-candidate.png) · [淺灘概念總覽](../../incoming/concepts/level-1-5/shore-overview-candidate.png) | 保留原有紅船、船篷、舊船樁與岸燈，短梯和盤繩按參考集中在船尾一側，泡水漂木與岩石放在右岸，新增纜樁落在對岸淺灘。遠景樹與草的密度、水線層次、天空色溫和屋頂外型仍與概念不同，沿用現有模組實際造型。 |

場景可從 [ferry-staging.blend](ferry-staging.blend) 直接開啟。各地標與道具以 collection instance 連結現有 Blender 來源，按 [ferry-layout.json](ferry-layout.json) 擺放。

## 岸植、水線與遠脊候選

[加景前](babylon-ferry-candidate.jpg)和[加景後](babylon-ferry-lookdev.jpg)以同一遊戲相機、解析度、原有舞台與道具擺位拍攝。也可比較[進場原畫面](babylon-shore-approach.jpg)及[進場加景版](babylon-ferry-lookdev-approach.jpg)。岸植沿用港口白蠟樹與葉冠做法、石材與草葉材質。右側仍保留路面，草叢和矮灌木種在通行帶以外。左側草叢與岸石讓纜樁較易定位，紅船、船篷、白繩和路燈保留原有剪影。在靠水處加窄幅淺水漸層與船首漣漪，遠處加三層低飽和山脊，船篷附近留出低谷。

原始素材與各層可編輯於 [ferry-lookdev.blend](ferry-lookdev.blend)。新版 [即時預覽 GLB](ferry-lookdev.glb) 共 11,786 三角面、2,029,168 bytes，通過 `--kind architecture`。[規格檢查及 SHA-256](geometry-check.json)

左岸以三處碎石淺灘和圓弧坡面打斷長岸線，右岸道路尾端以弧形岸坡收邊。最新版加入烘焙黃褐碎石路、兩岸黃白野花卡片、丘坡植被色塊、三層樹冠疏林和短段不規則水光。Babylon 依 `ferry-layout.json` 以 Y = −0.64 m 及 yaw = π 擺放覆蓋資產。原相機、日照與霧參數沿用正式場景。遠景坡勢、植被密度及水光動態仍與手繪概念圖有可辨差異。

河面材質由渡口近岸延伸過既有港口主水面與遠水面的交界，再沿三層遠丘之間的水道淡出。東岸增補一段有弧度的淺岸。遠丘使用藍綠分層色，世界座標的弧形天際使用內嵌 1024 × 512 手繪風雲圖。載入這包後，只對名稱以 `FerryAtmosphere_` 開頭的網格停用額外場景霧，並略過它們的投影註冊，讓烘焙霧色直接呈現。岸線、人物與其他港口網格繼續使用正式場景霧。弧形天際固定於世界中，河面與三層丘陵會隨鏡位產生不同視差。

## 六種技能幾何

沿用正式版穿刺和地面預警。斧弧、骨矛、聖擊與荊籽使用 [符合核心 glTF PBR 的候選版本](../shore-quality/README.md)。六件皆通過 `--kind skill`，根節點位於局部原點，子節點完整。後續應在相同攻擊鏡位以正式技能更新流程確認出手、投射和命中幀，以及透明度與亮度。

```powershell
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_shore_rescue.py
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_ferry_lookdev.py
blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_ferry_study.py
python tools/asset_pipeline/check_shore_scenery.py
python tools/asset_pipeline/validate_glb_asset.py assets_raw/world/harbor/pilot/shore-rescue/ferry-lookdev.glb --kind architecture --json
Get-ChildItem -LiteralPath assets_raw/world/harbor/pilot/shore-rescue -Filter shore-*.glb | ForEach-Object {
    python tools/asset_pipeline/validate_glb_asset.py $_.FullName --kind prop --json
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```
