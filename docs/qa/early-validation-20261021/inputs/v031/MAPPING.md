# 三系映射與六套候選lab輸入

隸屬RH-FOUNDATION-SPEC/0.3.1-draft。原候選公式保持，新增資料為original-design／PROPOSED，不是Q1／F1已核定或mapper已實作。[候選配置](candidate-config.json)與[完整六build](slice-fixtures.json)為固定輸入；本章不授權產品載入docs。

## 1. 映射責任與驗證順序

schema／版本→finite safe integer／未知鍵→job/resource/skillbook→點數及技能ledger→ownership/uid/slot/refine/cards→RO derived→各欄有效／deferred分類→有界mapping→場景白名單／deep-freeze。任何錯誤整份拒絕，不扣點、不建半個core、不roll。trusted來源lookup由固定context取得，caller不能傳自選可變lookup替代。

| RO輸入／衍生欄位 | Q1 | F1候選 | 單位／拒絕或延後 |
|---|---|---|---|
| maxHp/maxSp | 飽和映射HP/mana | 同原公式 | 正安全整數／SP可0；只作用mana角色，不把SP變戰意 |
| statusAtk+weaponAtk+refineAtk+cardAtkFlat | physicalUnit一次映射 | 原unit乘本作技能coefficient | 中間sum也safe integer；不重複乘STR／卡片ATK |
| matkMin/matkMax | floor平均後映射magicalUnit | 同上 | 不在每擊再乘一次來源MATK百分比 |
| totalStats.str/vit/int | 已由來源量值消費 | 裝備資格／耐久／防禦各按公式 | 不能因VIT給stun抗性 |
| totalStats.agi | deferred | 有限普攻haste；來源FLEE進auto hit | 不改GCD/CD/DR/移速；不拿RO ASDP interval直接覆蓋 |
| totalStats.dex | power副項已算一次，其餘deferred | HIT＋有限非零cast haste | 原瞬發不被800ms下限延長；RO castTimeReductionRatio只供診斷 |
| totalStats.luk / cri | power副項已算一次，crit deferred | 自動攻擊白名單有限crit | CRI是來源百分點；轉bp一次，LUK不改loot |
| hit/flee | deferred | auto hit bp=clamp(9000+20*(HIT-FLEE),7500,9900) | HIT可signed診斷，不是負damage；不套control/interrupt |
| hardDef+softDef / hardMdef+softMdef | deferred | R的非負和進原mitigation式 | 這是本作指標，不冒稱RO防禦原式；未知負防需分類，不默abs |
| statBonus/HP/SP/ATK/MATK/HIT/FLEE/CRI修正 | 依來源函式與Q1範圍 | 白名單一次導出再映射 | ratio、percentage point、flat分欄；maxHpPercent=10為10%，不是10倍 |
| race/size/elementDamageMods、armorElement、weaponElement | 原始診斷／deferred | 首片不消費來源倍率桶 | 含此效果的裝備不進正式可用目錄；不可默當中性後販售 |
| perfectDodge、aspd/attackInterval、splash、immuneFreeze/reflect | deferred | 首片不開放 | 原lab保留；未支援效果不能由名稱自動啟用 |
| RO signed damage／吸收 | 原RO結果保留 | 不可送入非負damage；首片defer／拒絕 | FS-01保留-400拒絕反例；不clamp、不abs、不暗轉heal |
| source class／spellbook／rage raw | 來源資格完全保留 | F1用rh技能／job/resource | RO劍士不是AC warrior；raw100怒氣不顯示100 |

「deferred」輸出含key/sourceValue/reason，不代表該效果可裝進正式F1後無聲失效。pack loader必須先拒絕含未支持modifier的可用物品；source lab可展示但不得共用正式收益。

## 2. 現有入口與必要port

可重用真RO `calculateDerivedStats/getStatPointCost`及候選PvpCombat.execute/advanceTo/snapshot。後續候選 `GrowthProfilePort.validateAndFreeze(draft, context)` 回FrozenProfile或穩定拒絕，不能擴來源spellbook；`CommandGateway.submit(command)`驗session/sequence/digest/去重後才advance；`WorldCoordinator.rebind(profile)`只在F1安全邊界原子替換。這三者均**不是目前存在的export**。

每actor power不能覆寫另一actor共用skillId；adapter私有action ID不回傳UI/AI。source/Q1 active仍鎖，F1 active但無combat/cast/pending effect/durable batch才可rebind；current=min(old,newMax)，不補差額，CD/DR/lock不清。原core缺公開安全rebind，後續先提出最小API差異與回歸，不能用new core滿血替代。

## 3. 後續C0的六套等成本fixture

六套Base99含卡裝矩陣不是A0的前置；第一輪先用[Base20裸裝兩role與重配對照](EARLY-VALIDATION.md)驗真資料鏈。這不免除C0的高養成／六素質／卡片驗收。


所有資料固定於slice-fixtures：Base99/一轉Job50，創角all1+48，升級2..99逐筆授點、總budget1292；spent1059、餘233。Base99是高養成**lab輸入**，首片可玩內容仍Base1..20；不是實際角色已練成或取得物品的證明。

順序STR/AGI/VIT/INT/DEX/LUK：

| ID | job | baseStats | 武器四槽卡ID尾碼 | 用途 |
|---|---|---|---|---|
| M | swordsman | 80/30/70/20/40/10 | 01/03/05/09 | 物理／耐久 |
| C | magician | 20/30/40/80/70/10 | 04/04/05/10 | 魔法／DEX |
| A | swordsman | 20/80/40/10/70/30 | 02/02/05/09 | AGI |
| L | swordsman | 30/20/40/10/70/80 | 06/06/05/09 | LUK |
| U | magician | 45/45/46/46/46/54 | 01/02/04/05 | 中庸對照 |
| S | swordsman | 80/30/70/20/40/10 | 03/03/03/03 | 同卡四槽堆疊上限對照 |

每套六件gear各比較值300、四張card各100，合計2200；只是宣告的比較價值，不是可購得卡片、等實際取得時間或跨job平衡。武器01劍／02杖，其他gear05/09/13/17/18，相同refine0；所有item/card uid唯一，同卡ID可重複。四槽均武器卡，不能把shield卡塞weapon。Job技能點49，主攻免費、其他該job主動各1點；novice餘9不轉入一轉，無debug送點、無buff。

來源roHp6958/roSp249與5758/374是**原Q1裸配點模板**數字，不是這六套新gear/cards後的結果。不得直接抄成新build預期。文件檢查僅驗ledger／slots／catalog；後續真RO derivation要產出逐項source/effective/deferred，對新卡裝取樣建立獨立期望，再跑F1-01～06有無回應與prefix damage對照。

## 4. 邊界與驗收

六套不是所有極值；另外仍要totalStat1000、DEX143/144/149/150/151純數學域、合法高養成及未知modifier、同uid／錯job／錯槽／不足點數反例。輸入陣列修改不改FrozenProfile，拒絕不得改RNG／events。僅比較最終HP不能驗時序／成本。所有runtime NOT_RUN，相關FR-GRW、AT-15～18/35/42、FS-04/05連至traceability。
