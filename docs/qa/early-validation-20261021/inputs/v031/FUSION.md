# 三層融合與六組情境

新整合草稿；全部產品NOT_RUN。以下保留既有接縫及情境意義；classic現在另有局部研究模組，但沒有因此補齊FS-06所需保存／AI／F1世界。原作者推薦FS-01不是本輪偷偷執行它的授權。

## 3. 已能定位的接縫風險——不是已證實BUG

1. **signed值域**：RO合法負元素倍率可產負totalDamage（既有測例為-400）；PvpCombat的damage.amount必須非負，且Effect無heal類型。原RO不應被改成clamp0，PvP也不能偷偷Math.abs。應明確分類／defer／拒絕未支援語意。
2. **不同profile的取消policy**：現P1b／Q1保留owned-GCD退款；F1候選`SPEC.md`明示retain-started-gcd。不能為做F1全域改來源cancel行為。這是明示設計差異，不是把其中一方當bug修掉。
3. **不同profile的rebind**：source/Q1 active鎖定；F1 active但無combat/cast/pending effect/durable batch可安全換裝。不能共用一個「active一定鎖／永遠不鎖」捷徑。
4. **資格／資源／單位**：RO job不代表WoW class，RO SP不能自動變energy/rage；rage1000 raw與100 display不能混。來源ASPD/DEX cast ratio、百分比／百分點、pixel／yard／未來mm皆需具名映射，不默認相容。
5. **狀態與登錄所有權**：現core固定amount registry若直接覆寫同一skillId，不能表示雙方不同RO power；來源spellbook不可被別人profile放寬。未來adapter需按已核定契約處理命名空間／allowlist，不能外部任改private core。
6. **保存／時鐘／RNG交互**：現RO主迴圈混入UI、Math.random、performance.now；僅mock畫面不會自動讓世界可重播。缺可靠保存時，禁止用runner臨時記憶體表冒充真RewardTransaction通過。

## 4. 三層驗收與同時必須保留的證據

- **L0 原基底回歸**：原RO、原AC研究場景使用原身份／資料／時序；原case不能為融合全綠被改寫。
- **L1 映射／接縫契約**：上游真輸出必須實際送到下游真入口；驗型別、單位、signed域、資格與拒絕不改狀態。不允許同一test先跑RO再獨立跑PvP就稱資料已接通。
- **L2 共同運作模擬**：合法成長profile→共享場次／戰鬥／AI→消耗／死亡／收益→保存／重建→續戰。實際模組共用權威狀態與有序事件；輸入／時鐘／對手／故障可模擬。欠任何被宣稱驗收的模組，就標BLOCKED，不以全stub補齊後算PASS。

視聽、人耳、平台I/O特性、正式原作行為分別驗，不阻止已具備的L0/L1/L2領域功能模擬，但其缺項不得被模擬結果冒充。

## 5. 最小情境目錄（尚未新增或執行）

| ID | 實際資料流／情境 | oracle與必要反例 | readiness／執行 |
|---|---|---|---|
| FS-01 signed接縫防護（推薦首例） | 用現RO傷害函式＋既有合成water4 defender fixture得到signed結果，**該回傳值原封送入**PvpCombat constructor的damage.amount | 沿用已審RO測例期望-400；core明確Invalid effect拒絕。不得clamp/abs或悄轉heal；傳入config與RO輸入不變。另用非負damage正例隔離「所有輸入都拒絕」假綠。只在副本移除core damage非負guard時，此防護測例必須紅 | 實際兩模組可用，測例未寫／NOT_RUN；只是L1負面接縫，不是完整正向融合，也不宣稱該合成目標為官方原作monster |
| FS-02 來源時鐘／資格組合 | PvpFrameClock→SourceDuel.advanceTo→catalog/core，指定cast/cancel／HoJ與DR邊界 | 原來源cast/GCD/cost/CD、15000/15001邊界與snapshot；相同已接納elapsed time與相同命令順序，split/batched相等。stall超100ms、pause、同ms命令前後順序不同者各按既有政策，不能亂要求結果相同 | 真接口存在；優先沿用pvpClock/pvpProfiles既有測例，新增組合NOT_RUN；只算AC來源環境擴充，不冒充RO融合 |
| FS-03 隔離／來源不變 | 兩個獨立研究instance，修改取得的snapshot／spellbook副本，交錯推時或施法 | 他場不變、來源lookup不變、資格不能放寬；深拷貝／fixed overrides既有case可重用；未有F1實作前不能稱「source與F1並存已驗」 | 接口存在，已有哪些舊case須先比對去重；新增NOT_RUN |
| FS-04 Q1正向映射→同場戰鬥 | 合法RO profile經真正validator/mapper產source/effective/deferred/provenance，建立獨立growth場次並送邏輯action | 只有核定同一Q1版本才使用G01–G18及M/C紙面期望；測per-actor私有ID、定點GCD/DR、戰中重算不補滿、非法profile拒絕不留半份state。不得用F1係數套Q1期望 | BLOCKED：mapper/growth adapter／owner核定；NOT_RUN |
| FS-05 profile政策共存 | source/Q1退款policy與F1 retain policy交錯，同時檢rebind鎖條件 | 每個profile跟自己核定契約一致、建別場不改既有場結果；不把兩種policy硬要求相同 | BLOCKED：F1實作／policy接點；NOT_RUN |
| FS-06 全循環碰撞 | 成長→戰鬥/AI→敵死／同刻事件→消耗/發獎→提交失敗/回應丟失→重送/重建→續戰 | 合法資源範圍、單一死亡／唯一grant、carry一致、舊session命令不污染新場、合法AI行動；保存每步狀態差異 | BLOCKED：結算／保存／AI真模組；不能以現RO私有drop loop或docs算例冒充；NOT_RUN |

**FS-01限定**：純函式fixture不是正式profile合法性驗收，兩actor亦是明示技術fixture，不借用SourceDuel的來源資格。它的價值是先鎖住一個已識別的語意不相容邊界；不會因此宣布三系融合完成。

## 6. 測試運行方式與重用決定

採 **Compose／最小擴充測例**，不用建立另一套遊戲規則或大框架。若後續獲准FS-01/02/03：

- 從固定archive開新的test-only sandbox，輸入先核bytes；不在原candidate或pristine restore寫入／安裝。候選不自動搬進main。
- 重用已有Vitest4.1.11、Node及原package-lock；目前不需要新property-test／DB／agent套件。不修改SourceDuel、core、RO公式、source-lock、generated或原測例，只新增獨立integration tests與測試證據。
- 新測試路徑屬**待實作範圍**，不是已存在API；待核定最小test-only切片後才選具名tests/integration/fusion檔，不建立虛構growth export。
- L2必須使用真Command/profile/settlement/storage/AI模組；若模組缺失就回報接口缺口，runner不能自己計HP／發獎／假存檔替代SUT。
- 原基底回歸、新融合情境及mutation反例分開計數；原case不得被glob掃到多份而灌水。

## 7. 可重播、不變量與找未知BUG

每個情境固定完整code/config/source身份、場次與actor順序、初始profile／狀態、時間步、有序命令及預先指定期望。RO RNG用實際可注入入口並記錄draw序列；既有PvP core無RNG，不能假稱seed已驅動所有模組。將來產生隨機情境時，generator的seed／版本與產生出的完整輸入均保存，不能只記seed。

oracle先於執行固定，來自原來源／核定映射／已審手算或契約；不能用同一SUT輸出即時生成自己的expected。過程檢查：合法域、拒絕不產副作用、原始輸入不變、事件與資源一致、每場policy隔離；有真保存模組後再加revision／receipt／carry不變量。

先pairwise接縫，再完整序列，再多seed／長序列／故障探索。只排列規格允許重排的事件，不把明示不同先後的合法不同結果都報成BUG。失敗保存first-divergence及assertion signature，縮短輸入時保留必要初始條件，最小化後必須仍是同一失敗，不接受縮成另一個非法輸入錯誤。

測試器也要反證：例如負值guard被移除仍綠就不合格；policy選錯卻仍過亦不合格。mutant只改副本，保留原版GREEN／mutant RED與真正源檔hash，不破壞來源環境。有限情境／fuzz降低風險，不宣稱證明零未知BUG。

