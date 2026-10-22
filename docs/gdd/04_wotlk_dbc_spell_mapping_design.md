# AzerothCore 3.3.5a DBC、技能與 DR 映射設計

日期：2026-10-19。狀態：使用者已核定 A，並允許所列兩次額外安全取回；進入實作。此文件依 repo 的 `docs/gdd/` 設計位置慣例保存，保留已核定的設計內容與先前預檢狀態。

## 本次目標與授權

使用者要求：`/superpower`，固定 AzerothCore 3.3.5a 的 DBC、實際技能及 DR 分組，逐步替換合成測試資料，補來源、測試及實機驗證。這輪保留既有確定性核心，增加可重現資料來源與受限制的真實技能研究 profile；不擴大至完整 WoW 職業、世界、網路或 RO／天堂整合。

開發、唯讀來源研究、設計文件、必要本機檢查及後續可見驗證已授權；不自行 commit／push／PR／merge／deploy、改全域配置或付費。使用者回覆「核定 A，並允許上述兩次額外安全取回（推薦）」已完成 Superpowers 設計核定 gate；原三次失敗及新增兩次預算分開保留。

## 既有基準與保全

- managed worktree：`C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame`；base：`82b1644f081dd23d993139a12084dfb1487d86f7`，未提交 detached candidate。
- 上一版 19 檔 manifest SHA256：`13bfe4dd2c18cb37ba797a0aa770a3f9487bff06fbbf84c2c5657b21b99b29be`；本輪改動前先核對並保存其產品 baseline，使用新的本輪 manifest，不改寫舊版證據來冒稱舊測試覆蓋新版本。manifest 本身不是內容備份：實作前保存完整 19 檔 bytes、路徑與 manifest，從保存內容另建驗證副本並逐檔比對，證明可還原後才改產品；不以 reset／clean 破壞目前工作樹。
- `D:/agyGame` main 的 `AGENTS.md` 42 行修改保留。繼續使用已附加的工作樹，不重建或清理未知檔案。
- 既有 synthetic fixture 與 65 項測試保留為核心回歸；真實資料使用獨立目錄及明確模式。既有 RO 入口／成長不接入本輪技能映射。

## 已核對的來源

程式固定為 `monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`。

| 來源 | 已讀證據 | 支持的結論 |
| --- | --- | --- |
| `src/server/game/Spells/SpellMgr.cpp` | Git blob `ea99b0e0a9e2fad716d21d2edbba0006e1eadd91`，107–377 行 | DR 優先序使用正負效果、family／flags、特例、mechanic、triggered；另外決定 group type、最大階數及 PvP duration cap |
| `src/server/shared/DataStores/DBCStructure.h` | Git blob `9a6cc24246fae387766ca0c346394893baef253f`，SpellEntry 與 duration／cast／range 結構 | Spell 的欄位包含索引、各種旗標、效果、冷卻、school、power 等，不能把外鍵索引直接當毫秒 |
| `src/server/game/DataStores/DBCStores.cpp` | Git blob `5a3c9514ba758cae6e1af39bc67a137fce6b5333`，361–370 行等 | 同時載入 Spell、SpellCastTimes、SpellDuration、SpellRange 的 DBC 與對應 DB 表 |
| 原 source lock 的 Unit／Spell 等 | 上一版 6 blobs／8 spans | 既有 DR 計時、取消、打斷、學派封鎖及 GCD 生命週期；本輪補完整來源鏈，不重新憑印象定義 |

官方 [Server Setup](https://www.azerothcore.org/wiki/linux-server-setup) 同時提供預先擷取資料與自行擷取路徑；官方 [spell_dbc 文件](https://www.azerothcore.org/wiki/spell_dbc) 說明資料庫可新增或覆寫 DBC 技能。即使取得原 DBC，仍須對照同一核心版本的 DB 及程式修正。

官方文件／[資料討論](https://github.com/azerothcore/azerothcore-wotlk/discussions/5307) 連結的較小候選：

| 項目 | 讀回 metadata |
| --- | --- |
| repository／tag | `wowgaming/client-data`／`dbc_sql_v1` |
| tag commit | `2e12c5ece1820d72b8975fefe0316d5bc09b589a` |
| release id | `36500602` |
| 首選候選 asset | `AzerothcoreDBCToSQL_INSERT_IGNORE.zip`，asset id `35217687`，8,409,274 bytes |
| 另一 asset | `AzerothcoreDBCToSQL.zip`，asset id `30852731`，8,930,016 bytes |
| release digest | `null`；不是可用雜湊 |
| 實際內容／SHA256／代表資料列 | **UNVERIFIED**，尚未取得 ZIP；不能斷言已有指定資料表或正確技能數值 |

tag／release 年份、名稱與 AC 相容聲明不能證明它是原始 12340 客戶端位元組。若採 SQL 匯出，來源類型必須寫 `AC_SQL_EXPORT`，不能寫 `RAW_CLIENT_DBC` 或聲稱原生 REA／官方原作已驗證。來源 repo 的 LICENSE 標記與 Blizzard 權利保留需照實記錄，不由 AzerothCore 程式 GPL 推導資料授權。

## 方案比較與建議

1. **A：固定官方文件所連結的 AC 相容匯出＋核心覆寫鏈（推薦）。** 先驗約 8.4 MB 的 ZIP 與單表雜湊，只取所需列及外鍵依賴；不用完整地圖或啟動資料庫。可先建立可重現來源，但必須保留「相容匯出／非原始 client DBC」的區別。
2. **B：固定使用者現有的 3.3.5a／12340 client DBC 與 extractor。** 可追溯原二進位表，但目前沒有指定來源目錄／artifact；需另外記錄提取器版本、輸入檔雜湊與語系。DB／程式覆寫對照仍然必要。
3. **C：手填 wiki／技能資料網站上的少量數字。** 難以追 rank、外鍵、覆寫與修正優先序；不採用它作為真實資料的完成證據。

推薦先按 A 建立完整、可測的來源鏈。若使用者要求必須以原始 DBC 二進位作基準，改用 B，不能把 A 偷換成 B 的完成宣稱。

## 資料與執行邊界

### 1. 固定來源包

來源 manifest 必含 repository、完整 commit／tag ref、asset id／URL、下載 bytes／SHA256、每個使用檔的 SHA256、語系、來源類型、schema 與已證／未證的 client build。取回後先驗壓縮包，再唯讀列出成員；採單一可信 cache writer。

ZIP 限制檔案數、單檔與總解壓大小；拒絕絕對路徑、`..`、重複成員與連結。只處理白名單資料表，不執行封裝內程式。SQL 只作資料解析，不執行其中的 SQL 指令，不啟動或匯入 MySQL。缺表、改欄位數、重複主鍵、無法辨識的欄位或缺失引用都會阻止生成。

最小依賴為 Spell、SpellDuration、SpellCastTimes、SpellRange，以及所選記錄實際引用的 category／radius／difficulty／rank／trigger 表。沒有引用者不為湊完整度下載其他大表。

### 2. 有效技能 catalog

保存原始列、正規化列與來源轉換 trace。每欄標示單位／signedness／索引 join；保留 spell ID、rank、family flags、mechanic／effect、attributes、school mask、prevention、interrupt flags、成本、GCD、個人與 category 冷卻。不能把缺欄位補為零，也不能把 effect base points、百分比或 rank 規則直接當最終傷害／消耗。

套用順序以 pinned loader 實際呼叫鏈為準：DBC／其相容匯出 → 同核心版本的 DB 覆寫 → 程式修正 → 本作 adapter。manifest 明列 overlay 檔案及套用順序。已知零、未提供、無限／其他負值 sentinel 及 unsupported 使用不同的顯式狀態；不能全部壓成 number 0。只對首批技能證明所需的更新鏈，不藉讀一張 base table 宣稱完整 world DB 都已固定；相關 updates／修正有缺口的技能保持 blocked。

生成檔只由匯入器產生，穩定排序、可離線重生，並記 importer／normalizer 版本、輸入雜湊及 canonical output digest。資料不完整時不輸出 executable catalog，也不覆寫上一份可驗證產物。`--check` 應唯讀比對，不覆寫漂移內容。

### 3. DR 映射

保留 SpellMgr 原本的規則優先序與每次命中的 triggered 狀態；不能只建 `spellId -> stun` 的手填表。已推導的 positivity、mechanic mask 等必須來自有證據的有效技能欄位／核心分類鏈，不從技能英文名稱猜測。

分開表達 DR group、DR type、是否 duration-limited、cap 與最大階數。依來源順序先做適用的 PvP 時長上限，再做 DR 比例；`NONE`、`LIMITONLY`、taunt 與一般玩家控制不能全部套 100/50/25/0。未知的分類輸入應回未支援，不能默認可施放。

測試需覆蓋 explicit family 特例先於 mechanic、controlled／triggered 的 stun／root 差異、同組／異組／跨 caster／跨 target、cap 與 DR 次序、14999／15000／15001ms 及原有 aura refcount。完整 taunt／NPC 行為不納入玩家 profile 的完成宣稱。

### 4. 首批技能與受限制的研究 profile

候選首批為 **Polymorph rank 鏈、Hammer of Justice、Kick、Pummel**。以取回的實際資料列核定 ID／rank／數值，不在取得前填入猜測值。先建立小型可操作的 Mage、Paladin、Rogue、Warrior 對抗情境，保留既有 synthetic 模式作回歸。

**支援單一 effect 不等於整個技能可施放。** 每個 profile 必須明列允許的職業／已學 rank／power-type 與成本 context、目標類型、位置／LOS 固定條件、無天賦／雕文／加速等前提。這些是受限測試情境，不能聲稱完整職業系統；距離／LOS 在此只作固定且可核對的前提，不新增移動世界。

任何施法前提、必要觸發效果、控制免疫／破控等無法核對或未支援時，整個技能保持 **catalog-only／disabled** 並顯示原因，不能只忽略未支援欄位便啟用。Polymorph 等受傷破控規則若是該技能有效性的必要部分，必須先做有來源的實作與測試，才進入可施放清單。治療／回復等必要附帶效果也不能默默遺漏。

Sap／Cheap Shot／Kidney Shot 等涉及潛行、脫戰或連擊點的技能，若未具備完整的受限前提及結算契約，本輪只供 catalog 與 DR 分類測試。PvP trinket 需要 item→spell 關聯及解控類別，不把現有通用 cleanse 改名冒充。Shield Wall／Avenging Wrath 等攻防候選也先列 catalog，只有所有必要效果與條件有證據、可支援時才轉入 profile；不為達技能數量塞進半套行為。

原有 synthetic 傷害 probe 可繼續測攻防與破控，但 UI 明確標示它是測試探針，不是某個真實 WoW 傷害公式。

## 驗證與完成條件

- **來源：** 成功取得並驗所選包／表的實際 SHA256、結構、依賴與代表列；metadata 不能代替內容驗證。每個啟用技能都有原始列 → 覆寫／修正 → catalog → adapter 的可定位對照。
- **TDD：** 先用獨立預期與故意損毀資料重現錯誤，再實作 parser／normalizer／mapper；測 schema／單位／外鍵缺失、重複 ID、未知 enum／effect、rank／未知 prerequisites、負值／sentinel、錯雜湊、覆寫順序、DR 特例與 cap 順序。golden fixture 至少包含一條人工核對 rank 鏈、同組不同 rank／caster 共享 DR、異組與異 target 隔離、cap 後減半、NONE／LIMITONLY 不誤減半，以及分別核對的 Kick／Pummel；預期值不得由被測程式產生。
- **重現性：** 生成兩次 bytes 相同；離線 `--check` 通過；更動任一來源雜湊、漏掉一個必需表或未支援前提時明確拒絕。保留上一版核心與 RO 回歸。
- **整合：** 必要單元、工具測試及 TypeScript／雙入口 build 通過，結論綁定本輪最終 manifest。資料／ETL 與核心變更經獨立唯讀審查。
- **可見操作：** 經共用 browser／Vite 排程，在新版本驗證真實資料的施法／打斷／GCD、控制時長與遞減／免疫、必要破控，以及未知技能不可施放；確認重置及既有 RO 入口。保存畫面、可見狀態與 Console；不以單測代替 runtime。
- **狀態：** 若未取得可信資料或首批技能仍全為 catalog-only，資料固定／可玩替換不得標 PASS。原生 REA、原作 runtime、完整職業與 60fps／人耳驗收仍分開記錄。

## 執行分解與停止點

設計核定後才進入 writing-plans：先保存上一版 baseline，固定資料輸入；接著依序建解析與覆寫 trace、DR 映射、受限技能 adapter/profile、可見頁；最後獨立審查與同一版本的測試／實機驗證。每檔單一 writer，最多兩位 active children；僅有益且可獨立的子任務並行。

本輪已探索的下載通道：web restricted URL、Node fetch failed、host curl TLS `SEC_E_NO_CREDENTIALS`。三個失敗探測均保留為同一來源取得問題，沒有變更 TLS／憑證／proxy。保守停止繼續換工具嘗試；若核定 A 並要續取，請同時核定**最多兩次額外、安全驗證的取回嘗試**，僅對上述公開 asset／metadata，不停用 TLS、不讀憑證、不安裝或執行封裝內內容。未核定時不續試，資料內容維持 UNVERIFIED。

設計已核定；後續狀態依本輪計畫、來源收據、tests／runtime 證據更新，沒有把上一版 65 tests 當本輪功能通過。
