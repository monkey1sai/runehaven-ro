# 第一輪架構驗證與早期存檔實驗

隸屬 `RH-FOUNDATION-SPEC/0.3.1-draft`。依使用者三項回饋收斂工程回饋週期：先驗真模組接通與保存風險，不先製作三戰鬥區／全部敵裝卡。**這是SPEC修訂；下述實驗全部NOT_RUN，沒有因此授權產品工程／模型服務／新review。** [機器出口及案例](early-validation.json)。

## 1. 三個不同出口

| 出口 | 回答的問題 | 必需結果 | 不得擴稱 |
|---|---|---|---|
| A0 架構 | 同一組真模組能否跑通配點→RO衍生→合法技能→反制結果？ | 真資料流、遮蔽物、重播／frame切分、真夥伴指令與模型失效 | 完整F1六素質／職業平衡、內容、可靠存檔、長期體驗 |
| S0 保存技術 | 極小資料能否維持原子獎勵／消耗／重試／恢復及單writer？ | S0-D領域與S0-P平台結果各自報告；兩者全過才可稱完整技術實驗PASS | 完整經濟、正式存檔採用、所有關頁／磁碟故障安全 |
| C0 內容與長期體驗 | 完整切片是否好玩、可養成、可續玩且有足夠內容？ | 原§5、F1六案／高養成矩陣、經濟／保存／AI／性能等適用驗收 | 不能用A0/S0或素材數量代替 |

A0與S0可平行；S0不以A0或全部內容完成為前置。A0通過後才進完整內容驗收，C0的保存部分仍需S0平台證據。可提前做小型greybox／內容設計，但**不得讓全內容製作阻擋A0／S0第一輪回饋**。產品D01–D06與必要獨審仍獨立處理。

## 2. A0範圍：一張圖、兩種角色、一條資料鏈

### 最小輸入（作者候選fixture，非產品預設）

- 一張80000×60000mm greybox測試圖，僅一根閉矩形柱25000,15000至29000,23000。角色半徑350mm，20ms移動步進；不需要區域切換、敵人目錄、美術或音訊。
- 劍士／魔法師兩種job，Base20／Job10、裸裝、無卡、無buff；不是先做24裝備／12卡。
- STR/AGI/VIT/INT/DEX/LUK：劍士20/1/20/1/10/1，法師1/1/10/20/20/1；創角all1＋48，升級2..20按原grant式，budget139、spent112、餘27。另用同job劍士10/1/20/1/20/1作重新配點對照，同花費；比較在新研究場次，不靠active重建補滿。
- 真 `calculateDerivedStats`＋固定rAthena job／lookup產出source HP/SP/ATK/MATK，再進真候選mapper與每actor技能adapter、同一真戰鬥core。不得把測試手寫HP/power、舊紙面M/C結果或runner自算傷害當衍生輸出。
- 封閉ephemeral `RH-ARCH-STUDY-candidate`／`rh:mode/arch-study/v1`：這是新增候選身份，現有parser/core未自動支援；只使用原core已支持的施法／GCD／guard／interrupt子集；job→本作研究role／book的映射另標original-design，不把RO劍士直接冒稱AC warrior、或教SourceDuel不合法技能。source資格與時序回歸必須保持。
- 研究技能最少霜矢、火花、近身打斷、self guard；量值取既有候選physicalUnit/magicalUnit及技能係數，取消／GCD等先固定並記錄所用研究core原policy，不暗換成完整F1。具體skill IDs為每actor私有，不讓對方借高power。初始mana為真mapped容量；劍士研究rage pool固定1000raw、起始1000，只是隔離研究場次的合法fixture，不是F1角色出生資源（正式F1仍0並須合法累積）。
- 基本對抗兩actor；夥伴案例可新增一個owned劍士實例，重用同job/book，不新增第三套職業內容。研究mode凍結、無持久XP／貨幣／物品／事件完成鍵。

### 真正被測模組與邊界

SUT包含RO derivation、profile validator/mapper、每actor skill adapter、真戰鬥core、最小位置/碰撞/LOS、clock、感知／玩家指令仲裁與本機BT。允許最薄命令入口，不以先做全遊戲UI／內容包／通用Gateway平台為前置；但角色／技能資格／資源與核心拒絕仍須真驗。

目前core尚缺的安全接點需先列最小API差異再實作及保留原回歸。例如launch LOS重驗不能由runner偷偷吞damage來假裝成功；若無真入口就記NOT_READY，不標PASS。可以新增必要薄adapter，不能複製一套戰鬥規則當測試器。

### A0五案與完成條件

| ID | 操作與預先期望 | 失敗判準 |
|---|---|---|
| A0-01 | 兩job合法ledger→真RO derived→真mapper→私有技能量值；同job重配對照產可追溯變化；非法點數／錯book／caller變更被拒且原物件不變 | 用手寫結果替代、全角色共用固定power、跨job借技能、拒絕後有副作用 |
| A0-02 | 同初始狀態／命令分支比較真讀條命中、合法打斷、impact前self guard；記visible threat／最早合法回應／prefix及成本/CD/school lock | 反制不改結果、空斷誤鎖、guard不在impact取樣，或把不同policy混同 |
| A0-03 | 移動繞柱／出距離與開闊對照，真幾何決定start及launch資格，不只傳固定LOS布林 | 遮蔽物只存在畫面、越牆、過程繞柱仍非法命中，或runner代扣/免傷 |
| A0-04 | 同code/config/source身份、role順序、有序命令／時間／seed；直接advance與30/60/144Hz驅動相同真模組 | 任一權威snapshot／事件／HP／資源／CD／RNG cursor不同，或靠濾掉差異得到相等 |
| A0-05 | 玩家InterruptPriority→真感知／仲裁／BT看到合法可斷讀條→送合法Command；對照模型離線／timeout／無效回覆 | 輸入等模型、玩家指令消失、fallback永遠noop、直接偽改HP或runner代發夥伴動作 |

A0-05的具體觀測：初始BT tick0先處理，t0外部讀條隨後接受／感知發布；研究夥伴已有該研究policy合法資源且在3m/LOS，下一個100ms BT step對敵方2000ms讀條產合法interrupt（不得把敵人250..650ms反應限制硬套夥伴）。無模型也中斷，扣原技能成本／CD與學派鎖；資源不足／不可見對照不得作弊。只驗一條InterruptPriority，不要求先完成六指令／NPC記憶／全部事件。

### 固定幾何fixture

基本對抗mage在20000,19000、sword在22000,19000，間距2m。繞柱分支另固定mage24000,14000、target30000,14000，target沿x30000以5000mm/s走至30000,17000，600ms完成；路徑不穿柱，但完成後施法線穿柱，必須在launch前形成LOS反例。夥伴案例重用基本mage位置，owned sword夥伴在22000,19000；player另置20000,22000，不和夥伴重疊。這些是獨立fresh fixture分支，不是測試中瞬移。

### 確定性封套

固定fixture seed1、初始狀態／session與actor ID、命令seq/atMs、模型回覆／fault排程及所有版本digest。10秒區間以不同frame序列提供**相同已接納elapsed**；正常30/60/144Hz每frame小於100ms，最後不足frame精確補齊，保留sub-ms／20ms餘數。超100ms stall按原clock cap另案，不錯要求不同實際模擬時間結果相同。

每次fresh instance使用同測試身份；逐事件比較atMs/ordinal/kind/actor/target/payload/ruleRefs及完整權威snapshot，不濾掉成本或RNG。若早期戰鬥子集無RNG，明記combat counter0；seed只驅動fixture/已啟用AI stream，不假稱F1 hit/crit已驗。全域Math.random不得暗進權威路徑。

A0五案全PASS＋同版本相關原回歸／build／適用獨審，才記A0 PASS。這只是架構接通證據；完整F1-01～06、高AGI/DEX/LUK／卡片與體驗門檻都留在C0，不被免除。無畫面可驗領域結果，顯示／輸入／聲音／FPS另驗。

## 3. S0：獨立、極小資料集的保存技術實驗

### 真模組與可替代上游

實際被測SaveRepository/readLatest/commitDurableBatch/recover、receipt／batch協調與至多一次active發布必須是真模組。獨立領域測試可把可信規則producer、時間、儲存fault／lease作fixture；不能把整個repository stub，或讓runner用Map自行發獎再說保存通過。上游fixture只支持保存契約，不冒稱真戰鬥死亡／經濟融合已驗。

S0-D可用具原子提交語義的可控memory-store驗domain；S0-P必須換真IndexedDB與真正跨context互斥。memory／單context PASS不升格平台PASS，BroadcastChannel不當強鎖；鎖不支持／lease失效時第二writer只讀，不能回落成兩個可寫context。

### 固定最小資料與時間線

只有一save、一player、一敵spawn、一種藥、一個掉落item與一張舊checkpoint；無完整商店／稀有池／地圖／NPC。

1. revision0：checkpoint HP1000/mana500、guard/item CD ready；inventory potion1，XP0、currency0。與carry0同交易。
2. 可信擊殺root固定一次RewardPlan：XP5、currency字串10、item uid=rewardId/0；revision1 carry HP700/mana450、guard remaining28000ms、spawn tombstone。這些是技術fixture，不是正式掉率或實際完成的戰鬥。
3. 消耗root在同邏輯時刻準備post-state：potion1→0，maxHP1000的20%回復使700→900、mana450、item/shared CD30000、guard28000；一次mutationId提交為revision2。
4. 故障注入在DB實已commit2後、回覆抵達前丟失。協調者仍pending／世界不advance；用原mutation與payload、舊expectedRevision重送，回原receipt，只發布已提交900一次，不再回血到1000或重扣物。
5. 重載讀latest2、同revision carry2而非checkpoint0；HP900/mana450、CD剩餘值、XP5/currency10、一個item與potion0保持。新session/generation拒舊callback，不用wall時間快轉。

### 六案及正式門檻

| ID | 層／測試 | 完成條件 |
|---|---|---|
| S0-01 | domain：一次擊殺＋一次消耗 | 收益／receipt／tombstone／carry原子且各一次；兩root順序及revision1/2正確 |
| S0-02 | domain：commit後回應遺失與同ID重試 | 回原receipt、當前store不倒退、active post-state只發布一次；異payload／失效lease拒絕 |
| S0-03 | domain：從舊checkpoint重載 | 使用最新同revision carry，缺carry只讀拒絕；舊session回覆不裝入新actor |
| S0-04 | domain：無新獎勵的死亡分支 | 從revision2複製場景；致死強制revision3/carry HP0/dead，成功才發布Death；abort未提交不發布，commit後reload仍dead，revive另交易 |
| S0-05 | platform：真IndexedDB abort／commit／關閉再開 | 實讀全舊或全新，非半資產；重開仍能查receipt／同revision carry，不以memory結果替代 |
| S0-06 | platform：真兩context／跨分頁writer | 一個writer；失鎖／無Web Locks能力的第二個只讀，不把通知機制當互斥；記實際browser／API能力 |

可以先報DOMAIN_PASS／PLATFORM_NOT_RUN，但**S0總出口仍PARTIAL而非完整PASS**。S0全過也只支持上述小資料與故障覆蓋；原SAV10／AT-27～29/36/37/41及正式schema、migration、quota、完整root批次等門檻保留，不宣稱任意關頁窗口零損失。D06未核定時只做隔離技術namespace，不能動正式角色保存或發獎。

## 4. 回報格式與非目標

每出口帶code/config/source/product manifest、SUT列表、固定fixture、有序輸入／seed/counter、預先oracle、實際命令／環境、first divergence及PASS/FAIL/NOT_RUN/HELD。先固定oracle，不把同一SUT輸出當expected。模組缺失記NOT_READY並列精確缺口，不以全stub補綠。

A0不等待24gear/12card/18enemy／三事件、99級lab六build、全UI或保存；S0不等待完整經濟／A0。C0才負責完整內容、原F1極值與長期體驗。使用者這次修訂確認的是優先順序與分開出口，不是批准所有候選係數、D01–D06、對外模型、實驗實作或Git交付。所有11個早期計畫仍NOT_RUN，不與原84列重疊計畫相加當功能完成數。
