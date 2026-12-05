# WotLK 參考道路近似量測

以公開 Wrath 區域圖上的道路中線描繪四段行程，使用 3.3.5a build 12340 的 `WorldMapArea.dbc` 換成世界水平座標。以固定版 AzerothCore 的 11 處路牌交叉核對。Wowhead/ZAM 圖源只標示 Wrath，未可核定其客戶端 build。圖畫描線可作近似校準，整條路在 12340 客戶端的正式路面、最短路、實際起訖位置與計時仍待實走證明。

## 候選道路

| 片段 | 描繪長度（世界座標單位） | 跨圖接頭殘差合計 |
| --- | ---: | ---: |
| 暴風城城門圖示 → 閃金鎮道路交會 | 553.40 | 0 |
| 閃金鎮 → 西部荒野哨兵嶺 | 2,018.79 | 12.65 |
| 閃金鎮 → 赤脊山湖畔鎮 | 2,783.63 | 84.70 |
| 哨兵嶺 ↔ 湖畔鎮，經閃金鎮 | 4,802.41 | 97.35 |
| 哨兵嶺 ↔ 湖畔鎮，經暮色森林 | 5,066.86 | 82.19 |

描繪的兩個跨區候選中，哨兵嶺與湖畔鎮之間走艾爾文森林較短，途中再經閃金鎮。兩趟由同一個暴風城外城門圖示出發，開頭 553.40 世界座標單位共用。A 第二段先向西，第三段重走閃金鎮至哨兵嶺。B 第二段先向東，第三段重走閃金鎮至湖畔鎮。兩條道路的終點都是各城鎮可辨識的地表道路到站點。描圖未涵蓋未標出的捷徑。

| 行程 | 水平描繪長度 | 描繪長度加跨圖接頭殘差 | 一般陸地跑速 7.0，分鐘 | 切換走速 2.5，分鐘 |
| --- | ---: | ---: | ---: | ---: |
| A 暴風城外門 → 閃金鎮 → 哨兵嶺 → 湖畔鎮 | 7,374.60 | 7,484.60 | 17.56–17.82 | 49.16–49.90 |
| B 暴風城外門 → 閃金鎮 → 湖畔鎮 → 哨兵嶺 | 8,139.45 | 8,321.50 | 19.38–19.81 | 54.26–55.48 |

時間範圍只反映將跨頁端點差距完全加計或完全略過時的差異。這項敏感度分析保留接頭的可能重疊、地圖變形及地圖上無法判斷的遮擋。沒有可支持全路徑上下界的誤差模型。AzerothCore 的兩種基礎移速依 `playerBaseMoveSpeed`。世界版 Runehaven P1 按現行普通移速比較時，名義單程 21:08 與 15:57 分別約在候選門檻 120% 和 80% 附近，還不能判定道路尺度通過。 [固定版玩家移速](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.cpp#L93-L101)

## 定標、錨點與誤差

圖源標準化到原圖 1,024 × 683 像素，每區按 build 12340 邊界轉換。對像素 `u,v`，世界 `X = north + v / 683 × (south − north)`，`Y = west + u / 1024 × (east − west)`。沿可辨道路中線在轉彎、橋頭及交會處取樣，依 `hypot(ΔX, ΔY)` 逐段加總。固定版 DBC SHA-256 為 `90e1ec678c8226c76f4dd9f7904f05a4cb0a58c8b4d386719b24949bd55925bb`。 [3.3.5a 欄位定義](https://trinitycore.info/files/DBC/335/worldmaparea) · [固定版 DBC](https://github.com/Elwynsiaa/data/blob/cefe45546e001f7745022479912dd140861a3647/dbc/WorldMapArea.dbc)

| 區域 | 地圖 ID | 每像素約合世界座標單位 | 原圖 SHA-256 |
| --- | ---: | ---: | --- |
| 艾爾文森林 | 12 | 3.39 | `df9e7a3e2860e5818fd7724952e33a3b1e38821d64433fd3b0ebd9b3a0754c9f` |
| 西部荒野 | 40 | 3.42 | `2f02ad38ba87845548f1a48177592a9abac3e8ed6706931700a22298e03f3b1f` |
| 赤脊山 | 44 | 2.12 | `8abd20f78c00d8cc02cc4b8838597bee5bbdcd656cf85127c35e9406e31fed57` |
| 暮色森林 | 10 | 2.64 | `6599c7320f7b7c3d797c9568c939fc1c2d383b0a6d0230e78ba0a2aca19cbf95` |

圖源位於 Wowhead/ZAM 的 Wrath 圖檔路徑。 [艾爾文](https://wow.zamimg.com/images/wow/wrath/maps/enus/original/12.jpg) · [西部荒野](https://wow.zamimg.com/images/wow/wrath/maps/enus/original/40.jpg) · [赤脊山](https://wow.zamimg.com/images/wow/wrath/maps/enus/original/44.jpg) · [暮色森林](https://wow.zamimg.com/images/wow/wrath/maps/enus/original/10.jpg)

閃金鎮、哨兵嶺、湖畔鎮描繪到站點與 AzerothCore 的 GM 定位平面相差約 17、30、84 世界座標單位。暴風城外門用艾爾文區域圖上可見的城門圖示起算，與 Valley of Heroes 的城防指揮官定位約差 147 世界座標單位。四頁接頭殘差個別為 12.65、84.70、33.79、48.40。AzerothCore 固定版 `gameobject.sql` 11 處路牌對各所在路段最近描線平均相差 12.46、最大 25.23 世界座標單位。路牌有路旁偏置，且為選定的離散路標，無法推論整條線的誤差。 [城鎮錨點](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/data/sql/base/db_world/game_tele.sql#L476) · [城防 NPC](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/data/sql/base/db_world/creature.sql#L77756) · [路牌資料](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/data/sql/base/db_world/gameobject.sql)

## 與同版可走表面的交叉驗證

在固定版導航資料上，每 4.0 世界座標單位及每張圖的端點取一個樣本。解析 mmap version 16／Detour version 7，僅保留有效乾地多邊形。對每個樣本計算至所在區塊最近乾地的水平距離。這項抽樣不判定是否在同一高度、相鄰樣本是否連通、是否走在道路材質上，或是否為實際最短道路。 [固定版 12340 參考導航來源](https://github.com/Elwynsiaa/data/tree/cefe45546e001f7745022479912dd140861a3647/mmaps)

| 描線或接頭 | 樣本數 | 落在乾地面內（容忍 0.01） | 距乾地 ≤ 5 | 最大偏差 |
| --- | ---: | ---: | ---: | ---: |
| 城門圖示 → 閃金鎮 | 140 | 134 | 140 | 1.57 |
| 閃金鎮 → 哨兵嶺 | 507 | 483 | 507 | 2.66 |
| 閃金鎮 → 湖畔鎮 | 699 | 685 | 699 | 0.94 |
| 哨兵嶺 ↔ 湖畔鎮，經暮色森林 | 1,271 | 1,207 | 1,255 | 20.79 |
| 西部荒野與艾爾文接頭 | 5 | 5 | 5 | 0.00 |
| 赤脊山與艾爾文接頭 | 23 | 23 | 23 | 0.00 |
| 經暮色森林兩接頭 | 24 | 18 | 21 | 8.90 |
