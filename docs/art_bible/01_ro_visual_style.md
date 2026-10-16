# 《仙境傳說 RO 單機版基礎底座》視覺美術規範 (Art Bible v1.0)

> **專案代號**：Project Prontera (RO Standalone Foundation)  
> **美術指導**：AGY Game Studio - Lead Art Director & Action Animator  
> **核心定位**：重現 2000 年代初期《Ragnarok Online》經典的「日系清澈水彩手繪 × 2.5D 斜角像素 × 經典藍白極簡視窗」視覺體驗，結合現代 60fps 高流暢度打擊回饋與動態粒子特效。

---

## 1. 核心視覺風格與美學支柱 (Visual Pillars)

### 1.1 日系奇幻清澈手繪立繪風格 (Classic Anime Watercolor & Cel-Shading)
* **靈感基準**：致敬李命進 (Lee Myung-jin) 原作漫畫與 Gravity 早期官方立繪（普隆德拉大教堂、南門草原、卡普拉服務人員）。
* **筆觸與上色**：
  * **主視覺 (Key Art)**：採用溫暖明亮的透明水彩與厚塗交織技法，強調陽光穿透雲層灑落草地的空氣感（Atmospheric Perspective），高明度、中高彩度，陰影處帶有些許冷色調（藍紫/青綠）環境光反射，杜絕死黑陰影。
  * **對話立繪 (Character Portraits)**：採用精緻日系清透賽璐璐結合柔和邊緣漸層（Soft Cel-Shading），線條纖細流暢並帶有色線（Colored Lineart，深棕或深藍灰取代純黑），凸顯服裝材質（金屬盔甲的高光、絲綢與布料的柔順感）。
* **統一生成 Prompt 詞綴 (Master Style Modifiers)**：
  * **通用正詞綴**：`Ragnarok Online classic official art style, early 2000s nostalgic JRPG fantasy illustration, luminous watercolor and crisp anime cel-shading, warm sunlight, vibrant and clean palette, intricate costume details, expressive character design, high resolution masterpiece`
  * **通用負詞綴**：`photorealistic, 3D render, gritty dark western fantasy, muddy colors, harsh black shadows, cyberpunk, modern streetwear, AI artifacts, deformed anatomy`

### 1.2 經典像素與場景空間規範 (2.5D Isometric Pixel & Sprite Spec)
* **視角與光源**：
  * **鏡頭視角**：經典 35°~45° 俯視斜角（Isometric / Quarter-View）空間感。
  * **主光源方向**：統一為 **左上方 45 度角（Top-Left Light Source）**，角色與魔物底部皆須配置半透明橢圓形柔和接地陰影（`rgba(18, 28, 45, 0.35)`）。
* **像素與筆觸比例**：
  * 角色與魔物 Sprite 保持清晰的輪廓線（Outlines 使用深色相而非純黑），頭身比採經典 **Q 版 2.5 ~ 3 頭身（SD Chibi Proportions）**，確保大頭飾、武器揮砍軌跡與受擊動作在畫面中極具辨識度。

---

## 2. RO 標誌性 UI 色彩與視窗規範 (Iconic Blue-White UI Design System)

重現 RO 最具代表性的「Basic Info / Skill / Equipment」藍白半透明玻璃視窗美學，兼具復古情懷與現代高解析度閱讀性。

### 2.1 核心色票系統 (Color Palette)

| 語意角色 | 色碼 (Hex / RGBA) | 用途說明 |
| :--- | :--- | :--- |
| **RO 經典標題皇家藍 (Primary Header Blue)** | `#2B4C7E` | 視窗頂部標題列主色、核心按鈕主色、重點邊框強調色 |
| **標題列漸層亮藍 (Header Gradient Light)** | `#4A74B5` | 標題列由左至右或由上至下的高光漸層色（`linear-gradient(180deg, #4A74B5 0%, #2B4C7E 100%)`） |
| **經典面板冰雪白 (Panel Base White)** | `#F4F7FB` | 主資訊面板底色（搭配 `rgba(244, 247, 251, 0.88)` 半透明毛玻璃效果） |
| **次級內嵌槽位灰藍 (Slot Background)** | `#E2EAF4` | 道具欄格、技能圖示底槽、屬性數值背景條 |
| **視窗外框金屬銀藍 (Window Border)** | `#8FA8C8` | 視窗 1px 外框線與內部分隔線，搭配 `#FFFFFF` 1px 內高光營造立體浮雕感 |
| **主要內文深藍黑 (Text Primary)** | `#1E2D40` | 視窗內角色名稱、屬性數值、對話內文（取代刺眼純黑） |
| **次要說明灰藍 (Text Secondary)** | `#5A708E` | 屬性標籤（STR / AGI / VIT / INT / DEX / LUK）、冷卻時間與輔助提示 |
| **HP 生命條翠綠 (HP Bar Green)** | `#38D864` / `#1E8A3C` | 角色腳下與狀態欄 HP 條（低血量 `< 25%` 轉為警戒紅 `#FF3B3B`） |
| **SP 魔力條寶石藍 (SP Bar Blue)** | `#3B82F6` / `#1D4ED8` | 角色腳下與狀態欄 SP 條 |
| **EXP 經驗值金黃 (EXP Bar Gold)** | `#F59E0B` | Base / Job 等級經驗進度條 |

### 2.2 視窗材質與微互動規範
* **標題列裝飾**：視窗左上角配置經典立體小圓鈕（藍白光澤球體），右側配置最小化 `-` 與關閉 `×` 小方鈕，文字使用 `12px ~ 14px` 清晰無襯線搭配微陰影（`text-shadow: 0 1px 1px rgba(0,0,0,0.5)`）。
* **半透明層次**：所有戰鬥中常駐面板皆支援 `backdrop-filter: blur(6px)` 與 `0.85 ~ 0.92` 不透明度，確保玩家隨時能看清普隆德拉草原與迷藏森林的地面動態。

---

## 3. 傷害跳字與戰鬥視覺回饋規範 (Damage Floating Text & Combat VFX)

為呈現爽快、零延遲的 RO 打擊感，傷害數字（Damage Floater）必須具備鮮明的色彩階層、字體縮放彈跳（Scale Pop）與物理拋物線軌跡。

### 3.1 傷害跳字色彩與動態規格表

| 傷害/狀態類型 | 主體字色 (Fill) | 描邊與底襯 (Stroke / Badge) | 動態軌跡與特效演出 |
| :--- | :--- | :--- | :--- |
| **普通物理攻擊 (Normal Hit)** | 純淨白 `#FFFFFF` | 深藍灰描邊 `#1A2433` (2px) | 輕快向上拋物線微幅散開，持續 `650ms`，末段快速淡出。 |
| **連段 / 技能傷害 (Combo / Skill)** | 亮金黃 `#FFE135` | 琥珀深棕描邊 `#6B3E00` (2.5px)<br>微暖光暈 `rgba(255, 190, 0, 0.4)` | **連段堆疊（如二連矢、音速投擲）**：字號逐段微幅放大（`1.0x -> 1.15x`），垂直序列向上竄升，附帶黃色殘影。 |
| **暴擊傷害 (CRITICAL)** | 鮮明亮白 `#FFFFFF` 或極亮黃 `#FFF799` | **紅底星芒爆炸徽章**<br>底色：`#E6192E` 漸層至 `#990012`<br>外框鋸齒星芒：`#FFCC00` | 觸發時伴隨 **`3~4 frames` Hit-stop（頓幀）** 與清脆暴擊音效；數字以 `1.6x` 瞬間彈出後回彈至 `1.25x`，頂部附帶 `CRITICAL` 字樣標籤與十字閃光粒子。 |
| **MVP 王怪專屬傷害 / 擊殺 (MVP / Boss Special)** | 皇家魅影紫 `#D946EF` 漸層至 `#A855F7` | 暗夜紫黑描邊 `#2E0846` (3px)<br>外發光：`#F0ABFC` | 針對 MVP 造成的高額破防或 MVP 狂暴技能傷害，以及擊殺瞬間的巨型 **「MVP!!」** 榮耀光柱字卡（搭配環狀金色與紫色星塵粒子爆發）。 |
| **治療恢復 (Heal)** | 聖光嫩綠 `#4ADE80` | 深森林綠描邊 `#064E3B` (2px) | 伴隨十字聖光粒子緩慢垂直上升，柔和淡出。 |
| **閃避 / 未命中 (Miss / Lucky)** | 冰晶藍灰 `#94A3B8` | 深灰描邊 `#1E293B` (1.5px) | 顯示 `Miss` 或頭頂跳出粉紅幸運草/小愛心圖示，水平微幅飄移消散。 |

### 3.2 動作流暢度與打擊特效原則 (60fps Action Feel)
1. **幀率與殘影**：技能施放（如劍士「狂擊 Bash」、法師「雷鳴術 Jupitel Thunder」）必須結合刀光弧線（Slash Trail）與透明度指數衰減粒子（Exponential Decay）。
2. **受擊回饋**：魔物受擊時產生 `80ms` 的白光閃爍（White Flash Additive）與受擊方向的短促位移擊退（Knockback Shake），杜絕呆板的靜態扣血。

---

## 4. 角色、NPC 與魔物視覺特徵定義 (Character & Monster Design Specs)

### 4.1 六大一轉職業冒險者 (1st Class Adventurers)
* **劍士 (Swordsman)**：棕色皮革肩甲與輕型金屬胸甲、紅色披風或頭帶，手持經典寬刃單手劍與圓盾，姿態堅毅充滿朝氣。
* **魔法師 (Magician)**：藍紫色調的寬領法師長袍、星月紋飾斗篷、手持鑲嵌魔力寶石的木製法杖，周圍環繞微弱的元素光點。
* **服事 (Acolyte)**：聖潔的米白與淡金色修道服、藍色聖帶，手持鈍器或聖書，散發溫和治癒的聖光氣息。
* **弓箭手 (Archer)**：翠綠與大地棕色的輕便狩獵皮衣、羽飾護額，手持木製長弓與箭袋，眼神敏銳靈動。
* **盜賊 (Thief)**：暗酒紅與深灰色的緊身輕裝、雙肩護具與面巾/護目鏡，雙手持短劍，姿態敏捷俐落。
* **商人 (Merchant)**：活潑的橘棕與米色工作服、皮革腰包與大背包，手持戰斧或推車配件，展現開朗元氣的冒險精神。

### 4.2 代表性 NPC：卡普拉服務人員 (Kafra Staff - Deforte / Blossom)
* **造型特徵**：RO 玩家最熟悉的溫柔守護者。深藍色長袖古典女僕長裙（`#1E3A5F`），搭配純白荷葉邊圍裙與大蝴蝶結、白色蕾絲頭飾（Maid Headdress）。
* **神態與氛圍**：雙手優雅交疊於腹前，臉上帶著令人安心的溫柔微笑，背景襯以清爽的普隆德拉淺色光暈，作為倉庫、傳送與存檔服務的核心視覺錨點。

### 4.3 指標性魔物與終極 MVP (Iconic Monsters & MVP Boss)
* **波利 (Poring - 初階代表魔物)**：
  * **視覺特徵**：粉紅色半透明果凍狀（Translucent Pink Jelly，`#FF8DA1`）水滴球體，頂端有一顆小巧的圓球凸起，表面帶有水潤高光與底部微透光折射，表情天真無邪，彈跳移動時具備明顯的 **擠壓與拉伸（Squash & Stretch）** 軟Q物理感。
* **巴風特 (Baphomet - 迷藏森林終極 MVP 魔王)**：
  * **視覺特徵**：統治迷藏森林深處祭壇的巨型羊頭惡魔。擁有彎曲巨大的暗紫色/黑曜石色山羊雙角、燃燒著紅光的威懾雙眼、深紫色毛皮與健碩的魔族身軀。
  * **武器與特效**：手持比身軀更龐大的 **死神巨型鐮刀（Crescent Scythe）**，刀刃纏繞著紫黑色的冥界火焰與毀滅雷電（`#9333EA` / `#3B0764`），腳下浮現血色與紫光的邪惡魔法陣，展現壓倒性的 MVP 王者氣場。

---

## 5. 插圖資產清單與路徑規範 (Illustration Asset Manifest)

| 資產分類 | 檔案路徑 | 尺寸比例 | 視覺用途 |
| :--- | :--- | :--- | :--- |
| **主視覺橫幅 (Key Art)** | `public/assets/illustrations/key_art/ro_prontera_keyart.png` | `16:9` 橫幅 | 登入畫面、標題主視覺、載入背景 |
| **NPC 對話立繪** | `public/assets/illustrations/portraits/kafra_portrait.png` | `3:4` 或 `1:1` 半身 | 卡普拉服務對話框（存檔/傳送/倉庫）立繪 |
| **MVP 魔王立繪** | `public/assets/illustrations/portraits/baphomet_mvp.png` | `3:4` 或 `1:1` 半身 | 迷藏森林 MVP 登場警告演出、Boss 戰立繪 |
