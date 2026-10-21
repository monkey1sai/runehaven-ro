# v0.3驗收與追溯

新整合稿未獨審；本輪只驗文件。原AT44與F1/FS/補充28案全部產品NOT_RUN。classic歷史作者預檢不填入本矩陣PASS。

## 1. 核心功能

| Test ID | 需求 | Given / When | Then／可否證結果 | 階段 |
|---|---|---|---|---|
| AT-01 | FR-PRD-001, FR-PRD-002, FR-PRD-003, FR-SRC-001, FR-SRC-002, FR-SRC-003 | 一項來源技能、原創係數及缺少的欄位；檢視claim與source lock | 各類證據與未知分開，任一來源欄位可定位；沒有artifact/runtime不能宣稱已逆向／實玩 | M0 |
| AT-02 | FR-PRD-004, FR-JOB-001 | Q1 quantity角色要求HoJ、RO劍士直接要求warrior來源資格；切profile | 前兩者拒絕，active不切profile；來源研究book不擴張 | M1 |
| AT-03 | FR-LOOP-001 | 新角色開始到存檔重載 | 六段完整流程能接續，點數、uid、獎勵、事件不丟失或重複 | M6 |
| AT-04 | FR-CTL-001 | 移動、改鍵、聊天、失焦、原lab的S技能 | 正式模式不衝突；聊天不放技能；失焦釋放移動；鍵鼠行為一致 | M3 |
| AT-05 | FR-SPC-001, FR-SPC-002, FR-DET-002 | 同一seed與有序移動／技能命令，30/60/144Hz及不同advance分割 | 位置、餘數、事件、HP、資源完全相同；yd轉換不是直接當m | M3 |
| AT-06 | FR-SPC-003, FR-SPC-004 | start合法，launch前跑出距離／繞柱；近身進入打斷距離 | 依技能契約拒絕或落空，無虛假impact；四個空間情境皆可重現 | M3 |
| AT-07 | FR-CBT-001, FR-CBT-002 | cast與aura expiry同ms、致死後緊接按鍵 | 來源profile維持原契約；F1採完整phase表及因果子效果序；終局無新傷害/CD；動畫不改結果 | M1/M3 |
| AT-08 | FR-CBT-003 | 同commandId同payload重送100次；異payload、舊session重送 | 只一次效果與成本；異payload拒絕、不advance；舊session不作用新場次 | M1 |
| AT-09 | FR-CBT-004 | cast開始、取消、被斷、無資源、categoryCD、launch失敗 | 每個profile的GCD/成本/CD時機逐欄符合；Q1既有與F1 retain policy不混用 | M1/M3 |
| AT-10 | FR-CBT-005 | mana容量增加、rage raw/display、regen開關與節流 | HoJ研究成本仍300；Pummel100raw顯示10；研究無regen；F1按表生成且不超cap | M1/M3 |
| AT-11 | FR-CBT-006 | HoJ同／跨rank與caster重疊，第4次命中；最後aura後15000/15001ms | 正確替換與refcount；immune保留live控制；15000不reset、15001才reset | M1 |
| AT-12 | FR-CBT-007, FR-CBT-008 | 真讀條／假唱／空斷、跨學派、root/stun解控 | 只有效讀條被斷／鎖；空斷成本CD正確；跨學派仍過GCD；解控不清school lock | M1/M3 |
| AT-13 | FR-CBT-009, FR-CBT-011 | 相同兩build及命令，回應t0/999/1000/1001/1999/2000/2001 | Q1無1000ms輸入gate；提前guard／打斷可改結果；impact後不追溯；受控不能回應另列 | M1 |
| AT-14 | FR-CBT-010, FR-DET-001 | damage／control／interrupt各effect，命中／crit seed固定；開關粒子 | 只有白名單roll；暴擊不繞guard；粒子不改RNG counter；golden vectors一致 | M3 |
| AT-15 | FR-GRW-001, FR-GRW-002 | all1+48，單點1/10/11/98/99，BaseLv4→5／9→10，跨多級XP | 帳本不負；99不能再加；使用floor(L/5)+3；重送升級不多發點；非法base100拒絕 | M2 |
| AT-16 | FR-GRW-003 | M/C同成本與AGI/DEX/LUK高投資合法模板，Q1與F1分別執行 | Q1deferred明示；F1六項各有有效差異；保持共同反制；不稱全職業平衡 | M2/M3 |
| AT-17 | FR-ITM-001, FR-ITM-002 | 4槽4卡／2槽4卡、雙手+盾、refine11、相同卡ID、duplicate uid、Knife+Baphomet | 合法通過，非法整份拒絕；signed HIT來源保留；正式目錄拒未啟用效果 | M2/M3 |
| AT-18 | FR-ITM-003 | 讀條中換裝／配點；戰外重算；對caller輸入陣列再修改 | active snapshot不變、無免費補血清CD；合法戰外原子rebind新profile，來源物件未變，不以重建core實作 | M2 |
| AT-19 | FR-ECO-001 | 同spawn死亡重送、升多級、max level、低等怪、研究profile；連續打兩場敵人 | XP與點數恰一次；max overflow不重複兌換；研究無獎勵；EncounterResolved不重建core／補滿HP／清CD，戰內成長待戰外套用 | M4 |
| AT-20 | FR-ECO-002, FR-ECO-003 | 各類獨立roll、seed與精確p；刻意長期不掉稀有 | 常規收益仍有進度；每類機率與幾何分位一致；不含暗保底／LUK加率 | M4 |
| AT-21 | FR-ECO-004 | 100000模擬玩家，45/90/180 kills/h與15/30/60/120分鐘 | 產P50/P90/P99、未取得比例、重複／淨收益與置信區間；記假設不冒稱實玩 | M4 |
| AT-22 | FR-PVE-001 | 四類敵人與兩首領，限資訊AI、可見cast | 適用反制可用，無perfect counter作弊；相同seed重播一致 | M3/M6 |
| AT-23 | FR-PVE-002 | 玩家死於已結算與未結算遭遇；復活 | 按選定無掉裝提案回城；不回滾已提交reward、不從訓練創造獎勵 | M4 |
| AT-24 | FR-AI-001, FR-AI-002 | 模型0/3/30秒、離線、玩家Hold/Focus/Retreat後收到舊建議 | 玩家輸入／模擬不中斷，玩家指令保留；過期／非法建議拒絕且BT可續玩 | M5 |
| AT-25 | FR-AI-003, FR-AI-004 | 對話prompt injection、摘要刪除、事件completed重送／重載 | 不可改規則或發獎；事實可重建；相同completionKey只一次有效獎勵 | M5 |
| AT-26 | FR-UX-001, FR-UX-002 | 選目標、CD／school lock、控制免疫／空斷、換裝、稀有／重複品 | 來源／mapped/deferred、失敗原因可辨；減少動態效果與無聲仍可玩；音效人耳另驗 | M3/M6 |
| AT-27 | FR-SAV-001, FR-SAV-003 | 合法新save、舊all9 save、未知schema、壞digest、遷移中斷 | 正確拒絕／明示遷移；不覆寫舊資料；ledger與uid讀回相符 | M4 |
| AT-28 | FR-SAV-002 | RewardTransaction每一步故障、重試、滿包、pending重複領取 | 全部提交或全部未提交；最多一次資產變動；稀有品不丟失 | M4 |
| AT-29 | FR-SAV-004 | 同save開兩分頁；鎖不可用；active遭遇reload／舊命令延遲到達；失焦暫停 | 第二writer只讀；最新progression與同revision carry恢復成本，舊checkpoint只供場景／位置；放棄未完成遭遇、舊命令無效；背景無CD快轉／離線收入 | M4 |
| AT-30 | FR-ARC-001, FR-ARC-002 | 新skill／item／zone pack、缺依賴、未知modifier、惡意script欄位 | 有界接口可擴充；缺依賴整包拒；沒有UI直改core或任意eval | M0/M6 |
| AT-31 | NFR-001, NFR-002 | 指定32actor/200投射物/1080p場景120秒；LLM延遲／離線 | 產FPS、p95 frame、1%low、simulation/input延遲；分開判各目標，不能只看平均FPS | M6 |
| AT-32 | NFR-003 | 固定同一產品manifest的test/build/sourcecheck/review/browser | 每類證據可定位；公式／儲存／ETL獨立review有效；舊head PASS不沿用 | 各階段 |
| AT-33 | NFR-004 | HTML文字、內容路徑、巨量payload、失焦／分頁節流／恢復 | 無XSS/任意執行；大小拒絕可解釋；時鐘和發獎不因節流跳過或重複 | M4/M6 |
| AT-34 | FR-GATE-001 | SPEC或係數修改後沿用舊核定 | digest／版本不符被識別；沒有以文件更新當新公式已核定或產品已完成 | 各階段 |
| AT-35 | FR-CBT-009, FR-CBT-011, FR-GRW-003, FR-SPC-004, FR-AI-002 | F1-01～06完整合法kit與六個等成本build，在獨立無獎勵對抗場執行 | 假唱空斷／換學派／控制爆發與解控防禦／LOS／夥伴解圍有明確事件、前綴傷害與有無回應對照；Q1與PvE不替代 | M3/M6 |
| AT-36 | FR-SAV-002, FR-SAV-003, FR-ECO-001 | checkpoint3704HP/17890mana/guard ready；殺A後revision8 carry3200/17190/CD28000，B仍活；reload兩次 | XP/items僅一次，HP3200/mana17190/CD28000不變；夥伴亦保留成本；缺／舊carry只讀拒絕；positive aura不重開、negative timers不縮短；dead不自動復活 | M4 |
| AT-37 | FR-SAV-002, FR-CBT-003 | revision7首次提交成功至8但回應遺失；原7同payload重試；再測不同owner／lease失效／異payload | 合法重試回原receipt、不重roll或更新carry；新reward舊revision拒絕；其他三者先拒絕，不能用去重越權 | M4 |
| AT-38 | FR-CBT-002, FR-CBT-005, FR-DET-002 | 同刻mana100＋tick100＋cost200；expiry、auto、delayed impact、respawn、AI/player命令；不同advance分割 | phase1 regen先於phase3 launch→成功且mana0；其他事件總序固定；新根事件回排已消費phase拒絕；因果效果／death按序 | M3 |
| AT-39 | FR-ECO-002, FR-ECO-003, FR-ECO-004 | 固定24/12/1等權池與1/50、1/500、1/5000類別率；0/10/40/100h未得，45/90/180殺每h | 指定卡1/6000，P50=4159/P90=13815/P99=27629；扣藥成本、死亡停機不雙扣；列常規可達裝備與升級及cap，超cap不假報戰力成長 | M4 |
| AT-40 | FR-DET-001 | xorshift非零域；n2/raw=[4294967295,1]，raw2，n1/nR／越界n／零raw | 前者拒絕一次後回0(counter+2)，raw2回1；使用R=4294967295與raw-1，邊界合法，非法拒絕；不宣稱加密或完全獨立 | M3 |
| AT-41 | FR-SAV-002, FR-PVE-002 | carry8 HP3200後無新收益／消耗而遭致死；分別在death提交前、失敗、成功後關頁 | 致死強制durable mutation；成功為revision9/HP0/dead，才發布權威Death；reload9仍dead；失敗不發布、暫停可重試；提交前關頁只保證先前carry，不假稱未提交死亡已保存 | M4 |
| AT-42 | FR-ITM-003, FR-CBT-001 | F1世界session active、inCombat=false且無cast/pending effect或durable batch；對照戰內／pending／source study active | F1安全戰外可原子rebind、HP/resource/CD/DR不重置；其餘PROFILE_LOCKED，不靠重建core開洞 | M2/M3 |
| AT-43 | FR-PRD-004, FR-SAV-002 | 同RH-F1-candidate，凍結training與pve mode；相同合法hostile死亡，UI嘗試改mode | training拒絕全部持久獎勵；pve通過其他eligibility後僅一次；不能修改場次凍結mode，不整個profile禁獎 | M3/M4 |
| AT-44 | FR-CBT-006, FR-CBT-008 | F1原創stun首次3000ms；18000/18001/45000重套、跨caster重套、解縛與最後live aura、boss def | 玩家/普通怪使用各自policy ID；剛好15000不reset，15001才reset；immune不移除live控制；最後live移除才計時；boss免stun仍可打斷 | M3 |

## 2. 數值與邊界附加測例

- Q1上界：H=10000000、SP/P/M=1000000→3999／19999／299；下一個越界拒絕。
- `299×1.5×0.5`只末端round=224，不能先round爆發449再得到225。
- DEX143/144/149/150/151、AGI1/99/200/1000、total99/100；可構造合法profile與純函式數學域分開。
- F1角色buff／裝備不能改來源DR／school lock／GCD；DEX不造成既有<=60ms立即施放分支滲入正式模式。
- F1 BigInt有理乘區與Number安全上限測試；signed deferred不是負傷害；不接受任意卡片modifier注入。
- 多個同桶burst／guard、跨角色私有skillId、同時aura到期／impact、死亡後輸入、reset舊command均測。
- 創角、學技、配裝、拆解、發獎等錯誤整份拒絕；不得只比最終HP而漏看RNG／events／ledger。



## 3. 補充與融合

[機器追溯](traceability.json)保留56需求、44AT、F1六案、FS六案及SRC6/SAV10/AI8/X4共28計畫。84列是重疊層級的計畫列，不是獨立完成數。補充細節見[AI-SAVE](AI-SAVE.md)、[融合情境](FUSION.md)。來源資格、保存領域、IndexedDB平台、AI邏輯、整合世界分開取證。

## 4. v0.3新增候選資料驗收

- 六build：同點數1059、budget1292、餘233及同比較價值2200；所有uid／targetSlot／job合法。文件檢查只證候選輸入閉合，仍需真RO derivation＋真F1核心＋攻防對照。
- 24gear／12card／18enemy／3event及地圖lookup閉合；內容enabled=false，不得直接載產品。
- 保存：未知結果、舊receipt對較新revision、同context一次發布、跨session不回裝、death/revive、混root批次。
- AI：接收149／到期150／採用200拒絕，持續指令、三種reply shape、bounded queue／target generation與非阻塞fallback。
- 不變量：writer／source身份、固定phase、真上游輸出接真下游；不能用另寫規則的runner當SUT。

## 5. 分開的早期出口

[早期驗證規格](EARLY-VALIDATION.md)另列A0五案與S0六案，資料見[early-validation.json](early-validation.json)。它們是對原FR/AT的早期局部驗證，不取代原44AT／補充28／F1六／FS六；不把所有列相加當獨立功能完成數。

- A0必須同組真RO derivation／mapper／core／geometry／clock／BT跑通，30/60/144Hz和分段advance有同權威結果。只需一張圖、兩role與一個夥伴指令／模型失效；不等全部敵裝卡或保存。
- S0-D驗真正保存領域模組的一次kill／消耗／故障重送／recover與death分支；S0-P另驗真IndexedDB／兩context互斥。memory PASS不升格平台，平台未跑時S0總出口PARTIAL。
- C0才承擔§5完整內容、全F1／高養成／卡片、長期經濟與完整體驗。A0過後再做內容驗收，不降低正式保存或內容門檻。

全部11個早期計畫NOT_RUN，本次文件檢查PASS不能填進上述出口。

## 6. 作者文件驗證

執行 `node --test docs/qa/spec-unification-20261021/verify-checks.mjs` 與 `node docs/qa/spec-unification-20261021/verify.mjs`。它們只查版本、來源／輸入hash、連結、追溯與候選資料域；結果不代表以上產品案例已跑。保存平台、FPS、人耳、官方原作runtime及新整合稿獨審仍NOT_RUN。
