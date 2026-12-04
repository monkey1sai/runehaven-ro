# classic 獎勵來源基底：第一個可執行切片

本切片提供依固定來源重現的 TypeScript 獎勵數值研究。正式掉落政策、原伺服器執行行為及正式發獎待另行驗收。

## 固定來源

原始規則只以使用者三fork研究：classic@103e6f6c9dd83545959d8e87d3f59f8de1f40ef0、azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7、rathena@e985006171d2eb320ee512a653f4c83aea3d81b6。本片優先補classic，另兩鎖不改。

classic資料profile為**db/l1jdb_m10.sql baseline，不套update_085/update_086或optional SQL**；rates.properties與charsettings.properties取同commit。這是作者明示的研究環境，不冒稱所有實際server配置。逐檔SHA256／Git blob見tools/lineage/source-lock.json。代碼headers為GPL-2.0-or-later；保留COPYING於LICENSE.classic，發布／其他資料與素材權利仍另查。

## 可追溯規則

| 規則 | 來源 | 本片邊界 |
|---|---|---|
| 普通怪第一次AI預先setDrop，死亡另分配inventory | L1MonsterInstance.onNpcAI / distributeExpDropKarma / distributeDrop | prepare先抽候選，resolve不重抽；不實作變身、物品factory／inventory或dropShare |
| chance為nextInt(1000000)+1；chance×itemRate×mapRate×itemModifier小於roll才失敗 | DropTable.setDrop | 保留1..1000000與相等通過、不round門檻；每列獨立非互斥 |
| 非正server掉率歸0；兩率0提前返回；adena率0先略過adena；itemRate0仍阻adena | 同上 | 保留看似反直覺的分支與draw順序，不自行修source |
| 數量先縮放min/max，adena另乘adenaRate，再做整數cast與區間抽取；最後clamp0..2000000000 | 同上 | 以Java int cast飽和／向0取整與32-bit addCount溢位語意重建；nextInt依來源上界半開 |
| 未知map droprate=0；未知item modifier的rate/amount=1 | MapsTable / DropItemTable | 匯入545個map、76個modifier的M10全表；不是缺資料默認有掉落 |
| 非party／pet分配後XP，dead不加；level<52採RateXp52，否則RateXp；level>=50除該級penalty | CalcExp.AddExp / ExpTable.getPenaltyRate | 只算已分配XP的grant amount；不代做hate／party／pet／lawful／karma／pc.addExp |
| cooking依tier1→2→3順序覆蓋，1.01/1.02/1.03；map303另×0.5；最後一次cast | CalcExp.AddExp | 不堆乘食物；不提前取整；保留source運算順序 |
| 累積XP查100筆表、level最多99 | ExpTable.getLevelByExp | 0→1、125→2、300→3；不是新經驗曲線，也不實作升級帳本／最大EXP截斷 |

prepare在本片只是數值階段，呼叫方尚須按原onNpcAI／_storeDroped條件保證時機；不是本片已提供NPC AI／死亡權威。研究以dump列序固定draw，原SELECT *沒有ORDER，不冒稱真JDBC跨DB的列序也相同。量值常數統一放generated rules，避免散落新魔術數字。

## 介面與所有權（作者工程選擇）

- `classicLevelForXp(totalXp: number): number`：非負Java int域，查同源表。
- `classicXpGain(input: ClassicXpInput, overrides?: ClassicXpOverrides): number`：allocatedXp／level／mapId／dead／cooking flags；override只用於顯式source-config研究，不套正式F1。
- `prepareClassicReward(npcId, mapId, nextInt, overrides?): PreparedClassicReward` 接受研究目錄的 NPC 45006、45008、45009。未知 ID 會回報錯誤。呼叫端提供明確的 `nextInt`。
- `resolveClassicSoloReward(prepared, player, xpOverrides?): ClassicStudyReward`：僅接本module產生的prepared物件，輸出study-only XP與候選；不給rng、不改prepared、不發錢／物／UID／receipt。
- prepare與resolve輸出deep-frozen數值快照；內部資料與輸入不受caller改動。內部WeakSet只防研究API誤用，不是對抗本機惡意程式的權威或防作弊。
- wrapper檢查本片宣告的數值域／boolean／RNG界線，拒NaN/Infinity、小數ID等；不聲稱已驗完整原server角色或config合法性，也不聲稱原Java具有相同錯誤碼。顯式override是數學研究輸入，不是正式F1配置。資料目錄是選樣，不能冒充完整NPC／物品合法性驗證。

## 匯入與驗收

使用現有Node22/Vitest/TypeScript，沒有新依賴。新增限定SQL dump reader只讀npc/droplist/mapids/drop_item的schema及單列INSERT，欄位按schema名稱取，拒寬度不符／重複ID／缺選樣；不是通用SQL執行器。CLI先驗全部固定source hash，再產generated JSON；--check唯讀比較，壞來源不得覆寫生成檔。

手算案例涵蓋 NPC 45008 的基礎經驗 5、貨幣數量 10–30 和掉落門檻 1,000,000，以及 NPC 45006 的基礎經驗 2 和一列門檻 50,000 的掉落。等級 65 的除數為 2。以等級 65、第三階料理和地圖 303 套用到 199 經驗後得到 51。門檻 50,000 時，抽到 50,000 通過，50,001 失敗。數量 1–2 先套倍率 2 再抽，範圍會變成 2–4，包含 3。

必驗：source實際三NPC／config接真module、兩次resolve不重roll、輸入／輸出隔離、RNG上下界及順序、無效配置先拒、Java cast／count cap／addCount wrap、完整XP表邊界。實際破壞一個來源比較分支的副本須令對應測試失敗。

選樣的count min皆為正，公開研究API沒有可達的整寬[0,INT_MAX]量區間；保留Java signed addCount實作但該極端分支未做runtime例，不為了測它新增僅測試使用的公開接口。擴選樣時須另補；不能據此宣稱全Java數值域等價。

驗收記錄涵蓋 TypeScript 數值、固定來源匯入與獨立測試。Java／JDBC 執行對照、DB FLOAT 非整數往返、組隊或召喚物分配、正式物品發獎與全融合驗收尚未執行。
