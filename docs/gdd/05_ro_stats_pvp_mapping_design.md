# P2：RO 六素質與巫妖王 PvP 的量值映射正式設計

文件版本 `p2-q1-design-v1.1`；提案策略 `RO-PVP-Q1`。狀態：**三項來源審查 finding 首次修訂，待最終複核與 owner 核定，尚未實作**。本文件中的「必須」是核定後的工程驗收契約，並非現有產品能力。v1.1只補身份／資格、反應時間語意與signed診斷域，不改量值係數。

## 1. 本輪目標、授權與核定範圍

依 owner 2026-10-19 在協調 chat 的原始訊息 `01a153a5-acdd-7692-af5f-6f0c1b85c11f`：先完成 RO 六素質映射正式 GDD，優先保留 PvP 反制窗口，獨立審查後交 owner 核定。唯一 writer 為主實作 session `01a1521c-69a4-7550-8d52-5617d374f0ee`。本輪只寫文件、設計證據與只讀計算，產品公式、core、config、generated、tests 不變；不啟停 Vite、不用 browser、不新增下載或 remote mutation。ZIP 額外取回餘額仍為0。

這是「成長量值的可擴充研究基底」設計。先固定六素質來源與轉換規則，再將 HP、mana 容量與兩種輸出量值接入**另一個原創研究 fixture**。正式 P1b SourceDuel 保持原值；AGI 攻速／FLEE、DEX 命中／施法、LUK 暴擊／完全迴避，以及 RO 防禦、元素、種族／體型倍率均保留來源值與後置原因。不能稱六素質已完整可玩，也不把缺少支援的欄位默認成0。

三個可核定選項如下。這些名稱與 P1b 已核准的下載「方案 A」無關。

| 選項 | 本階段設計 | 效益與代價 | 建議 |
|---|---|---|---|
| **RO-PVP-Q1：量值先行** | 採本文件的有界量值、開戰快照、固定時序、原創 probe、明示 deferred 欄位 | 可以先驗證配點差異與反制不變量；AGI 和部分 LUK／DEX 價值尚不完整 | **推薦整份核定，之後另啟實作範圍** |
| RO-PVP-F：完整分層後再接入 | 先補命中／閃避／暴擊 RNG、普攻、haste、channel、裝備條件／空間，再一次映射 | 六素質能更完整生效，但新增多個未驗規則，難以定位時序退化 | 後續里程碑，現在不展開 |
| RO-PVP-H：保留研究、不接量值 | 僅保留來源清單和 P1b 固定值，暫緩新 adapter | 變動小，無法驗證成長與攻防量值交互 | owner 要求延後時選用 |

本提案不決定正式競技模式、隊伍規模、裝備正規化、經濟／掉落、完整職業平衡、網路補償或遊戲內 AI。下述單攻擊者 fixture 只是數值證明的有限定義域，不能代替正式 PvP 模式。

## 2. 固定來源與目前接口

讀取集合固定於 `docs/qa/p2-ro-stats-read-set.json`；計算資料於 `docs/qa/p2-ro-stats-calculations.json`；最終文件／集合 SHA256 與前後保護檢查於 `docs/qa/p2-ro-stats-design-validation.json`，避免文件互相嵌入自己的 hash。

| 層次 | 固定點及可支持的主張 | 不能支持的主張 |
|---|---|---|
| RO 本機校準來源 | `monkey1sai/rathena@e985006171d2eb320ee512a653f4c83aea3d81b6`；`tools/rathena/source-lock.json`、24檔 manifest、本機 `D:/rathena-ref`；原始 LF 與歷史 CRLF 分開辨識 | 完整 RO 官方伺服器行為、所有私服配置、未匯入職業／物品 |
| RO 既有 adapter | `roFormula.ts`、types/jobs/items/skills、generated rathenaPreRe 與既有 tests 的實際 bytes | item/card prototype 並非完整上游 item DB；來源閱讀不等於 native REA |
| WotLK P1b | AC `1b4717c9310a1e686064e63ebed1e80f1c61ced7`；active52檔 manifest SHA256 `e09c7c567fb4b33044a52a4b4c036352ba16c7f6026b6429e756507a361f98da` | 歷史19檔快照不能代替本輪接口；公開 SQL export 不能認證原始12340客戶端 DBC |
| 本作提案 | 下述所有轉換係數、研究點數預算、數值域、1000ms 反應預算及合成 probe | 不冒稱 rAthena／AC 原生平衡或 WoW 正式傷害公式 |

現有接口實況：`profiles.ts:13–43` 的 SourceDuel 只接受三個固定研究職業及限制性 spellbook override；HP=2000，energy=100、rage=1000 raw、mana=10000。`catalog.ts:49` 要求 fixed baseMana=10000、equipmentModifiers=[]、haste=0、無 regen；`:101–108` 的6個 executable 是 HoJ 四階、Kick、Pummel，沒有 damage。四個 Polymorph 仍停用。

`pvp/index.ts:1–24,72–77,117–157` 可表達 actor maxHealth/maxResource、全域 skillId 的固定 damage、控制、打斷、解控與 modifier。它沒有 per-actor power、公開 profile update、RO hit/crit 或 regen 接點。唯一現有 damage 為明示 synthetic 的200點／2000ms frost probe。**本設計需要未來的新 adapter，不能把既有 SourceDuel 寫成已支援 RO 成長。**

## 3. 六素質責任、單位與生效子集

`src/data/stats/types.ts:6–15,43–50` 定義六素質及初心者／六個一轉職業，目前沒有 Knight。一般算例沿用已匯入的 swordsman，並非替來源補造騎士。`roFormula.ts:142–323` 為下列衍生值的直接依據。

| 素質 | 來源輸出／單位 | Q1 原創映射輸出 | 效益與限制 |
|---|---|---|---|
| STR | 非弓 status ATK 主項；弓副項，ATK points | `physicalPower` 的來源項之一 | 提高 physical probe；不乘第二次 STR，不改 CD、控制或 guard |
| AGI | FLEE rating、普攻 interval ms／ASPD | `deferred: agi-timing-and-avoidance`，保存完整來源值 | 目前沒有主動 PvP 效益；需普攻／RNG／haste 的獨立設計，不能換成任意傷害倍率或控制抗性 |
| VIT | maxHP points、soft DEF points、MDEF 的 floor(V/2) | maxHP → `healthCapacity` | 提高耐久；DEF/MDEF 後置，不縮短控制或學派鎖 |
| INT | maxSP points、MATK min/max points、soft MDEF | maxSP → mana capacity；MATK 均值 → `magicalPower` | 只提高 mana 容量與 magic probe；不影響 energy/rage、基礎 mana 成本或 regen |
| DEX | 弓 status ATK 主項、非弓副項；HIT rating、武器下限、cast ratio | 已存在的 status ATK 項進 `physicalPower` | 不重加 DEX；HIT、武器傷害隨機下限、cast ratio 後置，不能觸發144/150立即施法 |
| LUK | status ATK 副項；CRI／perfect dodge 百分點 | status ATK 副項已納入；其餘 `deferred: critical-and-perfect-dodge` | 有有限的物理量值效益；不把期望暴擊當固定倍率，不繞過 guard |

來源公式保持可查：非弓 ATK=`S+floor(S/10)^2+floor(D/5)+floor(L/5)`；弓互換 S、D。MATK=`I+floor(I/7)^2` 至 `I+floor(I/5)^2`，再乘 `1+matkPercent/100` 各自 floor。HP=`floor((floor(H0*(1+V*.01))+hpFlat)*(1+hpRatio))`；SP=`floor(P0*(1+I*.01))+spFlat`。H0/P0 取指定 job/base level 匯入表，不用 UI metadata 推估。

HIT=`BaseLv+D+flat`、FLEE=`BaseLv+A+flat`；CRI=`(10+floor(L*10/3))/10+criFlat`、perfect dodge=`(L+10)/10+flat`，皆保存小數。對魔物路徑中的 `crit-targetLUK*.2`、5–100%命中、負元素吸收、crit 無視 RO DEF 等不接入 Q1 PvP。

## 4. 輸入、疊加、合法域與失敗行為

以下是 **Q1 研究 profile 新契約**，不是宣稱現有 pure function 已驗證輸入。先完整驗證，再呼叫 RO 衍生函式；任何錯誤整份拒絕，不建立 core、不部分扣點／配裝、不靜默 clamp，也不沿用 job helper 的截斷／clamp 當驗證。

| 欄位 | 合法域／處理 |
|---|---|
| policy/source | 必填精確 `RO-PVP-Q1/v1`、read-set digest、RO lookup digest、P1b manifest digest；未知／缺漏→`VERSION_MISMATCH` |
| job/base/job level | 僅匯入7個 job；BaseLv整數1..99；JobLv1..10 novice、1..50其餘；無 Knight，超界→`LEVEL_OR_JOB` |
| study identity | 必填`studyRole`、`scenarioId`與`qualificationRef`，只能引用§6封閉表；RO job不推導WoW class。powerType/baseMana/stance/pool/book/action allowlist由該表與mapper產生，caller不得任填或跨role借用；不符→`ROLE_QUALIFICATION_MISMATCH` |
| base stats | 六欄必填整數1..99，拒絕未知鍵、NaN、Infinity、fraction、unsafe、負值／0；衍生 total 可超過99但各≤1000 |
| 研究點數 | 原創起始 all1＋48點，升級2..BaseLv累加現有 `floor(lv/5)+3`；消費每點用現有 getStatPointCost(1..98)，不得用999 sentinel當成本；spent≤budget，剩餘可不花。此研究 creation ledger 與現有 UI all9＋48不同，不能直接匯入 UI save |
| equipment | 最多6件：weapon/armor/shield/headgear各≤1、accessory≤2；uid唯一、itemId／資料定義從固定 lookup 取，不收 caller 自帶 def；item allowedJobs、slot、weapon雙手與shield互斥、prototype兩手類型twohand_sword/bow/axe須驗；refine整數0..10 |
| cards | 每件≤自身maxSlots且≤4、總≤24；已知ID、targetSlot相符；同ID多張可合法，重複instance uid不可；不收任意modifier；非法槽／未知ID→`LOADOUT_INVALID` |
| buffs | v1 **不接受任何 timed RO activeBuffs 或手填加成**，含 blessing/incAgi/loud/concentration/passives；非空→`GROWTH_BUFF_UNSUPPORTED`。來源計算盤點仍保留其順序；將來開放需逐 buff 定義資格、duration與expiry更新契約 |
| effective量值 | total各1..1000，H_RO整數1..10,000,000，SP_RO整數0..1,000,000，physicalPower／MATK每項整數0..1,000,000；P各加數及中間總和須有限、安全整數，最終effective量非負。HP/SP/power的上界是mapper單元域；只有能由合法lookup／點數構造者才是端到端profile，不假稱每個上界皆可實際配出 |
| 來源桶／deferred診斷域 | 固定lookup數字先驗finite；所有flat修正絕對值≤1,000,000，可signed；HP ratio在[-1,10]、matkPercent在[-100,1000]；其他來源ratio桶在[-10,10]，乘積絕對值≤1331。deferred HIT/FLEE／CRI／perfect-dodge等結果在[-1,000,000,1,000,000]，ASPD／interval與元素倍率原值有限且保留來源單位；元素種類則驗固定enum。負診斷值不觸發effective非負規則，不clamp為0；真正越界→`NUMERIC_RANGE` |
| 研究命令域 | 2 actors、1攻擊者/1目標、時間整數0..120000ms、單launch最多1 damage、damage probe間隔≥2000ms；attack aura最多1、倍率恰1.5；defense aura最多1、倍率恰0.5；不用原 core 寬鬆 multiplier≤100 當資格 |

0 的語義按欄位：base stat／HP／base level不能0；SP、成本、平加、ratio、refine、獨立CD可以0。負值也按欄位：負base stat／最終HP非法，已知卡片的負HIT或來源負元素值則保留。一般 derived helper 接受的非法輸入或 debug UI 點數不能繞過新 profile 邊界。驗證順序固定為版本→schema/types→job/level→study identity／來源資格→點數→loadout→buff→固定lookup及來源中間域→effective/deferred分域→mapping→scenario資格；同時多錯時以這個順序回第一錯誤，附 field path，不回半份 profile。逐步域在呼叫既有pure公式前先核對固定lookup與有界加總，回傳後再核對輸出；不能任由caller注入巨量def後才檢查結果。

疊加保留來源順序：job event 到指定JobLv（逐事件，不內插）→裝備 flat stats→各卡 flat/modifier→來源 buff順序 blessing、incAgi、loud、owlEye、dodge、concentration最後 floor 當時AGI/DEX→total。Q1 正式輸入的 buff 為空；盤點用非空 probe只算來源證據。裝備以固定slot順序及uid排序 canonicalize；額外會改 armorElement 的多重卡屬性只留來源診斷且整組 `deferred: element-and-absorption`，不進有效量值，避免順序決定PvP屬性。

同桶 ratio 相加，來源不同種族／體型／元素桶分別相乘；HP比例與aspd比例 `0.2=20%`，matkPercent `25=25百分點`，不能混成100倍。Q1只使用 stat、weaponAtk、refineAtk、cardAtkFlat、HP/SP、matkPercent 所形成的結果。source race/size/element/aspd、HIT/FLEE/CRI、DEF/MDEF、splash、armorElement、immuneFreeze/immuneMagicReflect 全部帶 `{status:'deferred',reason,sourceValue}` 輸出；不乘傷害、不免疫控制、不治療。未知新modifier鍵拒絕 `MODIFIER_UNCLASSIFIED`。來源既有 optional 缺值可按其已記錄的中性值計算；「不支援的行為」不能偽裝成缺值。

## 5. Q1 原創量值公式與數值邊界

定義 `P = statusAtk + weaponAtk + refineAtk + cardAtkFlat`，`M = floor((matkMin+matkMax)/2)`。P是原創確定性 power 指標，並非 RO 原生最終傷害；不再乘STR／DEX／LUK。M採中點以避免引入RNG，並非 RO 隨機MATK已完成。RO衍生先各自按來源 floor/trunc，然後只執行一次下列整數映射：

```text
healthCapacity = 2000 + floor(2000 * H_RO / (H_RO + 1000))
manaCapacity   = 10000 + floor(10000 * SP_RO / (SP_RO + 100))
physicalProbe  = 200 + floor(100 * P / (P + 200))
magicalProbe   = 200 + floor(100 * M / (M + 200))
impactDamage   = round(probe * liveAttackMultiplier * liveDefenseMultiplier)
```

所有2000/10000/1000/100/200與倍率／範圍皆為**原創待核定**。曲線在1000 RO HP／100 RO SP／200 power達到「新增量」的一半；隨成長遞增並收斂，避免平方ATK／高卡片量值變成瞬殺。它保留來源角色、等級、VIT／INT／配裝差異，並壓縮絕對量級；不是正式遊戲裝備正規化決策或已校準平衡。離散 floor 可能讓鄰近一點暫無輸出差，必須呈現來源變化，不補隱藏倍率。

在前述合法衍生域：HP最多3999（保守上界4000）、mana最多19999、probe最多299（保守上界300）。中間積最大 `10000*1e6=1e10` 或 HP `2000*1e7=2e10`，均精確安全整數；分母非0；每步驗 finite、安全整數與上限後再用。source MATK均值加總≤2e6、power四項累加需先驗總≤1e6。不可先溢位再 clamp。實際 impact 為正數 `Math.round`（half-up），只在最後取整一次；299×1.5=448.5→449、×0.5=224.25→224。source bucket乘積只記錄，不再進impact；兩個合法attack aura也必須拒絕，不能讓上界被堆疊突破。

來源負元素倍率、吸收／reflect／免疫不能進 `damage.amount`；若未來開放則需新effect與驗收。v1不接受multi-hit、instant damage、AoE、DoT、proc／額外攻擊或多攻擊者傷害；每一項未來都必須重新證明總前綴傷害與結算上界，不以單次≤300作全域安全聲明。

## 6. 資源類型與成本

RO成長與PvP研究身份為兩個獨立欄位：`roProfile.jobId`只決定匯入RO成長／裝備資格，`studyRole`只決定研究resource／source法術與synthetic action資格，**不從swordsman名稱推導warrior，也不讓素質／卡片教會WoW技能**。此組合僅是原創研究輸入，不決定正式遊戲轉職。

每個actor必填`{actorId,roProfile,studyRole,scenarioId,qualificationRef,spellbookRestrictions?}`；role與scenario只接受下列版本化封閉表。`qualificationRef`須為`q1-quantity-v1`（quantity角色）或`p1b-fixed-source-spellbook-v1`（三個source研究角色），並綁active52檔manifest digest與本GDD版本digest。lookup、className、powerType、baseMana、stance、knownSpells及qualification由adapter查固定表建立；caller若傳入這些衍生欄位，只有與表逐欄完全一致的serialized replay可接受，一般建profile禁止override。未知ref、role／type錯配或跨角色spell→`ROLE_QUALIFICATION_MISMATCH`，在建立core前拒絕。

| studyRole | 固定研究class／powerType／stance／baseMana | Q1 pool | 來源spellbook | 原創action白名單 |
|---|---|---|---|---|
| `quantity-mana` | `synthetic-quantity`／0／0／10000 | 上式manaCapacity | 空，不具有任何AC技能資格 | magic-probe、physical-probe、burst、guard、cancel；I1才另有holy-response |
| `rogue-study` | rogue／3／0／10000（成本context，非mana pool） | energy100 raw | Kick1766 | source-cast1766；無量值／guard probe |
| `warrior-study` | warrior／1／19／10000（成本context，非mana pool） | rage1000 raw | Pummel6552 | source-cast6552；無量值／guard probe |
| `paladin-study` | paladin／0／0／10000 | 上式manaCapacity | HoJ853/5588/5589/10308 | 只可source-cast這四階；無量值／guard probe |

三個study角色沿用現有SourceDuel的source class、powerType、stance、固定knownSpells及預設qualification `{exists:true,removed:false,active:true,currentSpec:true,passive:false}`。optional `spellbookRestrictions`只可對本role已知ID填`exists:false/removed:true/active:false/currentSpec:false/passive:true`這些收緊值；未知ID、解除限制／教新技能→`SPELLBOOK_OVERRIDE`；不合資格的合法命令拒絕`SPELL_NOT_QUALIFIED`。只有六個catalog executable可進source registry，Poly無論role皆`SPELL_DISABLED`；quantity的synthetic action不能拿AC ID代用。source-cast仍逐次核對固定3yd/LOS/facing/player/hit/noimmunity、type、stance、spellbook，條件不符不execute、不扣資源／CD；有意測失敗條件者明記預期拒絕。Q1增加HP／paladin mana是原創量值，不能因此稱整個growth場次就是P1b fixed-source配置；原SourceDuel的HP2000／pool原值完全保留。

scenario固定為：`Q1-W1`只允許quantity攻擊者＋quantity守方（guard分支），或quantity攻擊者＋rogue/warrior守方（各自Kick/Pummel分支）；`Q1-HOJ`允許paladin施法者＋quantity目標，只做control、不夾damage；`Q1-I1`為quantity目標＋rogue/warrior打斷者，目標另可用下述holy-response做學派／GCD不變量，**不是原SourceDuel mage新增學習資格**。每場仍2 actors；多施法者HoJ替換／第四次免疫則直接引用原P1b SourceDuel四paladin來源回歸，與Q1-W1數值證明分開。

I1的`holy-response`是獨立synthetic空效果技能：self、school=holy、cast0/GCD1500/CD0/cost0、prevention=silence、interruptible=false、effects=[]、usableWhileCasting=false、usableWhileControlled=false。只測打斷後新學派合法性，不產生instant damage；一般W1/HoJ場次不可調用。所有synthetic actor/action同樣用§8的私有ID與allowlist。來源回歸、Q1-W1與Q1-I1的場次名稱必須進證據，禁止為跑通G15而教原SourceDuel mage其他技能。

| 資源 | Q1 容量 | raw cost／display | 保留內容 |
|---|---|---|---|
| mana / type0 | 上式10000..19999；baseMana獨立固定10000 | HoJ為 `0+10000*3/100=300 raw` | 不乘新的maxResource；INT給更多可用量而不抬高單次成本 |
| energy / type3 | 100 raw，INT不影響 | Kick25 raw；display1:1 | 不把RO SP變energy，不加regen |
| rage / type1 | 1000 raw，INT不影響 | Pummel100 raw；display÷10，因此10/100 rage | raw不能再除10送core，固定stance19與既有資格 |

研究場次新建可滿HP／資源是原創 fixture 初始條件，不代表 WoW 角色天然滿怒。單一resource欄位只容納該actor宣告的powerType；多資源未支援。既有 SourceDuel的三種pool仍是原值。growth研究fixture須保留相同來源施法資格、固定cost provenance；原catalog仍以baseMana10000/equipmentModifiers=[]/haste0生成，不能把RO gear灌入source-lock後仍冒稱source-qualified完整傷害。

start與launch都檢查資源，**成功launch才扣成本**；取消／被打斷不扣該次成本，開始時的GCD及token退款遵守現有核心。無RO HP/SP2500ms回復、無戰後自動regen、無新rage生成或保留worldresource規則。mana研究容量17134／17890可分別負擔57／59次HoJ（單純除300、忽略CD/終局），不是每秒可施放數。

## 7. 凍結 PvP 時序與保護窗口

六素質、裝備與來源衍生值**不改** castMs、GCD、獨立／categoryCD、cost、prevention、interruptible、DR分組／duration／reset／immune、cleanse資格、school-lock、事件排序。每個適用欄位逐欄與固定P1b catalog比較；不靠平均DPS代替。真實技能仍6 executable／4 Poly停用；沒有條件／效果的新技能維持停用。

| 規則 | 不變契約 |
|---|---|
| DR與HoJ | HoJ duration各階3/4/5/6秒，再乘1/.5/.25/0並trunc正ms；同exclusive rank key跨階跨caster替換；先算DR/免疫再移除live aura；第4擊免疫不移除既有控制。最後active aura結束後嚴格`>15000ms`才reset，15000不重置、15001重置 |
| Kick／Pummel | category88=10000ms；Kick鎖命中可打斷cast的學派5000ms、Pummel4000ms；未有可打斷cast仍消耗合法施放的成本/CD，不憑空鎖學派 |
| HoJ CD/GCD | category32=60000ms，GCD1500ms；各階獨立CD取固定catalog，不自行猜非零值；實際6技能的完整欄位存read-set |
| 施放／取消 | GCD從start起，CD與cost在launch；取消只有自己的gcdToken仍相符才退款；學派鎖只限制prevention=silence且school相交的技能；cross-school仍須滿足GCD |
| 同刻順序 | advance先處理到期aura、再依固定actor順序launch，效果按array順序；使用者在advance到impact後才送同ms命令已太晚；不因DEX/AGI改順序 |
| RO邊界 | 來源1400ms bolt在DEX143/144/149/150/151為65/56/9/0/0ms，舊UI只在>60ms建立cast；Q1一律不套用。AGI令RO普攻200ms下限／ASPD190也不影響Q1技能 |

**原創數值保障定義域 W1**：單攻擊者、單目標、雙方初始未被控制、資源足夠且反制未在CD／學派鎖；沒有隱藏instant/periodic/AoE damage，單damage probe讀條2000ms、GCD1500ms、cost0、每次最多299，最多一個1.5 attack aura。目標HP≥2000，無heal/regen。從可見cast-start到保留的操作預算取 **1000ms**，不是已量測的人類反應時間、網路延遲或原生WoW保證。

W1分開三個時點：可見cast-start的`t_notice=0`；依角色白名單／資源／GCD／CD／控制與school-lock算出的`earliestLegalTime=0`（同ms但在攻方cast-start之後的下一有序命令）；原創假設的`assumedResponseAt=t_notice+1000=1000`。**沒有1000ms輸入gate，不延遲本來合法的反制。** 在t1000才採取回應仍有1000ms到首個impact，該時點前綴傷害=0、HP至少2000；這是保留預算，不是最早允許時間或量測的人類反應。

依§6的合法角色分支，t0/999/1000/1001的guard或Kick/Pummel都可及時；1001已超過假設的1000預算但仍在技能deadline前，不因此拒絕。guard防禦倍率0.5於impact讀取；打斷magic/frost probe阻止此次damage並鎖相符school。1999ms仍及時；advance到2000ms後再送同ms guard可能合法卻不能撤銷已發生damage，Kick只會命中空讀條、依來源扣cost/CD而不追溯鎖學派；2001ms同理。最壞單擊保守450，首次承受後HP至少1550；最短無應答死亡≥5次impact=10000ms，沒有首擊死亡。physical probe不可學派打斷，只有guard分支適用。

另需耐久上界：在無CC、無guard、無burst、無heal/regen、連續cost0 probe的有限研究中，HP≤4000、每擊≥200，最多20次／40000ms結束；保護窗口不是無限耐久。含控制、反制或等技能CD的比較到120000ms仍未終局→明示`inconclusive`，不能自動判贏或稱平衡PASS。合法HoJ可使目標當下不能guard，W1不承諾受控時有合法輸入；混入CC／多攻擊者／新instant傷害時需另算每條有序命令的合法回應時間與前綴傷害，未通過不能沿用W1結論。

## 8. Profile、快照與事件生命週期

1. 戰外建draft：驗證原始輸入／point ledger／lookup與policy版本；保存sourceDerived、effective quantities、deferred清單、provenance與digest，不能只留HP最終值。lookup/caller資料深複製，算同一輸入冪等且不修改來源物件。
2. 新研究場次freeze：固定sessionId、profile digest、actor順序、skill registry與command順序；HP/resource初始化為此場次max。成長快照不含動態attack/defense aura。原SourceDuel與growth研究路徑並存，各用明確標籤。
3. 對戰內改點／換裝／升級→`PROFILE_LOCKED`且active狀態完全不變；可在戰外另建draft供下一個明確新場次採用。不得用重新建core實現midfight更新，不清HP/resource/CD/DR/lock或重播事件。不在同場次允許最大HP縮放規則，避免免費補血與扣資源歧義。
4. RO timed buffs v1不接受，因此無跨場永久化「借到期buff快照」；來源buff盤點不代表可裝進active profile。未來動態RO buff需定義原子update及expiry/cast交互，另核定。研究combat的burst/guard照現有impact取樣，到期先移除；不可在cast-start把buff算入amount後impact再乘一次。
5. 成長量值只在場次建立時計算；cost在launch扣，guard在impact讀，不能整體改成cast-start的最終傷害／最終防禦快照。上一場死亡後任何cast/cancel／熱鍵先被session終局攔截；無regen、reward或自動重啟。
6. 明確Reset是新場次／新sessionId，可重新freeze並補滿研究資源；普通recalc不是Reset。replay固定policy/profile/source/registry digests、study identity與scenario；命令封套為`{sessionId,seq,at,actorId,action,targetId?}`，key為`(sessionId,seq)`，canonical payload由此固定欄位／型別組成。先檢查session與digest，不符→`SESSION_MISMATCH`／`VERSION_MISMATCH`；再查去重cache，**先於advanceTo/execute**：同key同payload回既有action結果／event IDs，不再推時或結算；同key異payload→`COMMAND_CONFLICT`。新key要求seq嚴格遞增、at不倒退，重送是明示例外；Reset後舊session命令不得作用新場次。目前core沒有這層identity；未來由adapter提供，不能稱現有execute已冪等。

skill registry現為全域固定amount。未來growth adapter建actor專屬命名空間，如`growth:<session>:<actor>:magic-probe`；command只接受邏輯action，adapter驗actor→私有skillId allowlist後送私有core，禁止caller直接取core或別人較強的ID。雙方相同邏輯probe可有不同amount，不覆蓋同一全域ID；skill metadata保留probeKind/powerSource/original標記。這是需實作的新接點，不能靠現有constructor參數冒充完成。

## 9. 一般配點與極端算例

兩份都是研究配點模板，固定swordsman Base99/Job50、無裝備／buff，**studyRole=quantity-mana、scenarioId=Q1-W1、qualificationRef=q1-quantity-v1**。各自powerType0／stance0／baseMana10000、source spellbook為空，只有表列synthetic actions；非正式魔法劍士職業／學習資格。來源H0=3999、P0=208；Job50 bonus=`7/2/4/0/3/2`。原創all1點數預算1292，兩組各花1059、剩233；相同素質multiset與成本，不靠多送點比較。若相同RO模板另建paladin-study/Q1-HOJ角色，才有HoJ來源資格；§6的57/59次只是該明確身份的容量算例，quantity角色本身不能施放HoJ。完整輸出／計算方法見calculations JSON。

| 值 | M：物理／耐久投入 | C：魔力／DEX投入 |
|---|---|---|
| base STR/AGI/VIT/INT/DEX/LUK | 80/30/70/20/40/10 | 20/30/40/80/70/10 |
| total | 87/32/74/20/43/12 | 27/32/44/80/73/12 |
| RO HP／SP | 6958／249 | 5758／374 |
| status ATK／MATK min..max | 161／24..36 | 47／201..336 |
| Q1 HP／mana | 3748／17134 | 3704／17890 |
| physical／magical power | 161／30 | 47／268 |
| physical／magic probe | 244／213 | 219／257 |
| magic burst1.5／再guard0.5 | 320／160 | 386／193 |

相同有序命令的**紙面期望值**：每次新場次，t0攻方burst後magic-probe；守方t1000 guard，t2000 impact。M→C承受160，C剩3544；C→M承受193，M剩3555。無guard分支分別剩3384／3362（damage320／386）。若guard duration3000且t1000建立，恰t4000到期；第二發t2000開始、t4000命中時guard已失效，同刻burst也到期，damage恢復213／257。這些是公式／時序推導，沒有執行core或browser。

兩種邏輯probe皆cast2000/GCD1500/CD0/cost0；magic為frost、silence prevention、可打斷；physical量值probe為physical、prevention none、不可學派打斷，僅比較量值／guard，不冒稱原生物理技能。burst/guard皆self、cast0/GCD0/cost0/CD30000、duration分別4000/3000、usableWhileCasting=true、usableWhileControlled=false。反制窗口的打斷主張只針對magic probe；不拿physical probe創造原來源未有的學派鎖。

極端來源與映射：

- 固定其餘A40/V20/I35/D30/L31、Job1，total STR99→100：statusATK192→212，P2 physical248→251；total100需合法base≤99加來源加成建profile，直接base100拒絕。弓以DEX作相同主項、STR30/L31時DEX99→100也為192→212；不可又加一次主素質。
- INT34→35：MATK50..70→60..84，M60→72，magic223→226。VIT20→21、H0=3999、無HPmodifier，ROHP4798→4838，softMDEF在INT35下45→45，VIT22才46；soft防禦仍不接PvP。
- M裝合法`+10 W_BATTLE_AXE[4]`四Hydra：STR總91、status182、weapon145、refine74、card32，P433→physical268。source demihuman ratio0.8→該桶1.8（另有undead桶），Q1**不再乘1.8**。此物品／精煉公式屬現有prototype，非完整上游item資格。
- signed診斷例：novice Base1/Job1、all1、quantity-mana/Q1-W1、`W_KNIFE` refine0只插一張`CARD_BAPHOMET`，點數花0、槽位合法。來源hitFlat=-10、HIT=-8完整保存為deferred；有效量值仍合法，HP2076、mana10990、physical217、magic200。不得因HIT負值在mapping前拒絕、clamp為0或啟用負命中；splash135px同樣只保留診斷。
- source totalAGI200/1000或DEX143..151是純數學邊界probe；能否由合法job/gear產生須由profile validator判定，不能用非法base繞過。RO interval可200ms，Q1仍2000ms cast／1500msGCD。合法derived極值H=1e7、SP/P/M=1e6映射3999／19999／299；各自下一個越界值拒絕，不靠輸出飽和吃下非法值。

## 10. G01–G18 設計驗收矩陣

所有條目是核定後的預期測例；本輪只讀計算與來源核對不代表產品test PASS。每例同時檢查拒絕前後snapshot/events不變。R表示來源，Q表示原創映射，T表示凍結PvP契約。

| ID／依據 | Given | When | Then／可觀察預期 |
|---|---|---|---|
| G01 Q§4/6 | v1 profile與初始snapshot | stat0/負/fraction/NaN/Infinity/unsafe、未知job/鍵；另role/type/stance錯配、quantity要求HoJ、rogue要求Pummel/教新spell、active=false；probe合法cost0/SP0 | 非法依錯誤優先序整份拒絕；身份錯配ROLE_QUALIFICATION_MISMATCH，越權book SPELLBOOK_OVERRIDE、不合資格命令SPELL_NOT_QUALIFIED；cost0/SP0不誤拒；無core/扣點/事件 |
| G02 R jobs、Q§4 | base98/99、來源job bonus第一事件前/當級/後、BaseLv1/99 | 對照每一job event累加；測Base0/100、Job上界+1、total99/100 | 合法表列輸出逐項等於資料；不內插；base100拒、由合法bonus產生total100可接受；不走helperclamp |
| G03 R ATK、Q§5 | S99/100非弓或D99/100弓，其餘如§9 | 執行來源純算式及P轉換，另試base100 | ATK192/212、probe248/251；合法total與非法base分開；主/副/卡flat各一次 |
| G04 R HP/SP/MATK | I34/35、V20/21/22，H0=3999/P0=208；另hpFlat100、hpRatio0.2 | 按來源順序floor；I35,V20算HP | MATK50..70/60..84→223/226；HP4798→4838，odd/evenMDEF45/45/46；(4798+100)*1.2 floor=5877；SP I35為280再加flat，不能先百分比放大flat |
| G05 R LUK、Q§3 | L30/31，無flat | 保存CRI／perfect dodge及targetLUK扣除邊界，嘗試啟用RNG | CRI11/11.3%、perfect4/4.1%；來源crit扣targetLUK後clamp0/100；Q1不roll、不用期望倍率／DEF繞過 |
| G06 R main:709、T§7 | DEX143/144/149/150/151來源probe及合法可構造profile | 對同magic/source技能比較完整時間欄位 | RO65/56/9/0/0僅來源；Q1 cast2000/GCD1500，CD/DR/lock逐欄不變；不可立即施放 |
| G07 R ASPD、T§7 | AGI1/99/200/1000、來源incAgi/cardASPD研究算例 | 計算ROinterval並嘗試提交activeBuff或過界profile | 來源interval最低200；Q1不可200ms技能spam，buff非空拒；不授移速／CC抗性 |
| G08 R stacking、Q§4/8 | 同資料不同key/裝備輸入順序、來源buff彙整probe | canonicalize/recalc兩次；concentration最後；activeBuff送v1 | source結果可重現、不改input、不雙加；v1非空buff明確拒；active核心快照不受重算影響 |
| G09 R units、Q§4/5 | ratio0.05/0.2、matkPercent25；同桶4Hydra、跨桶2Hydra2Minorous | 分列來源桶及映射項 | 比例一次、MATK1.25一次；同桶1.8、跨桶1.4*1.3=1.82僅來源桶值（flat不同，非總damage比較）；Q1不再乘種族桶 |
| G10 Q loadout | 合法4槽4卡與2槽4卡、wrongslot、unknown、refine11、雙手+盾、duplicateuid | 建profile | 只有合法通過；其他LOADOUT_INVALID且整份不改；相同卡ID不同合法槽可重複 |
| G11 R deferred、Q§4/5/9 | RO元素0/負、critignoreDEF、Marc/GTB／splash；另novice1/1 all1合法Knife+Baphomet單卡 | 分域驗來源診斷與effective量值，嘗試掛有效damage/控制免疫 | 單卡profile接受，hitFlat=-10/HIT=-8/splash135完整deferred；HP2076/mana10990/probe217/200；不clamp signed診斷。Q1無負damage/吸收/heal/reflect/guardbypass/免費解控；未知新modifier拒 |
| G12 Q W1 | 攻擊上界、目標HP下界，quantity-vs-quantity guard或quantity-vs-rogue/warrior interrupt，無CC且反制合法；另VIT上界 | t0/999/1000/1001及1999/2000/2001分支，或無應答重複probe | earliestLegal=0、無延遲gate；assumedResponseAt=1000前傷害0，1001仍可及時；guard≤225保守傷害／magic interrupt取消；advance2000後不追溯，空Kick照來源成本/CD；單擊後HP≥1550；無應答10s前不死、無防禦40s內終局；超域不得PASS |
| G13 Q numeric | 每項合法上界與其+1、多damage/多attack aura | 逐步驗乘積/和/取整及fixture資格 | H/SP/P上界映射3999/19999/299，impact449、guard224；+1 NUMERIC_RANGE，多effect/aura拒；不產NaN/overflow/重複事件 |
| G14 Q lifecycle、T impact | t0讀條中，HP已損、資源已耗且存在CD/DR/lock | 換裝/升級/配點、recalc；guard在讀條中開啟，或恰impact到期 | PROFILE_LOCKED保持active所有狀態；下一明確場次才採新profile；guard在impact有效即減傷、同刻expiry則不減；無buff快照雙乘或免費補滿 |
| G15 T，三個具名分支 | (a)原SourceDuel四paladin來源回歸；(b)原SourceDuel rogue/warrior-vs-mage frost來源回歸；(c)另建Q1-I1 quantity-vs-rogue/warrior | (a)同/跨階跨caster替換、4th免疫live、末aura後15000/15001；(b)t100打斷；(c)quantity t0 magic、t100被打斷再施放synthetic空holy-response | (a)保留aura/refcount/免疫順序與嚴格reset；(b)frost到5100或4100、兩者category88到10100，mage無跨學派資格；(c)取消退當次GCD至100，holy另起GCD到1600，frost仍鎖。I1無instant damage、不教SourceDuel mage技能；高AGI/DEX不改時間 |
| G16 Q terminal | lethal impact在非render步進發生 | 緊接按鈕/鍵盤cast/cancel，再明確Reset | session先拒終局輸入，無regen/reward；Reset新id/滿研究pool；普通recalc絕不做Reset；profile版本明記 |
| G17 Q replay、T core | 相同source/policy/profile/registry digest、actor順序、有序命令 | split/batchedadvance、同seq同payload重送與異payload重送 | snapshot/events等價；同seq無二次execute，異payload COMMAND_CONFLICT；無seed/RNG假稱；目前缺此adapter須實作驗 |
| G18 Q§9/W1 | M/C相同job/level/gear/點數成本、同命令與fixture | 對照量值及guard/no-guard/interrupt分支 | HP3748/3704、probe244/219與213/257，紙面damage320/386或160/193；共同窗口與CD/DR不變；AGI／crit deferred如實呈現，不稱全職業平衡 |

## 11. 後續工程分工、相容與交付門檻

核定後先另定實作範圍與acceptance，不由本文件自動開工。可重用既有pure RO公式、資料lookup、P1b catalog、PvpCombat與固定來源測試；**Extend**為首選：新增純profile validator/mapper及獨立growth研究adapter，不重寫AC/RO公式、不加依賴、不修改SourceDuel固定資格。當現有core無法滿足per-actor量值／identity時，先在私有adapter組合命名空間與allowlist；若仍須核心API變動，另列精確差異和回歸證據。

| 工作 | 未來建議 ownership／路徑 | 必須取得的證據 |
|---|---|---|
| 純mapping與schema | lead-programmer，候選`src/systems/pvp/growthProfile.ts`、`src/data/pvp/growthPolicy.ts` | G01–G11/G13、fixture來源與deferred完整、schema/version錯誤、重算冪等 |
| 研究場次接點 | lead-programmer，候選`src/systems/pvp/growthStudy.ts` | per-actor ID隔離、G12/G14–G17、source資格不被放寬、無rebuild reset |
| 配點／配裝呈現 | UI/UX按核定slice定路徑 | source→mapped/deferred可見，合法度與錯誤具體，終局鍵盤／按鈕一致 |
| 確定性驗收 | QA，新增範圍核定後才選tests | 18案例、P1b source/DR全回歸、既有RO回歸；必要build/typecheck與獨立formula/ETL review |
| 玩家操作 | QA依資源lease核定後操作 | 可見Chrome逐步操作、Console、相同命令兩build差異與反制時點；視聽與效能分別取證，不能以純算例或舊P1b截圖代替 |

存檔設計新增獨立研究紀錄 `growthStudySchemaVersion=1`，含原始profile、point ledger、來源/lookup/policy/registry digests與deferred狀態；不覆蓋現有RO save。舊save無版本／來源／合法ledger→`IMPORT_REQUIRES_REVIEW`，不能默認全滿HP、補點或自動遷移。active core snapshot不作可任意編輯的持久化權威；replay核對所有digest，不匹配→拒絕重播。真正world progression、交易裝備uid、buff跨登入、死亡獎勵與migration另設計，不在本輪執行。

完成本輪的條件：來源／數值與18例自檢、有界前提清楚、固定read-set/GDD/hash、52產品檔前後相同、獨立架構與原RO來源映射review綁最終版本，無未解阻斷問題，再交owner整份核定。最終應分列 **design/review PASS；owner approval PENDING；implementation/tests/runtime NOT_RUN**。任何設計審查或計算PASS均不能冒充產品功能／runtime PASS。
