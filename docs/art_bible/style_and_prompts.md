# 符文港 WebGL 2 美術風格與生圖模板

以**明亮手繪、低至中面數的風格化 3D**製作角色與世界。每項設計先在實際遊玩距離讀得出形，再用 1024 級貼圖提供第二層細節。暖木與河岸赭土構成主色，水面與遠山轉向藍綠；最亮的邊緣留給武器握持、怪物預警與場景地標。布料用寬色帶、木材用疏密木紋，金屬用少量硬邊亮面。毛髮用能建模的大片毛束。避免攝影皮膚毛孔、逐根毛髮、鏡頭景深、電影逆光及會被重複烘入的投影。

## A 類的正交三視圖

一張圖只放同一資產的正、側、背三個完整視圖，按此順序由左至右排列。以純白底、平行投影、均勻柔光、共同地線呈現。設計師應看見手掌與手腕、膝踝、腳底、怪物前後肢與裝甲根部。三視圖的總高、部位數、腰帶位置、左右手別與花紋須相容。側視時左右肢可能重疊，交由轉面與建模檢查；看不懂的區域補局部設計圖。角色採自然 A-pose，手持武器另繪 C 類；怪物採承重均勻的標準站姿。

**可直接代入的提示詞**

~~~text
Create one technical orthographic turnaround of [asset] for a bright stylized
hand-painted low/mid-poly WebGL 2 fantasy game. One consistent design in
three full-body views, front / true left-facing side / back. Orthographic
parallel projection, identical scale, shared foot baseline, pure white field,
soft uniform neutral light, clear gutters. [Pose]. Silhouette: [three large
shapes]. Materials and colors: [three to five groups]. Preserve [handedness,
landmarks and repeat counts] through every view. Large paintable planes,
details legible on a 1024 atlas. No scene, props, dramatic shadows, perspective,
cinematic photography, bokeh, type, overlay or detached insets.
~~~

- **野蠻人**。寬肩、厚前臂、收腰；左肩暗紅斜帶連到右髖，正背面接續。粗眉深眼、鈍鼻、濃鬍與束起的亂髮構成成熟獵人面相。厚頸、粗掌、袒臂與單側分層肩甲構成主要輪廓。用赭褐磨皮、暗鐵鉚釘、修補縫線與舊傷表現粗獷感。保持空手 A-pose，斧頭另掛 `Grip_R`。[待審三視圖](../../assets_raw/world/harbor/incoming/concepts/barbarian/turnaround.png)
- **荊背獸**。低頭線、厚肩、收腹、分趾蹄；肩覆苔綠樹皮，沿背脊三根琥珀尖刺前高後低。側圖能數清三刺，前後圖遵守遮擋。臉部辨識點為短獠牙和低位琥珀眼。[待審三視圖](../../assets_raw/world/harbor/incoming/concepts/briarback/turnaround.png)

Tripo 每個角度各存一張圖。沿視圖間的空白拆圖，以同尺寸畫布、相同比例與地線保留背刺、蹄底與手掌。總覽供審稿。[上傳用的六張獨立視圖](../../assets_raw/world/harbor/incoming/README.md)

## B 類的場景 Style Frame

取同一版遊戲、同一段磨坊路線的 1080p 正式 Babylon 相機畫面作構圖輸入；保存出生點或站位、方位、縮放、HUD 狀態以及版本。圖中固定水車、橋、地面、角色高度和可走邊界，先看玩家能否讀出路，再比較近中遠三層明度。可拆成模組的屋頂、牆板、水車葉片與河岸應具清楚接縫。風格圖通過後，另出可平鋪材質小樣。

~~~text
Use the supplied in-game oblique camera capture as layout reference. Keep
its lens, horizon, player scale, road width and positions of [landmarks].
Bright hand-painted mid-poly fantasy world, [palette and time of day],
three readable depth layers, restrained directional light, broad painted
value shapes. Show the walkable route past [obstacle] and the next landmark.
No cinematic close-up, wide-angle exaggeration, photoreal surface, lens blur,
HUD lettering, volumetric god rays or decorative map labels.
~~~

## 材質小樣

~~~text
Single seamless square 1024 x 1024 hand-painted [packed earth / worn oak /
roof slate / lime plaster] game albedo tile. Flat orthographic material
sample. Match [palette] and [real-world repeat size]. Even illumination,
tile continuously in both X and Y, modest value contrast, no objects,
directional cast shadows, highlights, labels or frame.
~~~

以 3×3 實際重複平鋪及橫、縱半幅偏移檢查四邊接縫，再在遊戲相機確認紋理頻率。需要的粗糙度、金屬度及切線空間法線另製並烘焙，打包方式依[正式製作管線](3d_asset_pipeline.md)。概念圖片的畫布尺寸不等於 GLB 貼圖預算。
