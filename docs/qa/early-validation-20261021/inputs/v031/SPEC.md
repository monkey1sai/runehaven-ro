# Runehaven 三系基底：統一規格 v0.3

版本：`RH-FOUNDATION-SPEC/0.3.1-draft`；日期：2026-10-21；狀態：**DRAFT／新整合稿未獨審／產品核定PENDING／releaseEnabled=false**。

使用者已授權本次立案、文件收斂與首片規格補全；這不核准D01–D06、F1係數或新產品工程。classic先前授權的本地來源研究切片已可執行並有作者預檢，仍未獨審／未合main。

本版保留v0.2.2的56需求與候選數值，納入來源／保存／AI補充及明確原創內容。已審的原件不改，新文不承襲其整包批准。規範歧義以[衝突與決策](DECISIONS.md)明列，不以新日期或較多測試自動裁決。

配套：[接口](CONTRACTS.md)、[來源](SOURCES.md)、[映射](MAPPING.md)、[內容](CONTENT.md)、[AI與保存細節](AI-SAVE.md)、[驗收](ACCEPTANCE.md)、[狀態](STATUS.md)、[差異](CHANGELOG.md)、[路線](ROADMAP.md)、[候選配置](candidate-config.json)。凍結前版[原文](../three-foundation-v2/SPEC.md)只作歷史。

## 1. 產品定義與不可妥協原則

一句話：**以 WoW 式操作與反制打每場戰鬥，以 RO 式配點配裝塑造角色，以天堂式練功打寶累積長期目標的原創奇幻 RPG 基底。**

| 基底 | 專屬主責 | 必須保留的價值 | 不得直接搬入的假設 |
|---|---|---|---|
| WoW：WotLK 3.3.5a／AzerothCore | 秒級操作、決策、攻防交換 | 施法、GCD／獨立CD、資源、打斷、控制與DR、距離／LOS／走位、協作 | 其他資料片規則、完整職業已復刻、所有技能都能反應防禦 |
| RO：Pre-Renewal 參考 | 角色長期成長與流派 | STR／AGI／VIT／INT／DEX／LUK，自主投資、職業、技能、裝備、卡片 | DEX150必須讓本作瞬發、AGI可壓至200ms攻擊、卡片可直接給PvP永久免疫 |
| 天堂：classic固定研究快照／產品版本待核定 | 常規累積與稀有掉落期待 | 每次遊玩有可見進度、長期裝備目標、重複品價值、追求稀有品 | 自動加入每日任務、登入獎勵、攻城、交易、死亡掉裝、保底 |
| 本作 AI | 開發創新＋遊戲內互動 | 新內容實驗、NPC記憶、可指揮夥伴、世界事件 | 模型直接決定傷害、作弊讀取敵人資訊、阻塞玩家輸入、重複發獎 |

**FR-PRD-001**：戰鬥可反制、成長可解釋、收益可累積、AI可降級，四者均須有獨立證據。

**FR-PRD-002**：下列三件事嚴格分開：來源規則、原創映射、產品驗收。程式碼閱讀／ETL不是artifact REA；技能資料存在不是技能可執行；測試通過不是手感或多人同步完成。

**FR-PRD-003**：保留原始來源實驗室，不在來源資料上直接改成遊戲平衡值。正式遊戲使用新policy、新ID與明示映射。

## 2. 產品邊界、模式與版本層

### 2.1 推薦交付形態（設計提案）

第一個可玩的完整切片是 **Windows 桌面瀏覽器、本機單人PvE＋無持久獎勵的 F1 對抗訓練**；有可指揮AI夥伴、可載入的原創地區、成長與存檔。F1 對抗必須包含雙方使用完整合法 kit 的攻防案例，不能只打木樁或以 PvE 取代 PvP 節奏驗收；它不是正式 PvP 模式，不決定競技規模、匹配或裝備正規化。

- 操作：鍵鼠；2D俯視奇幻場景；1280×720設計基準，可縮放至1920×1080。
- 既有Canvas2D＋DOM可先沿用；實測瓶頸或資產需求成立後，再選Phaser／PixiJS／Three.js，不為套框架重寫核心。
- 即時模擬與規則不依賴DOM、渲染引擎、瀏覽器API或模型供應商。
- 單人本機沒有對抗惡意存檔編輯的公平性保證；聯網版本必須有可信伺服器權威。

第一輪工程回饋另採 [A0最小架構驗證與S0保存實驗](EARLY-VALIDATION.md)，不是先做上述完整切片。A0／S0可平行，完整內容驗收另走C0出口；這不減少正式F1／保存門檻。

### 2.2 明確的profile

| Profile | 用途 | 成長／傷害 | 時序／資格 | 持久獎勵 |
|---|---|---|---|---|
| `RO-LEGACY` | 既有RO回歸與來源比較 | 原有RO校準路徑 | 原有RO路徑；不冒充WoW節奏 | 保持舊沙盒行為，不接新獎勵庫 |
| `AC-P1B` | 已有固定來源研究 | 固定研究值；damage probe是synthetic | 現有6技能資格及4個停用項目 | 無 |
| `RO-PVP-Q1/v1` | 已審查、未核定的成長研究設計 | 有界HP／mana／power；AGI等後置 | 凍結來源時序；封閉研究身份 | 無 |
| `RH-F1-candidate` | 保留既有候選；**新整合稿未審查**的產品規則 | 六素質均有明示用途，有限攻速／施法／命中／暴擊 | 本作技能policy，來源與調整差異完整記錄 | 僅PvE正式遭遇可產生 |
| `RH-ARCH-STUDY-candidate` | A0第一輪真模組研究，尚未實作 | 真RO裸裝Base20輸出＋保留的候選量值；無haste/hit/crit驗收 | 獨立role/book、凍結原core研究時序policy，active鎖定 | 無；固定arch-study mode |
| `RH-NET-future` | 未來玩家互動／PvP | 需另定模式與差距處理 | 同核心、伺服器權威與網路協議 | 另行核定 |

**FR-PRD-004**：profile切換只能在戰外；不得混用來源book、研究私有skillId與正式技能。Q1完成不代表F1完成。

### 2.3 非目標

本文件不新增產品工程／來源下載／付費／遠端操作授權；既有具名研究切片按其原授權。v1切片不含大型MMO、正式排位競技、P2P交易、拍賣、攻城、課金、抽卡、轉生二轉全職業、手把／手機完整支援、完整原作資產移植。上述不因接口可擴充而宣稱相容。

## 3. 核心遊玩迴圈

| 尺度 | 玩家行為 | 系統產出 | 驗收重點 |
|---|---|---|---|
| 0–3秒 | 觀察讀條、移動、選目標、出招／假唱／打斷 | 明確施法、資源、冷卻、拒絕原因 | 輸入及反制不等模型、不等動畫結束 |
| 3–30秒 | 控制／解控、換學派、爆發／防禦、撤退／追擊 | 攻防交換與可重播時間線 | 防禦與打斷時機能改變結果 |
| 3–15分鐘 | 練功、清理遭遇、找精英、帶夥伴 | XP、貨幣、材料、掉落判定 | 無稀有掉落也有常規進度 |
| 15–60分鐘 | 回城、配點、學技、整理裝備／卡片 | 新流派、常規裝備目標、可續玩存檔 | 投資前後可比較，不偷偷重置戰鬥 |
| 多次遊玩 | 挑戰新區、累積配裝、追稀有、推進NPC事件 | 長期目標與世界變化 | P50／P90／P99與長期未獲得者體驗 |

**FR-LOOP-001**：必須完整跑通「建立角色→配點／配裝→戰鬥與反制→結算→成長／獎勵→存檔→重載續玩」，而非六個互不相通的demo。

## 4. 來源、REA與可追溯性

每個來源包有不可變 `SourceLock`：遊戲／版本、repo完整commit或合法產物SHA256、DB／DBC／配置摘要、授權、取得方式、Evidence索引、涵蓋／未知範圍。

**FR-SRC-001**：每項對外宣稱保留四欄：`sourceObservation`、`artifactEvidence`、`originalMapping`、`runtimeAcceptance`。缺欄不可用另一欄的PASS補上。

**FR-SRC-002**：每項效果與技能欄位須能回查固定來源或`original-design`記錄。未驗的channel、破控、proc、school旗標等保持disabled，不猜數字補齊。

**FR-SRC-003**：REA流程為指定合法目標→固定SHA→相關函式／資源／呼叫鏈→必要的受控行為觀察→差異實驗→契約與回歸案例；靜態反編譯偽碼不等於原始碼或執行證據。

已知來源：WoW候選AC commit `1b4717c9310a1e686064e63ebed1e80f1c61ced7`；RO候選rAthena commit `e985006171d2eb320ee512a653f4c83aea3d81b6`。天堂已指定classic commit `103e6f6c9dd83545959d8e87d3f59f8de1f40ef0`，M10 baseline、無updates、14檔固定來源，局部XP／掉落study有作者預檢；不是全套規則／Java原server或官方runtime驗證。本SPEC的長期收益仍為原創方案，不標為天堂原始掉率。完整能力界線見SOURCES。

原作客戶端、圖像、音樂、地圖與商標不隨規則研究自動獲授權。發行前須獨立確認來源／資料／程式授權與素材權利；不可把重新命名當作授權解法。

## 5. 世界、角色與後續完整切片（C0）

**本節的三戰鬥區、12普通／4精英／2首領、24gear／12card與事件，是後續完整切片C0目標，不是A0／S0第一輪的前置。** A0只取一張有遮蔽物測試圖、劍士／法師兩role、真RO衍生→戰鬥核心、固定命令／時間／seed重播，以及一條夥伴指令的模型失效情境。驗收出口見 [EARLY-VALIDATION](EARLY-VALIDATION.md)，不能拿A0 PASS代替本節內容完成。

世界採原創「盧恩棲地」：玩家從安全據點探索受盧恩異變影響的邊境；敵人及NPC有可觀察的目的，背景年代仍是奇幻，不是2027年。

| 區域ID（原創） | 功能 | 內容最小量 | 規則覆蓋 |
|---|---|---|---|
| `rh:zone/haven` | 安全據點／訓練場 | 4個功能NPC、訓練木樁、配點／倉庫介面 | 不可受傷、不產殺怪獎勵、戰外更換配置 |
| `rh:zone/greenreach` | 起始野外 | 4種普通敵人、1種精英、2個可重複遭遇 | 移動、基礎消耗、常規收益、拾取 |
| `rh:zone/echo-quarry` | 反制教學區 | 4種普通敵人、1種精英、1個小型首領 | 假唱／打斷、LOS、控制、爆發防禦 |
| `rh:zone/ruined-sanctum` | 長期追求區 | 4種普通敵人、2種精英、1個首領 | 協作、危險技能、不同配裝用途、稀有追求 |

切片內容預算：12種普通敵人、4精英、2首領、2個可玩職業（劍士／魔法師）、24件裝備、12張卡片、8條短對話、3個確定性事件模板。這是待核定內容工作量，不是現存素材盤點；其他四職業先設契約，不能宣稱全職業可玩。

事件不是每日任務。世界條件驅動如「礦場威脅累積→護送撤離」、「已救治NPC記住協助」；每個事件模板有固定觸發、合法步驟、上限與一次性完成鍵。

## 6. 3C與空間

**FR-CTL-001**：WASD／方向鍵移動；滑鼠點選與Tab循環目標；T切換對當前目標普攻；1–6技能；Q／E反制快捷欄；Esc取消施法／關閉最上層介面；I背包、C角色、K技能。所有鍵可重綁，聊天輸入時不觸發戰鬥熱鍵。

角色操作與舊PvP lab熱鍵分離；若原頁面S曾是guard，不能在正式模式同時代表後退。失焦時釋放所有按住鍵，打開選單不得讓角色永久移動。

**FR-SPC-001**：模擬座標整數毫米、時間整數毫秒；渲染px不是距離權威。原作yd須用來源指定轉換記錄，不把來源3yd寫成3m。

**FR-SPC-002**：移動為定長步進20ms＋保留餘數；對同一有序輸入，渲染30／60／144Hz不影響位置與結算。對角速度正規化，碰撞用swept測試防穿牆。

F1候選：基礎速度5m/s，碰撞半徑0.35m；移動不自帶無敵幀。AGI不直接提高移速。來源技能距離／面向／LOS照其profile核對；本作技能獨立定義範圍。

**FR-SPC-003**：可否施放在start檢查；cast完成時重新檢查目標存活、距離、LOS與技能指定條件。失敗不產生命中，資源／CD按其施放policy處理並顯示原因。投射物已launch後按明示的impact policy，不憑動畫碰撞猜是否命中。

**FR-SPC-004**：必須有繞柱斷LOS、離開距離、接近打斷、邊移動邊使用允許技能四個情境。v1不需要跳躍、攀爬與任意高低差；未支援的空間關係必須拒絕或不出現在內容中。

## 7. 戰鬥權威、時鐘與狀態機

**FR-CBT-001**：只有CombatCore能結算傷害、控制、資源、CD與死亡；UI、特效、AI與LLM只提交Command。每個戰鬥固定`rulesetDigest/profileDigest/skillRegistryDigest/sessionModeId`。F1的ruleset profile可同時用於正式PvE與無獎勵training；是否合資格發獎由建立場次時由規則權威凍結的mode／encounter eligibility決定，不能以UI輸入修改。`rh:mode/f1-training/v1`永不發獎，`rh:mode/f1-pve/v1`僅在hostile spawn／owned角色等條件全通過時可發獎，不能因訓練而禁用整個F1 profile。

Actor狀態以正交欄位表達：生命`alive/dead`、施法`idle/casting/channeling`、控制集合、移動狀態與資源；不可用一個「暈眩」enum覆蓋掉既有讀條或死亡。

Session為`created→active→finished→closed`。只有明確Reset／世界runtime重建建立新sessionId；recalc不是Reset。Finished後拒絕cast、cancel、item、move造成新效果；允許唯讀觀察與離場。

**世界session與Encounter分開**：來源／Q1對戰以一個session結束；F1野外維持持續WorldCombatSession，EncounterResolved只是獎勵群組／脫戰，不結束整個session、不補滿HP／mana、不清CD／DR／school lock。不能用「每隻怪重建core」實作刷怪。跨戰狀態、合法戰外profile rebind與checkpoint恢復契約見CONTRACTS。

**FR-CBT-002**：事件引擎以scheduledAt排序，與render時刻無關。相同scheduledAt依profile固定phase順序、actorOrdinal、effectOrdinal、eventId；輸入的serverSequence是唯一排序，不依JS物件遍歷或網路封包到達的偶然性。來源profile沿用已測的既有順序；F1的順序見CONTRACTS。

**FR-CBT-003**：命令先查session／版本／去重，再advance與execute。同一commandId同payload回既有結果；同ID異payload拒絕`COMMAND_CONFLICT`；拒絕不得多扣資源、多擲掉落或新增戰鬥效果。

必須區分：輸入接收、資格判定、CastStart、Launch、Impact、EffectApplied、Death、EncounterResolved。動畫標記可以訂閱事件，不能反向成為權威。

## 8. 施法、GCD、獨立CD與資源

**FR-CBT-004**：技能定義分列castMs、channelTicks、GCD、spellCD、categoryCD、recovery與資源成本；不得統稱「冷卻」。來源profile逐欄對照來源，F1候選預設GCD1500ms。

- `CastStart`：檢查資格、目標、資源、控制、school lock、CD、GCD、移動；成功建立施法token並啟動GCD。
- `Launch`：重新驗證必要條件；原子扣成本與啟動spell/category CD；只有一次launch。
- `Impact`：依effect契約取用守方當時防禦、有效aura與命中結果；不得在start預算後又在impact乘第二次。
- Q1／P1b的取消、打斷與owned-GCD token行為保持既有契約；F1新增 `retain-started-gcd` 候選policy：取消／被斷不退已啟動GCD、不扣尚未launch成本。這是明示原創差異，不悄改來源路徑。
- 中途死亡取消pending cast；已launch效果是否保留由effect.kind表列，v1直接傷害投射物在目標死亡後無效，不轉移新spawn。
- channel、持續傷害與多段技能在完成其tick／取消／proc驗收前停用，不把它們當單次damage複製。

**FR-CBT-005**：資源單位保存raw與displayScale，百分比mana成本使用baseMana或maxMana須由技能明示。研究Pummel 100raw=10顯示怒氣的契約不變。

F1候選資源：魔法系mana，INT映射容量；劍士戰意0..1000raw，建立全新戰鬥角色時為0，一般跨Encounter不清空，合法普攻launch命中後+100，實際受敵對傷害+50（每1000ms至多一次）；盜賊後續energy0..100、每1000ms+10。這些生成規則是本作提案，不冒稱AC完整資源系統。

戰外mana每1000ms恢復最大量的2%（整數、最小1）；戰內每5000ms恢復baseMana的1%。戰意離戰10秒後每秒-100；energy恢復須由其profile啟用。研究profiles無regen，不能套用正式PvE設定。

F1候選另有戰外HP恢復：離戰滿5000ms後，每1000ms回最大HP的2%（整數、最小1），戰內無自然HP恢復。這是持續時鐘上的明確效果，不是換裝／recalc補滿。

消耗品候選：HP藥回maxHP的20%、mana藥回maxMana的10%，各售價10貨幣、每stack20；兩者共用30000ms CD，整數floor且cap到max，僅成功launch才扣1瓶。可移動使用、casting／硬控中不能使用；PvP研究禁用。補品不得成為無限可續堆疊的防禦，藥品淨成本與常規收益一起驗收。

## 9. 控制、DR、解控、打斷與反制

**FR-CBT-006**：控制由category／mechanic／effect flags決定，不從中文名稱猜DR分組。每次套用記原始時長、DR倍率、實際時長、原因、免疫與來源。

研究HoJ既有契約：各階3／4／5／6秒；DR倍率1、1/2、1/4、0；最後live aura結束後嚴格大於15000ms才reset。第4次immune不能誤刪仍有效的既有控制。此窄子集不是所有WotLK控制的規則。

F1各控制須綁定來源category或明示`rh:`原創category；玩家與怪物DR policy分開。首領不能用「全部免疫」取代設計：其可打斷讀條至少保留一個有效反制，硬控制是否有效列入敵人def。

F1震懾明示採原創 `rh:f1-player-stun/v1`：category/exclusiveGroup=`rh:dr/stun`，基礎3000ms，命中前level的倍率[1,1/2,1/4,0]、正時長trunc；同組跨施放者重套先決定DR，非immune才替換live aura，immune不移除既有控制。最後live aura移除（含解縛）才啟動inactive計時，嚴格>15000ms reset；仍有live aura時不reset。t0首次stun到3000，t18000第二次仍1500ms，t18001全3000，t45000也全3000。普通怪另採 `rh:f1-creature-stun/v1`，本切片選相同倍率／reset但獨立狀態及ID；boss僅依EnemyDef明示免stun，不免打斷。這是本作明示選擇，不從HoJ研究名稱默推。

**FR-CBT-007**：打斷只對有效、interruptible且符合school mask的cast作用；打斷空讀條按技能合法使用消耗成本/CD，但不平白鎖學派。被鎖學派以外的技能仍須過GCD、控制、資源與資格。

**FR-CBT-008**：解控必須列可解除mechanic、使用時機、可否在控制中用、免疫是否附帶及冷卻。未映射的卡片免疫不得直接解除或縮短控制。

**FR-CBT-009**：假唱、空斷、跨學派回應、控制→爆發→防禦／解控、LOS撤退均是必要驗收。AI不得因玩家按下取消的未公開意圖而完美反應；僅使用已感知的cast事件。

## 10. 傷害、命中、暴擊與攻防交換

### 10.1 共同結算順序

`合法launch → target/impact條件 → 命中（若技能有roll） → 暴擊（若允許） → base/power → 進攻乘區 → 來源/本作防禦乘區 → guard → 一次終端取整 → HP變動 → death/trigger排程`。

整數安全範圍、乘區、round/floor與signed domain均版本化。零傷害／吸收／反射為不同effect，不用負damage偷偷治療。所有連鎖proc有最大深度與每事件觸發次數，未驗的proc停用。

**FR-CBT-010**：Q1維持無RNG研究damage；F1命中與暴擊僅套用白名單效果。控制／打斷不可因通用物理miss或暴擊而暗改來源資格。防禦技能、解控不擲命中。

F1候選：普攻命中basis points=`clamp(9000 + 20*(HIT-FLEE),7500,9900)`；暴擊bp=`clamp(round(100*(CRIatt - 0.2*LUKdef)),0,1500)`；暴擊傷害倍率1.5，不繞過guard或DEF。這些是**原創壓縮**，不是RO原生damage／暴擊規則。未核定前不可寫入來源公式。

**FR-CBT-011**：防禦在impact取樣。相同裝備與輸入序列的「有guard／無guard」必須造成可解釋的差異；無資源、CD中、被控制而不能反制的情境，不能拿來證明玩家永遠有反應機會。

### 10.2 反制窗口的有限保證

Q1指定W1為單攻擊者、無CC、雙方有資源且反制可用；probe讀條2000ms。t0即可合法回應，1000ms只是原創假設預算，不是輸入gate；t1999回應仍及時，advance到2000命中後不追溯撤銷。

F1必須逐組技能／build重算「最早合法回應時間、可見威脅、此前綴傷害、回應後結果」；不得把W1紙面10–40秒推廣成所有敵人或多人TTK。獨立的 [F1-ACCEPTANCE.md](F1-ACCEPTANCE.md) 固定 F1-01～06：假唱／空斷、換學派、控制爆發與解控／防禦、LOS、夥伴解圍、完整 kit 與極端 build。每案有無回應對照、合法性前置與失敗判準；候選配置中的概要不是已執行的產品測試。

候選體驗目標：同級普通遭遇15–35秒，精英45–90秒，首領2–4分鐘；這是實玩調校目標，不是來源規則或已測結果。裝備提升可以縮短，但不能以殺怪速度代替反制品質。

## 11. RO成長與六素質

**FR-GRW-001**：base stats各1..99、bonus與total分列；BaseLv1..99；novice JobLv1..10、六一轉JobLv1..50。只開放實際已匯入且有完整技能內容的職業，不造出既有來源沒有的Knight資料。

F1角色建立候選：all1＋48自由點；單點成本使用目前adapter `floor((value-1)/10)+2`，只對value1..98合法；升至L級取得`floor(L/5)+3`。這選擇與歷史文件`floor((L-1)/5)+3`存在差異，採來源／程式版本綁定，禁止混用。既有UI的all9＋48不能無審查當成同一ledger。

**FR-GRW-002**：點數帳本`granted-spent=unspent`，不足、超界、未知素質、NaN／Infinity／fraction整份拒絕。調試送點與正式角色分開，不能用debug旗標進正式獎勵庫。

### 11.1 映射責任

| 素質 | RO來源診斷 | Q1現階段 | F1候選產品用途 | 明確不做 |
|---|---|---|---|---|
| STR | statusATK主／副項、負重 | physicalPower的一部分 | 同左＋職業裝備條件 | 不重複乘STR、不卡片再乘一次 |
| AGI | FLEE、ASPD／普攻間隔 | deferred，無主動收益 | FLEE影響普攻命中；有限普攻haste | 不改GCD／CD／DR／移速 |
| VIT | HP、softDEF／MDEF | 有界HP | 同左＋有界物理防禦 | 不自帶控制抗性或縮短stun |
| INT | SP、MATK、MDEF | mana容量／magicalPower | 同左＋有界魔法防禦 | 不把SP變怒氣／energy |
| DEX | statusATK、HIT、cast ratio | power中已計一次，其他deferred | HIT＋有限施法haste；遠程power主項 | 不允許DEX144/150觸發正式模式瞬發 |
| LUK | statusATK、CRI、perfect dodge | statusATK副項，其他deferred | CRI影響允許效果的有限暴擊 | 不增加稀有掉率；perfect dodge本版後置 |

**FR-GRW-003**：Q1和F1不得靜默切換。完整成長v1的驗收必須有六項素質在至少一個合法build上的實際用途；只有Q1不得標示「完整六素質融合完成」。沒有消費的來源欄位須顯示deferred與原因。

### 11.2 量值與時序候選

保留RO純函式產生`H_RO/SP_RO/statusATK/weaponATK/refineATK/cardATK/MATK`。本作量值只轉換一次：

```text
P = statusATK + weaponATK + refineATK + cardATK
M = floor((MATKmin + MATKmax) / 2)
HP = 2000 + floor(2000 * H_RO / (H_RO + 1000))
mana = 10000 + floor(10000 * SP_RO / (SP_RO + 100))
physicalUnit = 200 + floor(100 * P / (P + 200))
magicalUnit = 200 + floor(100 * M / (M + 200))
```

這是沿用待核定Q1的原創量值方案，不是官方最終傷害公式；F1把unit按本作技能係數轉成damage。合法域H_RO1..10000000、SP/P/M0..1000000；上界HP3999、mana19999、unit299。中間加總也要驗safe integer。

F1新增候選：`agiHasteBp=floor(1000*totalAGI/(totalAGI+100))`，普攻間隔`max(1000,floor(baseAttackMs*10000/(10000+agiHasteBp)))`，baseAttackMs=1500；`dexHasteBp=floor(1500*totalDEX/(totalDEX+100))`，可縮減的非零讀條`max(800,floor(baseCastMs*10000/(10000+dexHasteBp)))`。禁止為套800下限延長原本瞬發技能；來源短讀條若不符本作窗口，須另立技能映射而非冒稱保留原值。

F1物理／魔法防禦各用來源hard+soft的非負和R：`reductionBp=floor(2000*R/(R+200))`。最多接近20%；硬防／soft不同單位在此相加是本作指標，不是原RO公式。race／size／element桶與免疫等仍須各自開新受測policy，不能再乘進這個v1damage。

### 11.3 流派驗證

Q1相同cost1059／budget1292的Base99 Job50劍士來源模板：M=`80/30/70/20/40/10`，C=`20/30/40/80/70/10`，按STR/AGI/VIT/INT/DEX/LUK排列。

| 結果 | M物理／耐久 | C魔法／DEX |
|---|---:|---:|
| 來源RO HP／SP | 6958／249 | 5758／374 |
| Q1 HP／mana | 3748／17134 | 3704／17890 |
| physical／magicalUnit | 244／213 | 219／257 |
| 魔法burst1.5，末端round | 320 | 386 |
| 同擊再guard0.5，僅末端round | 160 | 193 |

上表是研究量值基準，不等於F1打開haste／防禦後的實戰結果。F1另加AGI／DEX／LUK高投資模板與通用低投資模板，以相同有效點數成本、裝備價值、命令、RNG種子做對照，不能暗送更多點證明流派較強。

## 12. 職業、技能樹與本作技能

**FR-JOB-001**：RO job決定成長／裝備資格；本作skillbook決定技能；AC研究class只屬研究profile。不能因「劍士」名稱直接給warrior來源資格，或為通過測試教原SourceDuel mage學HoJ。

| 職業 | 本作角色定位提案 | 資源 | v1內容狀態目標 |
|---|---|---|---|
| novice | 通用操作與轉職教學 | mana | 進入流程可用 |
| swordsman | 近身壓力、防禦交換、打斷 | 戰意 | 切片完整 |
| magician | 讀條／假唱、學派切換、走位 | mana | 切片完整 |
| archer | 距離、持續壓力、視線 | mana | 後續內容包 |
| thief | 接近／脫離、機動與打斷 | energy | 後續內容包 |
| acolyte | 回復、淨化、保護隊友 | mana | 後續內容包 |
| merchant | 經濟與道具配置、重擊 | mana | 後續內容包；不先實作交易市場 |

F1初始技能全用`rh:`ID。以下是可做greybox的**原創候選**，不是WoW／RO原技能原值；參數必須進資料表。

| 技能 | 時序／CD／成本候選 | 功能與限制 |
|---|---|---|
| 共用普攻 | interval1500ms；無GCD；物理unit×0.5；成本0 | 近戰3m，遠程由武器表定義；F1才允許hit／crit |
| 劍士：破勢 | 瞬發／GCD1500／CD6000／戰意200 | 物理unit×1.0；無stun |
| 劍士：截流 | 瞬發／無GCD／CD10000／戰意100 | 有效讀條打斷、鎖其school4000ms；空斷照扣 |
| 劍士：堅守 | 瞬發／無GCD／CD30000／成本0／持續3000 | 傷害×0.5；可邊讀條用、受硬控不能用 |
| 劍士：蓄勢 | 瞬發／無GCD／CD30000／成本0／持續4000 | outgoing×1.5；可見威脅標記，不疊第二個同桶 |
| 劍士：震懾 | 瞬發／GCD1500／CD45000／戰意300 | stun3000ms，明示原創stun category與DR |
| 魔法師：霜矢 | cast2000／GCD1500／CD0／mana200 | frost magicUnit×1；可打斷，移動取消 |
| 魔法師：火花 | cast1500／GCD1500／CD0／mana250 | fire magicUnit×0.8；可打斷，供school選擇 |
| 魔法師：結界 | 瞬發／無GCD／CD30000／mana300／持續3000 | 傷害×0.5；不等於吸收盾／免疫 |
| 魔法師：解縛 | 瞬發／無GCD／CD60000／mana300 | 解除明示root/stun，控制中可用；不清school lock |
| 魔法師：遏止 | 瞬發／無GCD／CD15000／mana250 | 有效讀條打斷，鎖school3000ms；不附額外silence |
| 魔法師：匯能 | 瞬發／無GCD／CD30000／mana0／持續4000 | outgoing×1.5，不跟同類加成堆疊 |

補充技能預設：近戰攻擊／截流／震懾3m，霜矢／火花／遏止30m，其他self；敵對target技能都驗LOS、存活、hostile。所有主動技能預設不可在casting／硬控中使用，只有guard與burst允許casting、解縛允許受控；未列例外不自動取消舊cast。物理技能prevention=none；魔法師技能prevention=silence、各攻擊學派如表，其餘arcane。guard／burst在impact時取樣；瞬發技能不受DEX的800ms下限延長。v1沒有技能預輸入buffer，GCD未就緒明確拒絕，按鍵repeat不自動連放；T的普攻開關是獨立持續命令。

本版主動技能先單階，技能點按job ledger每次Job升級+1。novice普攻自動可用；轉職時免費授予該job的首個主攻（劍士破勢／魔法師霜矢）。其他技能各花1點，Job2解鎖打斷、Job3解鎖guard、Job5解鎖burst、Job8解鎖震懾／解縛；魔法師火花另於Job4解鎖。novice點數不轉成一轉點數，剩餘點保留在其job ledger供後續內容，不假造本版不存在的被動收益。先驗前置、等級與互斥，再原子扣點。退點只退實際付費學習，不退免費技能；僅戰外訓練服務，v1候選免費重配但保留ledger，不憑此決定正式經濟。

## 13. 裝備、卡片與物品

**FR-ITM-001**：定義與實例分離；每件實例有不可重複uid。6個裝備位置：weapon、armor、shield、headgear、accessory×2；雙手武器與盾互斥。refine0..10、槽0..4、卡片targetSlot及job資格逐件驗證。

**FR-ITM-002**：同ID卡可在合法不同槽重複；instance uid不可重複。來源modifier有signed、ratio、百分點等不同單位；例如已知Knife＋Baphomet的負HIT需保存來源診斷，不把所有負數一律拒絕。

正式F1白名單v1只開放：六素質flat、HP/SP flat／ratio、ATK flat、MATK百分點、HIT/FLEE／CRI flat、有限的本作防禦指標。未實作的元素吸收、反射、完全迴避、splash、種族／體型倍率、永久免控等**不得在正式可裝備目錄中販售或掉落為可用效果**；實驗室可展示來源值與deferred。

稀有品優先提供情境流派或配裝替代，不越過haste／damage／mitigation安全界線。LUK不改稀有掉率，避免所有長期farm被迫換幸運套。

**FR-ITM-003**：配裝前顯示來源值、映射值、增加／失去的有效能力及deferred；戰中更換／重配回`PROFILE_LOCKED`，不能因重建actor免費補血、清CD或重骰。

候選背包60個非堆疊槽，材料可堆999，貨幣int64字串儲存；滿包戰利品進pending reward chest，不能因容量不足刪掉已取得稀有物。領取與拾取共用rewardId去重，存檔包含待領項目。

## 14. Base／Job經驗與長期養成

以下均為**本作可計算候選曲線**，不是天堂或RO原生經驗表：

```text
Base XP to next L (1 <= L < 99) = 50 + 25*L + 10*L*L
Novice Job XP to next J (1 <= J < 10) = 5*J
Other Job XP to next J (1 <= J < 50) = 30 + 15*J + 5*J*J
Normal monster Base XP at monster level M = 20 + 4*M
Job XP reward = ceil(Base XP reward * 3 / 5)
Elite XP factor = 3; Boss XP factor = 10
```

**FR-ECO-001**：每個合法死亡spawn最多一筆RewardPlan；等級提升以XP帳本迴圈處理，跨多級點數只發一次，剩餘XP帶入下一級。max level不再累積可重新兌換的overflow；清楚顯示已達上限。

v1切片只配置Base1..20區域；模型保留1..99但不承諾99級內容。高等擊殺低等怪仍有原創掉落判定，XP可採候選等級差倍率：怪物低玩家超過10級時×0.25，其他×1；同一乘區只取整一次。不得偷偷改稀有率補償或懲罰。

## 15. 常規收益、稀有掉落與重複物品

**FR-ECO-002**：常規收益與稀有roll分開。無稀有掉落的玩家仍能用貨幣／材料購得基礎裝備與推進能力；不能讓稀有品成為進入所有新區域的硬門票。

普通敵人候選獎勵表：貨幣均勻整數6..10，材料1；裝備類別獨立p=1/50，卡片類別p=1/500，命名稀有物類別p=1/5000。每類獨立一次，不是同一個互斥roll。`lootPools` v2 固定：裝備 `rh:gear/01..24` 各權重1（總24）、卡片 `rh:card/01..12` 各1（總12）、命名稀有 `rh:rare/01` 權重1。指定裝備／卡／稀有物每殺機率分別為1/1200、1/6000、1/5000；不得以「任何卡」機率代替指定卡。這些 ID 是設計池，未完成 ItemDef／授權／白名單檢查前不可載入正式掉落。

常規商店基礎裝備價格300，材料升級配方成本40，重複裝備拆解1材料；重複卡片轉10收藏碎片，只兌換外觀／收藏條目，不兌換同稀有物。v1無保底與自動加率，未取得也有常規進度。上述選擇明列，後續可另案改為保底，不可暗中實作。

**FR-ECO-003**：對每個p報告：P50／P90／P99首次取得嘗試數、N次未取得比例、每遊玩時長的分布。獨立同率roll可用`Pr(no drop after N)=(1-p)^N`、`Q(q)=ceil(log(1-q)/log(1-p))`驗證；改成條件掉落後不可繼續套幾何分布。

90次有效擊殺／小時只是模擬假設，不是實玩結論。30分鐘期望貨幣=360，基礎裝備300可由常規進度追求；卡片p=1/500的中位首次取得約347次、命名稀有物p=1/5000約3466次，兩者須由配套驗證程式重算，不能只報平均。

**FR-ECO-004**：必要情境：15／30／60／120分鐘；0／10／40／100小時仍未掉稀有物；低效率／中位／高效率玩家；重複掉落與滿包；100000個模擬玩家。分析時間假設、seed集合、版本與置信區間分列。

平衡指標：常規貨幣總流入／流出、裝備目標達成時間、材料滯留、藥水淨成本、掉落集中度。死亡不產新獎勵、訓練不產貨幣、事件重試不增加供給。

指定物尾部與常規可達進度見 [ECONOMY-TAIL.md](ECONOMY-TAIL.md)／`design-report.json`：45/90/180 殺每小時均已含死亡停機，再扣21/36/60瓶每小時×10貨幣，不重複扣停機。0/10/40/100小時無任何稀有品時，報告可買的常規裝備、材料升級與淨收入；這是候選確定收益／期望貨幣模型，不是實玩或十萬玩家模擬。24件常規裝備各300、各一次40材料升級只提供有限戰力目標；收齊後貨幣／材料仍累積，**不承諾無限常規戰力成長**。D03 必須明確接受這個後段上限或另提設計，不能用收藏／庫存掩飾沒有新戰力目標。

## 16. PvE遭遇、敵人AI與死亡

**FR-PVE-001**：普通敵人至少分近戰追擊、遠程拉扯、可打斷法師、保護／治療者；精英有兩個可識別機制，首領至少一組可解法的機制。不得用高HP／無限傷害代替行為設計。

敵人使用感知→意圖→合法命令的相同接口。規則AI為確定性狀態機／行為樹；感知有限，不能讀玩家隱藏冷卻、未完成輸入或未公開背包。

- F1敵人反應延遲候選250..650ms，由遭遇seed決定，不每幀重骰；看見讀條後才可規畫打斷。
- 所有危險主動技有可辨識讀條／地面預警或事前狀態；瞬發技能不假裝有獨立反應窗口，必須在整組攻防budget中評估。
- leash距離、失去目標、脫戰補滿、復活respawn由spawn def明定；新spawnId不重用上一代target引用。
- 世界普通敵人respawn候選30000ms；未實作的離線世界更新不可靠系統時鐘快轉獎勵。

第一輪遭遇原型（原創、Base1配置）：近戰敵HP1800、速度4m/s、普通擊unit×0.30／間隔2000ms；施法敵HP1600、讀條2500ms、magicUnit×0.45、CD4000ms、射程20m；遠程敵HP1500、physicalUnit×0.25／間隔2500ms、射程18m、保持8m距離；保護者HP2200、每12000ms對10m內一名同伴給3秒guard×0.5，不附無敵。怪物HP／傷害成長只從固定EnemyDef讀取；不能暗中依玩家配裝縮放。這四個是行為及反制樣板，不是12種怪物完整資料；新增變種／精英／首領要各自有def、掉落表與acceptance。

**FR-PVE-002**：v1死亡候選為回據點、掉落已完成獎勵保留、不掉經驗／裝備／貨幣；消耗時間仍是成本。這是明示原創選擇，不是天堂死亡懲罰復刻。復活／離場不能回滾已提交RewardTransaction。

訓練場與研究對戰只產戰鬥報告。正式PvP獎勵、死亡懲罰、隊伍分配與裝備差距均由獨立模式規格決定；不得用本地訓練預設推定。

## 17. 夥伴、NPC記憶與世界事件AI

**FR-AI-001**：即時戰鬥不用LLM決定每幀技能；本機BT每100ms規畫，Command驗證與模擬持續。LLM最多提供高層戰術、對話與事件候選，無模型時仍可完整玩主要迴圈。

**FR-AI-002**：夥伴指令最少Follow、Hold、Focus(target)、Protect(actor)、Retreat、InterruptPriority。玩家命令優先於模型建議，持續到玩家解除或目標失效；模型逾時不得清掉命令。失效回報原因並採預設安全策略。

模型建議必須帶snapshotRevision、有效範圍、expiry與白名單intent；過期／未知目標／非法技能拒絕。模型不可直接返回傷害、掉率、點數或物品實例。

**FR-AI-003**：NPC記憶分「規則事實」和「敘事摘要」。規則事實來自事件帳本；摘要可重建、可刪除，不作發獎、仇恨或資格權威。玩家可查看／清除非必要對話記憶；不預設上傳存檔／對話給外部服務。

模型呼叫經可停用adapter與明確資料範圍；API key不放前端或存檔。離線、逾時、限流、schema錯誤、prompt injection皆回規則模板；不新增帳號、不默認付費生成。

**FR-AI-004**：事件由`eventTemplateId + worldEpoch + instanceId`標識，狀態`eligible→active→completed/failed/expired`；同一completionKey最多發獎一次。內容不能要求模型自己判定「任務完成」。

開發期AI的新技能／美術／劇情先放候選content pack，經schema、來源／授權、性能與實玩驗收後發布為版本；不得在玩家對戰中動態改規則。

## 18. UI、可讀性與聽覺回饋

**FR-UX-001**：HUD包含玩家／目標／夥伴HP、資源raw對應顯示、可打斷施法條、GCD與獨立CD、school lock、控制／DR、消耗預覽、當前目標距離及LOS拒絕原因。

六素質面板同時顯示base／bonus／total、花費、剩餘點、來源衍生值、映射後有效值與deferred清單；換裝可比較，但戰中不可提交。

**FR-UX-002**：傷害、格擋／guard、打斷成功／空斷、免疫、控制遞減、技能拒絕有不同視覺與SFX，不只靠顏色。可調字體、色弱替代標記、震動／閃爍／音量與減少動態效果。

鏡頭震動、hit-stop只能影響表現，不凍結權威時鐘、偷延長CC或改命令排序。WebAudio解鎖需玩家手勢；AudioContext running不是人耳驗收，無音訊權限仍可玩。

掉落面板顯示常規所得、稀有物、重複品去向與pending領取；不得用假稀有特效誤導掉率或獎勵價值。

## 19. 存檔、交易原子性與重載

**保存風險先用獨立S0技術實驗驗證，不等待全部內容／經濟或A0完成。** 最小資料只含一次擊殺、一次消耗、commit後失聯重試及一次重載；另含強制死亡提交與真跨context互斥分支。領域memory-fault adapter與真IndexedDB／Web Locks分開報告，前者不冒充平台PASS。詳見 [S0](EARLY-VALIDATION.md)；以下正式原子性、RecoveryCarry、死亡及互斥門檻不降低。

**FR-SAV-001**：正式單人存檔採IndexedDB交易、版本化紀錄、明確寫入權威；舊RO沙盒資料與research記錄獨立namespace。未知舊save回`IMPORT_REQUIRES_REVIEW`，不能自動套all1/all9點數。

**FR-SAV-002**：獎勵交易一次原子提交：EncounterResolved證明、rewardId／lootroll結果、XP／currency／items／pending chest、去重標記、revision。任一失敗全部不提交；重試回既有receipt。不得先記「已領」再發物或先發物後記去重。

**FR-SAV-003**：正常存檔先驗schema、digest、ownership、uid唯一與帳本平衡；保留上一版可還原副本。遷移是純函式、不可變輸入、先驗後發布；新格式失敗不覆寫舊save。

v0.2 候選採 **durable-cost-carry-abandon-unfinished-v2**：戰外、無施法／待結算傷害才建立完整可續行 checkpoint；每筆持久收益或消耗（含獎勵、事件、商店及消耗品成功 launch）必須在同一 transaction 寫入該 durable revision 對應的 owned player／companion RecoveryCarry。Carry 不是 active snapshot，而是當時已支付成本的恢復錨點：當前 HP／resource、GCD／獨立／共享CD、DR／school lock、負面 aura 與週期 tick 剩餘時間；包含 profile/ruleset/content 身份與邏輯時間。消耗品先計算含回復／CD的 post-launch state，原子扣物並將該 post-state 寫入 carry，成功後才發布到 actor；交易失敗不能先回血。

重載先讀最新 durable revision／receipt／tombstone，**成本只用同 revision 的 carry，不用更舊 checkpoint 的 HP、mana 或 ready cooldown**。位置可回最近戰外 checkpoint；放棄尚未完成遭遇、取消未 launch 施法與待結算效果，不給獎勵，新 session／spawn generation 不重用舊身份。正面 aura 丟棄且不退 CD／成本；負面 aura／DR／school lock 的剩餘時間原樣保留，不因關頁流逝或重開時長。致死必須強制 durable death mutation：同一根事件的HP0／dead／carry先原子落盤，成功後才發布權威Death／死亡UI／回城完成；即使無獎勵／消耗也必須做。提交中僅為待提交致死計算，時鐘與結算暫停；提交失敗不得發布死亡，僅可重試或只讀退出。提交後的死亡重載仍為dead／HP0；若關頁發生在任何死亡提交之前，只能回最近持久carry，不能宣稱尚未提交的死亡已被保證保存。正式復活另走明示規則與持久交易。這個保守政策可能損失尚有效的正面增益，須由 D06 核定。

最新 carry 缺失、版本不符或低於 durable revision 回 `RECOVERY_CARRY_MISSING`，只讀保留資料，不能默默 fallback 舊成本。沒有新持久變更的後續未完成戰鬥可回到上次 carry，但該段無收益且全部作廢，不得留下敵方傷害／獎勵／消耗物差異。戰內成長仍待合法戰外 rebind，新容量只 cap、不補差額。若需中途續戰，另實作完整 active snapshot＋pending events／RNG／dedup cache，不能把 carry 說成續戰功能。

單人F1失焦／選單暫停時凍結整個遭遇模擬時鐘與雙方行動，恢復後從原timeMs續行，不把背景的真實時間灌進CD、regen、respawn或收益；沒有離線練功收入。模型在暫停期間抵達的建議還須過revision／expiry檢查。研究頁沿用其既有手動／即時時鐘契約；未來線上模式不得暫停全服，另定斷線規則。

**FR-SAV-004**：多分頁寫入必須使用瀏覽器可驗證互斥（如Web Locks），不支援時第二分頁只讀，不以BroadcastChannel當作強鎖。跨裝置同步／惡意修改防護是未來伺服器契約，不由本地hash保證。

## 20. 技術架構與擴充界面

**FR-ARC-001**：分層：`SourceAdapters → CharacterDerivation → RulePolicy → CommandGateway → Simulation → RewardService → SaveRepository`；Presentation與AI都走Gateway。只有必要的domain型別跨層，不讓UI直接改actor或inventory。

推薦模組（候選路徑，非本輪建立承諾）：

```text
src/data/source/               固定來源索引，不手改generated
src/data/rulesets/             profile/skills/jobs/loot/encounters
src/domain/character/          schema、ledger、裝備、純derived
src/systems/combat/            來源RO回歸
src/systems/pvp/               既有PvP核心＋薄adapter
src/domain/world/              場景、spawn、感知、移動
src/domain/progression/        XP／獎勵交易／drop／經濟
src/core/persistence/          versioned repository、migration
src/ai/                       BT、命令仲裁、LLM可選adapter
src/ui/                       HUD／面板／可讀性
```

先採用既有RO純函式、PvP core、catalog與source tests；在有界adapter組合，不先建大型ECS、插件總線或重寫引擎。當核心API確有缺口，新增變更單、接口差異及回歸，再動核心。

**FR-ARC-002**：擴充pack需有manifest、版本、依賴、ID namespace、來源與授權、schema及固定digest；只允許受信任資料／預先審查腳本。內容包不能經JSON注入任意JS、OS指令或URL取檔。

## 21. 確定性、RNG與記錄

**FR-DET-001**：命中／暴擊／掉落／AI反應使用分離的版本化seeded RNG stream，記seed與counter。粒子、音效、UI隨機不消耗遊戲RNG；不能用全域Math.random作權威。

每個stream使用已測的32-bit整數PRNG演算法與golden vectors；`boundedInt(n)`用rejection sampling避免模偏差。PRNG不提供安全性；線上獎勵seed必須由伺服器持有，不能送前端讓玩家預知。

**FR-DET-002**：重播封套保存全部來源／policy／content/profile digest、actor順序、命令、seed、版本與事件摘要。不同frame分割產相同事件與最終snapshot。版本不符拒絕或明示遷移，不假稱可重播任意舊版本。

調試面板可看規則事件，但NPC/AI只能讀其已知資訊。記錄不包含API key、私人對話原文或無必要個資。

## 22. 效能、品質與安全門檻

**NFR-001**：參考場景為32 actors、200活動投射物、1080p、持續120秒；目標median≥60FPS，主執行緒frame p95≤20ms，1% low≥40FPS。另測無GPU加速／低畫質；目標不是已驗結果，證據記實際硬體、瀏覽器、版本、背景負載與trace。

**NFR-002**：上述場景模擬每step p95≤8ms、輸入到本地可見回饋p95≤50ms；模型延遲0／3／30秒與離線不增加CombatCore等待。不要把系統動畫時間算成按鍵響應時間。

**NFR-003**：TypeScript strict、相關Vitest、build與資料重現性通過；公式／ETL／存檔／安全修改有獨立唯讀review。測試、獨立review、實玩、FPS、人耳音訊及發布分列。

**NFR-004**：外部文字視為不可信資料；禁止DOM innerHTML直接插入、動態eval內容包、前端key與無限制資產路徑。儲存／模型輸入有長度上限。遊戲暫停、裝置失焦、低電量或分頁節流不得導致跳過一段CD／多發獎。

## 23. 範例完整遊玩故事

1. 建新角色，以all1／48點開始；選擇力量與體質，preview能看見來源HP與本作HP，不允許負點。
2. 完成原創教學，轉劍士；職業／技能ledger與原有novice ledger分開，不讓顯示職業名稱決定AC來源資格。
3. 在greenreach打普通敵人，戰意由0累積；常規金幣／材料每場結算一次。
4. 遇到法師，劍士靠近時看見讀條，截流打斷；假唱教學另用合法魔法師角色：取消霜矢誘使敵方空斷，再等已啟動 GCD 結束後出招。劍士原有全瞬發 kit 不憑故事新增讀條技能。
5. 精英控制後準備爆發，夥伴按Protect指令行動；無模型也用BT完成掩護，玩家在合法時機guard降低impact。
6. 回城用常規收入買基礎裝備，鑲一張合法卡；面板說明收益，戰外更新profile。
7. 探索echo-quarry取得重複裝備，轉材料而非無用垃圾；未掉稀有仍能推進目標。
8. 存檔、關頁、重開，點數／裝備uid／NPC事實／已領獎勵／待領寶箱一致，不補滿一個仍被當成active的舊戰鬥。

這個故事是v1切片驗收入口，不用抽象「系統很多」代替真實玩家流程。

## 24. 決策與實作閘門

本SPEC已給推薦設計，不要求先回答所有問題才能閱讀或拆工；但以下涉及產品承諾，不能在工程中默認批准：

| 決策 | 推薦提案 | 未核定前可做／不可做 |
|---|---|---|
| D01 發行／模式 | 先本機單人PvE＋訓練；正式PvP另spec | 可做隔離技術實驗；不建排位、交易或宣稱MMO |
| D02 成長policy | 先Q1研究證明，再獨立審查F1六素質 | Q1原案仍待核定；不把新F1係數倒灌來源 |
| D03 長期經濟 | 採本候選收益表，無每日／保底／掉裝 | 可跑離線模擬；不替真實玩家發獎 |
| D04 內容規模 | 先兩職業／三戰鬥區；四職業後續 | 可依接口寫內容規格；不承諾六職業全驗收 |
| D05 AI外部服務 | 預設本機BT＋模板；模型可選 | 可做無網路假回覆測試；不可自動付費或送玩家資料 |
| D06 重載恢復 | durable-cost-carry＋放棄未完成遭遇；正面 aura 丟棄、不返成本，負面剩餘時間保留 | 新候選取捨須 owner 明確接受；不能沿用 v0.1 的重載規則 |

**FR-GATE-001**：核定記錄須帶SPEC版本、候選配置digest、接受／修改項目與範圍。修改本SPEC不自動更新已核定來源profile；每項工程有唯一writer、固定基線、明確acceptance與回退方式。

本文件完成的意義是「產品、規則、接口、資料、風險與驗收可追蹤」，不是「現在立即可宣稱全遊戲完成」。真正工程起點與相依順序見ROADMAP。


## 25. v0.3補充的有效範圍

MAPPING與CONTENT提供原創候選資料及六套lab輸入；AI-SAVE納入P-SRC/P-SAV/P-CANON/P-AI細節和有限參數。其資料不是現有遊戲pack、原作規則或已核定配置。正文原係數與候選配置保持，新增內容以其獨立候選version明示。若未來採納需適用D決策與獨審，再實作；不允許從docs直接import產品。

基底驗收分L0原規則／L1真輸出接真入口／L2共享世界，完整畫面或原版client不是領域模擬前置；全stub／複製規則的runner不能代替被測模組。完整來源、儲存平台、視聽與效能仍分別取證。
