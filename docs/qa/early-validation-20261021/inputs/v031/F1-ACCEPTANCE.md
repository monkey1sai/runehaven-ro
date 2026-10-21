# F1 獨立攻防驗收（v0.3整合草稿 候選）

本文件補 GD-01。所有產品案例目前 **NOT_RUN**；不把 Q1 probe、PvE 殺怪或作者算例當作 F1 實玩。模式是本機可重播、無持久獎勵的對抗 fixture，不預先選定正式 PvP 人數、匹配或正規化。

## 共用封套與可否證規則

- 固定 SPEC/config/content/產品 digest、seed streams、actor 順序及合法 FrozenProfile。測試角色須有可核對的創角／升級／技能／配裝 ledger；不得向 SourceDuel 的研究 spellbook 偷塞 F1 技能。
- 雙方均用本作完整劍士／魔法師 kit；滿足 range／LOS／hostile／活著、GCD、resource、CD、school、control 等前置。劍士初始戰意仍0；需要預存戰意的案例，必須先由合法普攻／受擊事件累積並記錄，不直接把戰意當作全角色生成預設。
- 每個 case 至少記：可見威脅時間、最早合法回應時間、實際回應時間、回應前綴傷害、後綴傷害／控制／資源／CD，以及同 seed 的無回應對照。不可反應的瞬發／硬控段明列，不宣稱每招皆可按鍵躲掉。
- 30/60/144Hz 與直接 advance／分段 advance 應有同一事件與 snapshot；邊界回應在 impact 前1ms、同ms、後1ms分開驗，已結算不回溯。AI只在感知後以250..650ms反應，不因玩家未公開意圖完美斷招。
- 由規則權威在場次建立時凍結 `sessionModeId=rh:mode/f1-training/v1`，獎勵服務拒絕此mode／encounter eligibility，XP、貨幣、物品、事件完成鍵與持久經濟都不變。不能拒絕整個RH-F1-candidate ruleset：同profile、mode=rh:mode/f1-pve/v1的合法hostile spawn死亡可依原子契約發獎。UI／重送命令不能切換凍結mode；AT-43檢查這個正反對照。

## F1-01：合法假唱與空斷

**Given**：魔法師霜矢可用、mana足夠；敵方劍士在3m內、已合法取得至少100戰意、截流 ready；無自動普攻干擾。魔法師於t0起讀條，GCD到1500；其 F1 DEX縮短後讀條仍大於501ms。

**When**：魔法師500ms取消，劍士501ms截流。**Then**：魔法師保留已啟動GCD、不付尚未launch的霜矢mana；劍士扣100戰意，截流CD至10501；回報空斷，不創造school lock。魔法師1499ms火花被GCD拒絕，1500ms可起讀條。

**對照**：不取消時501ms截流應打斷霜矢並鎖frost至4501。若空斷不扣成本／CD、取消退F1 GCD或空斷也鎖學派，此案FAIL。故事假唱必須走魔法師，不新增劍士讀條。

## F1-02：打斷、保留GCD與跨學派

**Given**：同上，真霜矢於500ms被截流；frost鎖至4500，已啟動GCD仍到1500，fire未鎖。

**When / Then**：1499ms火花→GCD拒絕；1500ms火花→可施法並按DEX候選算其完成時點；另獨立分支在1500ms只試霜矢→SCHOOL_LOCK（不先啟動火花，避免混入casting拒絕原因）。4499ms霜矢仍拒絕；4500ms只有在其他資格（特別是後續GCD）也就緒才接受。換學派不是跳過資源、GCD或控制的後門。

**失敗條件**：被斷清整個所有學派、另一學派無視GCD，或把source/Q1的取消policy混入F1。

## F1-03：控制→爆發→解控／防禦交換

**Given**：劍士由合法預熱累積足夠戰意；震懾、蓄勢、破勢 ready；魔法師至少600mana、解縛／結界ready、arcane未鎖。震懾為本作stun3000ms，第一次DR；霜／火學派鎖若存在，不由解縛清除。

**When**：t0震懾＋蓄勢（合法off-GCD）；魔法師比較三分支：A不回應；B受控中只按結界；C100ms解縛後101ms結界。劍士在其GCD結束後1500ms用破勢。

**Then**：B必須CONTROLLED、不扣結界mana；C先扣300解縛、再扣300結界，控制移除、DR狀態保留，原school lock不清；C結界在1500ms impact仍有效，A/B沒有。以physicalUnit244且本案mitigation=0的**算術子fixture**，爆發damage=round(244×1.5)=366，結界後=183；其他合法build從其真實衍生值重算，不冒稱此子fixture是已完整驗證的裝備build。普攻關閉以固定此單擊對照。

**失敗條件**：防禦受控中可用、免費解控、guard在impact未取樣、先取整造成數值偏差、或把可解控分支說成A永遠也能反應。

## F1-04：距離與LOS

**Given**：合法魔法師於30m內可見敵方開始霜矢。**When**：完成前目標繞柱／跑出射程。**Then**：launch重驗失敗，無damage、不扣mana／不開spellCD，已啟動GCD不退；無繞柱對照正常launch並impact。已launch投射物另依其impactPolicy，不拿此案宣稱所有投射物都會追蹤或牆後消失。

**失敗條件**：動畫顯示擋住但core仍命中、把yd直接當m，或30/60/144Hz的位置餘數使結果不同。

## F1-05：夥伴創造解圍窗口

**Given**：玩家魔法師被控且解縛CD中；敵方魔法師開始一個可見、interruptible霜矢，玩家單獨沒有合法按鍵解法。Owned劍士夥伴已有合法取得的100戰意、截流ready、在敵方3m及LOS內，玩家持續命令InterruptPriority有效。

**When**：夥伴在感知後500ms合法截流，與無夥伴／夥伴空斷或資源不足對照。**Then**：有效分支截斷敵方cast、阻止該damage；無效分支明示失敗，不平白加盾／治療／解控。劍士堅守是self技能，不能偽裝成可給玩家的護盾。模型離線與30秒延遲不改此BT行為，也不清玩家指令。

## F1-06：完整kit與高養成矩陣

至少六個同有效點數成本、同裝備價值的合法build：物理／耐久、魔法／DEX、高AGI、高LUK、通用、極端卡片疊加；每個build有逐筆ledger、可裝備白名單及derived明細，不以非法DEX或未實作卡片湊數。

覆蓋全部12技能：普攻、破勢、截流、堅守、蓄勢、震懾、霜矢、火花、結界、解縛、遏止、匯能。F1-01～05以角色可合法擁有的技能輪換攻守；魔法師遏止只鎖當前cast學派3000ms，瞬發劍士技能不可被假裝讀條打斷。guard／burst與施法並用按例外白名單，解縛不清school lock。

每組固定總時序，列出「最早合法回應／此前綴傷害／回應後結果」：有解法時合法回應須改變預期結果；無解法（CC、CD、資源不足）須列出前一個可做決策的窗口，而非篡改成永遠可按。對F1-03另補反應在guard到期前後及致死前後；只要有合法極端build把既定必須可解的窗口壓成必死，就FAIL、回設計調整，不能用其他build的平均TTK遮蓋。

## 交付門檻

AT-35涵蓋此六案；每案都需同版本自動事件／資源檢查與可見操作證據。完成文件與366/183紙面算例不等於F1完成。正式PvP、聯網、公平性、手感、FPS與人耳音訊保留各自驗收。


本版保留前版候選算例／驗收語義；具體資料見[內容](CONTENT.md)及[映射](MAPPING.md)，當下執行與核定見[狀態](STATUS.md)。所有產品結果仍NOT_RUN。
