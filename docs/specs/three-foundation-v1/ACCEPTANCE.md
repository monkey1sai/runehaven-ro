# 驗收與需求追溯矩陣

全部是**核定後要執行的產品測試**。本輪只交付設計與文件／算例自檢；下表狀態一律`NOT_RUN`，不能套用其他worktree的歷史PASS。

每份測試證據需有：requirement IDs、profile、SPEC／來源／content／產品完整SHA或manifest、環境／硬體、操作或命令、expected／actual、PASS/FAIL/NOT_RUN/HELD、限制。影片／截圖不能代替狀態與交易檢查，單測不能代替實玩。

## 1. 核心功能

| Test ID | 需求 | Given / When | Then／可否證結果 | 階段 |
|---|---|---|---|---|
| AT-01 | FR-PRD-001, FR-PRD-002, FR-PRD-003, FR-SRC-001, FR-SRC-002, FR-SRC-003 | 一項來源技能、原創係數及缺少的欄位；檢視claim與source lock | 各類證據與未知分開，任一來源欄位可定位；沒有artifact/runtime不能宣稱已逆向／實玩 | M0 |
| AT-02 | FR-PRD-004, FR-JOB-001 | Q1 quantity角色要求HoJ、RO劍士直接要求warrior來源資格；切profile | 前兩者拒絕，active不切profile；來源研究book不擴張 | M1 |
| AT-03 | FR-LOOP-001 | 新角色開始到存檔重載 | 六段完整流程能接續，點數、uid、獎勵、事件不丟失或重複 | M6 |
| AT-04 | FR-CTL-001 | 移動、改鍵、聊天、失焦、原lab的S技能 | 正式模式不衝突；聊天不放技能；失焦釋放移動；鍵鼠行為一致 | M3 |
| AT-05 | FR-SPC-001, FR-SPC-002, FR-DET-002 | 同一seed與有序移動／技能命令，30/60/144Hz及不同advance分割 | 位置、餘數、事件、HP、資源完全相同；yd轉換不是直接當m | M3 |
| AT-06 | FR-SPC-003, FR-SPC-004 | start合法，launch前跑出距離／繞柱；近身進入打斷距離 | 依技能契約拒絕或落空，無虛假impact；四個空間情境皆可重現 | M3 |
| AT-07 | FR-CBT-001, FR-CBT-002 | cast與aura expiry同ms、致死後緊接按鍵 | 嚴格固定phase/actor/effect順序；終局無新傷害/CD；動畫不改結果 | M1 |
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
| AT-18 | FR-ITM-003 | 讀條中換裝／配點；戰外重算；對caller輸入陣列再修改 | active snapshot不變、無免費補血清CD；新場次才freeze新profile，來源物件未變 | M2 |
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
| AT-29 | FR-SAV-004 | 同save開兩分頁；鎖不可用；active遭遇reload／舊命令延遲到達；失焦暫停 | 第二writer只讀；恢復最近戰外狀態並合併最新已提交progression／tombstones，不重複獎勵；舊命令無效；背景無CD快轉／離線收入 | M4 |
| AT-30 | FR-ARC-001, FR-ARC-002 | 新skill／item／zone pack、缺依賴、未知modifier、惡意script欄位 | 有界接口可擴充；缺依賴整包拒；沒有UI直改core或任意eval | M0/M6 |
| AT-31 | NFR-001, NFR-002 | 指定32actor/200投射物/1080p場景120秒；LLM延遲／離線 | 產FPS、p95 frame、1%low、simulation/input延遲；分開判各目標，不能只看平均FPS | M6 |
| AT-32 | NFR-003 | 固定同一產品manifest的test/build/sourcecheck/review/browser | 每類證據可定位；公式／儲存／ETL獨立review有效；舊head PASS不沿用 | 各階段 |
| AT-33 | NFR-004 | HTML文字、內容路徑、巨量payload、失焦／分頁節流／恢復 | 無XSS/任意執行；大小拒絕可解釋；時鐘和發獎不因節流跳過或重複 | M4/M6 |
| AT-34 | FR-GATE-001 | SPEC或係數修改後沿用舊核定 | digest／版本不符被識別；沒有以文件更新當新公式已核定或產品已完成 | 各階段 |

## 2. 數值與邊界附加測例

- Q1上界：H=10000000、SP/P/M=1000000→3999／19999／299；下一個越界拒絕。
- `299×1.5×0.5`只末端round=224，不能先round爆發449再得到225。
- DEX143/144/149/150/151、AGI1/99/200/1000、total99/100；可構造合法profile與純函式數學域分開。
- F1角色buff／裝備不能改來源DR／school lock／GCD；DEX不造成既有<=60ms立即施放分支滲入正式模式。
- F1 BigInt有理乘區與Number安全上限測試；signed deferred不是負傷害；不接受任意卡片modifier注入。
- 多個同桶burst／guard、跨角色私有skillId、同時aura到期／impact、死亡後輸入、reset舊command均測。
- 創角、學技、配裝、拆解、發獎等錯誤整份拒絕；不得只比最終HP而漏看RNG／events／ledger。

## 3. 本次文件交付實際驗證

本輪可執行且應附證據：

1. candidate-config可解析，version一致，releaseEnabled=false。
2. 需求ID唯一，全部連到AT矩陣；相對Markdown連結存在。
3. Q1兩build點數、budget、量值、一次取整上界、drop分位與PRNG golden vectors重算。
4. 候選來源manifest hash與引用核對；不冒稱重新執行歷史產品tests或原作runtime。
5. `git diff --check`及原main dirty不被修改。

上述由本次作者執行的文件檢查不是獨立review。獨立數值／架構／存檔review、產品Vitest/build、瀏覽器實玩／FPS／人耳、原作artifact REA與聯網一律保留`NOT_RUN`，直到相應階段實際取證。
