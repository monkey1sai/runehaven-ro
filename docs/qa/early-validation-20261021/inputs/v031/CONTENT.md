# 後續完整切片C0原創內容候選

本章完整內容屬C0，不是A0第一輪的前置。[A0/S0](EARLY-VALIDATION.md)只取一張遮蔽測試圖／兩角色及極小保存資料，不必先製作本章全部定義。

**原創、未核定、enabled=false；不是可直接載入遊戲的pack。** [完整資料](slice-fixtures.json)提供24gear、12card、12普通／4精英／2boss、據點＋三戰鬥區、三事件及六lab輸入。候選數目／商店300／一次40材料升級沿用原SPEC；新增具體內容與比較價值未獨審，不宣稱平衡或素材已製作。

## 1. 物品與經濟

- rh:gear/01..04為武器；05..08護甲；09..12盾；13..16頭飾；17..24飾品，六裝備位置含兩飾品。01為劍士單手劍、02為法師單手杖；04雙手武器與盾互斥。武器4槽，其餘1槽，refine0..10。
- JSON逐筆給名稱、job、武器ATK/MATK／防禦與statBonus。它們是F1原創ItemDef候選，不是RO同名原物；source adapter只能按支持欄位作研究輸入，不自動授予來源資格。
- card01..06是武器STR/AGI/VIT/INT/DEX/LUK各+2；07護甲HP+100；08頭飾SP+25；09武器ATK+5；10武器MATK+5百分點；11飾品HIT+5；12盾FLEE+5。未知效果拒絕。比較值100只供lab，不是卡片售價／稀有公平證明。
- rh:material/ore為普通材料，堆999；HP/mana藥沿原配置各10貨幣，共享30秒CD與stack20，未launch不扣；rh:rare/01是純收藏、無戰鬥修正，不偷越過有限cap。
- 普通loot固定6..10貨幣、1材料及原三類獨立roll；equipment/card/namedRare仍24/12/1等權池。精英／boss本候選沿同loot表，不暗加稀有倍率，只採原XP factor3/10。這可能有每小時效益差異，需模擬／實玩，不能稱已平衡。
- 每件常規gear只能一次40材料升級；新增具體升級效果候選為該件基礎ATK或DEF（非卡槽／stat）+1，武器選ATK、其餘選DEF，實例記upgraded=true不可重做；不是refine或無限成長。這是新原創候選，D03未核定，不倒灌原配置係數。
- 重複裝備拆1材料，卡片10收藏碎片；碎片只兌換無combatModifiers的收藏，不兌同稀有。滿包進persistent pending chest，不二次mint。達容量失敗按保存barrier保留未提交batch，不能刪已提交稀有物。

## 2. 地圖、spawn與碰撞

單位整數mm；據點40000×30000，三戰區各80000×60000；入口5000,5000。每戰區兩個封閉矩形柱：25000,15000至29000,23000；45000,33000至49000,41000，阻移動及LOS。角色半徑350mm，swept collision／20ms步進及餘數沿SPEC；LOS用線段與閉矩形相交，擦邊算被阻，移動判定使用半徑膨脹矩形。不能用render像素或動畫當權威。

zone graph與bounds在JSON；一般轉區服務位於76000,5000的半徑1000mm入口，僅戰外且無cast/effect/durable batch可提交；到目的地entry，持久mutation＋同revision carry，不能藉轉區補滿。haven不可受傷／無敵人掉落，safe不自動清CD。

三區普通enemy尾碼各01..04、05..08、09..12，依melee/caster/ranged/protector順序固定spawn於15000,12000／36000,12000／15000,42000／60000,42000。每定義一次active spawn；新generation才respawn，30秒從該spawn死亡提交完成後的邏輯時鐘起算。elite01/02在quarry、03/04在sanctum，位置38000,48000及65000,18000；boss01/02各在quarry/sanctum的66000,50000。不按玩家裝備動態縮放。

敵人aggro候選12000mm、leash30000mm、visible range30000mm；失去已知目標後回spawn，僅依EnemyDef脫戰規則：離戰5秒才每秒回maxHP2%，不是瞬間補滿；玩家轉區後未完成遭遇不發獎，敵方不得帶傷復用舊generation。這些是原創候選參數，非來源值。

## 3. 敵人技能與行為

JSON逐筆固定level/HP/power/移速／book與loot，level1..20；等級不再暗乘HP。敵人基礎physicalUnit/magicalUnit200是原創固定樣板，不是RO玩家推導。

| enemy技能 | cast／GCD／CD | 效果／條件 |
|---|---|---|
| rh:enemy-skill/strike | 0／0／2000ms | 物理unit×0.30，3m、LOS；不用玩家普攻0.5倍率 |
| rh:enemy-skill/shot | 0／0／2500ms | 物理unit×0.25，18m、LOS，保持8m，移動碰撞照世界規則 |
| rh:enemy-skill/frost | 2500／1500／4000ms | 魔法unit×0.45，20m、LOS，可打斷frost讀條，移動取消 |
| rh:enemy-skill/protect | 0／0／12000ms | 10m內可見友方、HP比最低且低於80%，同分actorOrdinal小者；guard×0.5持續3000ms，不是免疫 |

敵人本候選上述技能rawCost0，並非source mana資格豁免；仍驗alive/control/CD/range/LOS／感知，無目標時不消耗。protect不能在casting／硬控中使用；其餘依技能。普通怪各一種book；elite有frost＋protect兩可見機制。boss免stun不免打斷，80%及40%HP首次向下跨越各排一波JSON所列兩normal敵，閾值去重屬根事件狀態；同根致死不新spawn，不能回排已消費phase，非致死波次最早下一ms phase4。死後無新攻擊／wave；全部spawn generation與ordinal固定。

敵人僅感知可見事件，反應延遲沿既有250..650ms seed policy；沒有讀玩家未公開CD或完美預知取消。這些配置仍需F1反制／用時驗證，表格不代表機制好玩。

## 4. 四個據點服務與八短對話

NPC服務候選：rh:npc/guide教學／導航；trainer戰外配點學技；quartermaster買賣拆解；archivist讀檔／pending chest。ownership、lease、原子ledger與carry不能由UI繞過。購買300裝備／10藥、拆解與升級全部走持久batch。不能因安全區把失敗交易當已成功。

八條純文字模板：guide「先看清威脅，再選擇出手。」；guide「繞到石柱後，試著中斷視線。」；trainer「你的選擇會改變能力，不會替你填滿生命。」；quartermaster「常規收穫也能換成裝備。」；archivist「未領取的物品會保留在寶箱。」；rh:npc/wounded「帶三份礦材來修補支架。」；rh:npc/evacuee「護送我回到入口。」；guide「稀有並非每次探索都會出現。」。它們不是模型指令／完成條件。

## 5. 三個事件的確定規則

JSON指定trigger/objective/reward/失敗；本候選每template每持久worldEpoch只有instanceId=first，reload沿用原身份，不以新session重開，無每日重置。worldEpoch不是每次登入自增。事件獎勵20/30/40貨幣是新增未核定原創設計，不冒稱原有經濟已平衡。

- evacuation：quarryThreat由該zone三個不同合法hostile spawn死亡累計，上限3；建立evacuee於38000,48000，HP1200、可被hostile攻擊，速度3000mm/s依固定可達waypoints 18000,48000→18000,5000→5000,5000護送。玩家距離≤10000mm才前進，不瞬移穿牆；到入口半徑1000且活著完成。NPC死為failed，無獎；重載放棄未完成遭遇，事件依已提交事實保留且不偷完成。
- aid：玩家在greenreach的18000,10000看到wounded、距離≤4000mm時由規則記woundedDiscovered。交付三份owned ore和完成狀態／20貨幣／fact／receipt／carry同交易，缺料不扣；明確放棄為failed。對話說「已交」不生效。
- ward：三個fragment發現點為15000,12000／36000,12000／60000,42000，各首次在4000mm內可見互動記一個unique fact，合計3觸發。對同三位置的ward-a/b/c分別在4000mm內合法互動，全三後完成；提交前玩家死亡則failed。完成加40貨幣／2材料，同交易保存。沒有模型決定完成，也沒有額外戰鬥增益。

active／completed／failed／expired依既有event契約；此候選沒有自動expiry，不憑wall時間重試。pending commit不是新權威event狀態。所有觸發fact、event變更與cost/reward都經同revision carry／receipt，completionKey持久且至多一次。NPC只知道其knowledge policy可見facts，摘要刪除不重開資格。

## 6. 剩餘驗收

資料閉合／文檔合法不代表實玩。首片仍需20級養成／取得用時、地圖可達性、swept/LOS邊界、不同frame分割、boss與高養成prefix、事件故障與無模型夥伴實測。未完成素材、音訊、平衡、權利／性能驗收；不先做完整畫面也能開始真模組模擬。
