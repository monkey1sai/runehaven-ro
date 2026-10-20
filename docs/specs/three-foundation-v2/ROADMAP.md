# 工程路線、工作包與交付閘門

這是 RH-FOUNDATION-SPEC/0.2.2 的候選實作計畫，不是本輪已授權的產品工程或完成紀錄。新版先回應 [舊版 findings](../three-foundation-v1/reviews/2026-10-20-round-01/SUMMARY.md)，需獨立覆核與 owner 核定；現有 M0 證據見 [盤點](M0-INVENTORY.md)。以依賴與驗收排期，不先承諾日期、人力或「一次做完三款遊戲」。

## 1. 現況到目標的差距

| 層 | 已知狀態 | 不可略過的下一步 |
|---|---|---|
| main | 既有RO單機底座／校準與Git交付 | 仍不是三系整合產品；先保留回歸 |
| 獨立PvP候選 | P1a/P1b固定子集歷史測試／審查／有界實機報告；尚未合main | 在新工程開始前保全原dirty檔、確認hash，再依獨立交付授權整合 |
| Q1 | 正式GDD v1.1有歷史雙review、owner仍待核定 | 核定既有方案或替代方案；不是已接入成長 |
| 本SPEC F1 | 新的完整成長／內容／收益／AI／存檔設計提案 | 獨立數值與架構審查、核定配置，再分slice實作 |
| REA工具 | 6.4.0＋Ghidra12.1.4自製PE反編譯可用 | 原作產物與版本／SHA／行為研究另取證；不套工具測試作遊戲證據 |
| 天堂 | 核心定位已定，完整來源版本與產品收益未固定 | 確認研究版本；原創收益模擬可以獨立進行，不能宣稱原作掉率 |

## 2. Milestones與依賴

```text
M0 規格/來源/候選保全
 └─ M1 PvP核心與可重播接點
     └─ M2 Q1配點配裝研究 ──獨立核定F1── M3 六素質/空間/兩職業戰鬥
                                           ├─ M4 XP/掉落/原子存檔
                                           └─ M5 規則AI/夥伴/NPC與事件
                                                M4 + M5 -> M6 完整垂直切片/性能/交付
M6之後：正式PvP模式、其他四職業、進階元素/卡片、聯網另開spec
```

### M0 — SPEC核定、來源矩陣與保全

**輸入**：本SPEC、Q1原設計、main SHA、P1b manifest、使用者指定的來源研究範圍。

- [ ] 確認D01–D06，記錄接受的SPEC／config digest；D03明示有限常規戰力cap，D06明示保守重載取捨；只核定設計不自動賦予遠端操作權限。
- [ ] 數值、架構、儲存與來源資格由非builder的唯讀reviewer審查；本文件作者自檢不能代替。
- [ ] 分別固定WoW／RO／天堂研究版本與可合法分析的產物，列缺失／來源／REA／runtime覆蓋。
- [ ] P1b候選保全完整檔案／patch／manifest／可還原副本，核對未提交內容；不搬動原writer工作樹。
- [ ] 確認既有技能／ETL／profile API與可重用模組，只列必要擴充。

**完成證據**：選定版本、核定記錄、獨立finding ledger、實際restore hash；AT-01/02/30/34的適用部分。

**可平行**：game designer確認候選balance，narrative定原創世界，art做風格樣板；未核定不生成大批付費資產。

**停止條件**：來源缺失不阻止明標原創的greybox設計，但阻止對應的「原作已復刻」宣稱；來源下載／逆向仍受各次授權與工具限制。

### M1 — 確定性時序與Gateway

- [ ] 重跑適用的P1a/P1b tests與build，取得本次同head基線；不以歷史136tests當新PASS。
- [ ] Command identity／seq／digest／去重cache、actor私有skill registry與Event流。
- [ ] 施法、GCD、獨立CD、category、resource commit、cancel與school lock。
- [ ] DR overlap／immune／reset、終局攔截、explicit reset。
- [ ] source profile不變；新F1policy不變更既有lab數值與資格。

**驗收**：AT-02、07–14的來源／Q1適用部分；不同frame分割、同ms順序、重送、死後按鍵。核心單測與共用核心的validation UI各自取證。

**交付界線**：這仍是可驗證戰鬥基底，不宣稱正式PvP公平、多人同步、完整職業或手感完成。

### M2 — Q1角色輸入、量值與配點對照

- [ ] profile validator、點數ledger、裝備／卡片／signed domain分類。
- [ ] 只接受固定lookup與來源身份；完整source→mapped→deferred輸出。
- [ ] 整數安全量值mapping、每actor power、freeze生命週期。
- [ ] M/C研究配點相同成本；預覽、提交、非法拒絕及戰中鎖定UI。
- [ ] 保留Q1的AGI／命中／暴擊等deferred；不偷接成F1。

**驗收**：Q1 G01–G18原設計逐項追溯，對應AT-15–18、42與數值邊界；可見操作和Console。只有Q1通過不稱六素質完整。

**下一閘門**：F1候選係數、資源生成、hit／crit、cancel policy、速度與反制budget需獨立核定；本SPEC僅提出它們。

### M3 — F1可玩戰鬥與兩職業

- [ ] Seeded RNG streams與golden vectors、hit／crit白名單、BigInt終端damage。
- [ ] AGI普攻haste／FLEE、DEX有限cast／HIT、LUK有限crit、有界HP／mana／防禦。
- [ ] 20ms移動、碰撞、target與LOS、距離／launch條件、輸入失焦與重綁。
- [ ] 劍士與魔法師原創kit，分別完成resource／school／defense／interrupt條件。
- [ ] 近戰、遠程、施法、保護者四類敵人原型與有限感知；原創技能不冒用AC ID。
- [ ] HUD、SFX、控制／DR／拒絕原因；表現hit-stop不改權威。

**驗收**：AT-04–06、09/10/12–18、22/26、35、38、40、43、44適用部分；F1-01～06獨立無獎勵對抗完整kit，不由PvE代替。至少六個等成本合法build，其中每項素質有實際用途。每組高養成／卡片極端配置重算前綴傷害與合法反制；同刻phase及RNG拒絕路徑在runtime取證。

**交付界線**：沒有宣稱其他四職業已完成；超出白名單效果的卡片不進掉落／商店。

### M4 — 長期累積、掉落與可靠存檔

- [ ] XP／level／stat與skill ledger、grant唯一鍵。
- [ ] 常規貨幣／材料、商店／升級、重複品、稀有獨立roll、pending chest。
- [ ] 100000模擬玩家的多時長／多效率／尾部分布報告，逐seed驗證理論值。
- [ ] IndexedDB原子RewardTransaction：身份／lease→既有receipt→首次revision；所有持久收益／消耗同交易RecoveryCarry，缺carry fail closed；checkpoint、schema／migration。
- [ ] 所有故障點注入：交易前／中／提交後回應丟失、滿包、關頁、重送、第二分頁。

**驗收**：AT-19–21、23、27–29、33、36、37、39、41、43；指定物pool/權重及10/40/100h尾部、藥品與死亡淨成本、常規cap。含無稀有的實際15/30/60分鐘紀錄；加入多敵獎勵後重載／同revision carry／提交後失聯反例，不能只跑掉率或紙面模型就說存檔及長期體驗完成。

**交付界線**：沒有每日／保底／交易／死亡掉裝；未經另案設計不得增加。單機save可被使用者修改，不宣稱反作弊安全。

### M5 — AI夥伴、記憶與事件

- [ ] 同CommandGateway的BT與可重播感知。
- [ ] Follow/Hold/Focus/Protect/Retreat/InterruptPriority與玩家指令仲裁。
- [ ] 可信規則事實、非權威敘事摘要、隱私與清除流程。
- [ ] 無LLM模板可跑的3個世界事件，固定完成條件、eligibility與completionKey。
- [ ] 可停用的模型adapter；0/3/30秒、離線、無效／惡意輸出不阻塞玩法。

**驗收**：AT-24/25；玩家＋一名夥伴對抗兩敵人的focus／打斷／撤退情境；Protect只用夥伴已合法擁有的技能，不平白生成保護盾。

**交付界線**：沒有外部帳號／API key／生成費用時維持BT／模板；不把工具環境安裝當作遊戲內AI已上線。

### M6 — 完整垂直切片與交付

- [ ] 據點＋三戰鬥區、12普通／4精英／2首領、兩職業與配置承諾的內容pack。
- [ ] 角色建立至續玩完整story；來源／mapped／未知可追溯。
- [ ] 同版本CI、資料重現、必需獨立review、手動實玩、無Console error。
- [ ] 指定硬體120秒性能測試、降畫質與無音訊；人耳SFX／BGM另做。
- [ ] 原作素材權利／code與data license審查；保存內容／save／replay／資產可還原證據。
- [ ] 有效操作授權下才建立PR／合併／發布；此路線表本身沒有那些授權。

**完成判準**：ACCEPTANCE全部適用列有同版本結果；缺項明示，無未解阻斷問題。未做正式PvP／聯網的項目應標out-of-scope，而不是假PASS。

## 3. 後續內容包

- `M7-JOBS`：archer／thief／acolyte／merchant逐職業封閉kit與反制矩陣，不一次套所有來源技能。
- `M7-CARDS`：元素、種族、體型、perfect dodge、反射、免疫、proc逐類新增effect／budget／極端值驗收。
- `M7-PVP`：明定1v1／小隊／野外模式、組隊／裝備差距／匹配／獎勵；訓練fixture不預設選擇。
- `M7-NET`：server authority、ownership、隱藏資訊、斷線／重連、lag compensation與多人獎勵transaction。
- `M7-ECON`：交易、保底、死亡懲罰、攻城或每日任務各自有產品決策、經濟模擬與防濫用驗收。

## 4. 分工、檔案ownership與風險

| 職能 | 第一責任 | 不能取代 |
|---|---|---|
| Producer | 範圍、依賴、核定與資源排程 | owner操作授權 |
| Game designer | policy／技能／收益／流派候選、算例 | 實作後產品證據 |
| Lead programmer | 純核心／adapter／transactions | 自證獨立review |
| Narrative | 原創世界／對話／事件模板 | 讓模型自由發獎 |
| Art/animation | 原創資產、動作、語意清楚的telegraph | 來源研究或機制驗收 |
| UI/audio | 來源到生效值可讀性、輸入、SFX | 人耳／可及性實測 |
| QA | 確定性、故障注入、實玩與性能 | 用build代替體驗 |

這是未來職能分工，不聲稱本次已啟動七個subagent。無原生派工工具時由單writer順序執行，有效獨立review另安排，不偽造。

每工作包獨立worktree／branch；同檔只有一writer。來源／公式／存檔接口交接要有固定head或檔案hash、paths、契約、測例與明確接手確認。可見瀏覽器／Vite依既有協調lease，不因換port就忽略共用資源。

## 5. 主要風險與處理

| 風險 | 早期訊號 | 迴避／恢復 |
|---|---|---|
| 研究被誤當已復刻 | 沒有artifact SHA/Evidence卻寫REA PASS | 來源矩陣分欄，限制claim而非偽造證據 |
| 成長吃掉反制 | DEX瞬發／AGI技能spam／卡片免控 | 每profile有界mapping與極端build prefix測試 |
| 前期Q1被當最終六素質 | AGI無效卻宣稱全流派 | UIdeferred，F1另里程碑 |
| 稀有掉落掩蓋無聊常規 | 無稀有的玩家沒有目標 | 常規進度、重複品、尾部分布與長期未獲得實玩 |
| 反覆讀取刷獎／丟寶 | reward與資產分開寫 | 單交易、persistent receipt、pending chest與故障注入 |
| AI延遲／幻覺 | UI等待或NPC憑文字發物 | BT／模板fallback，typed proposals，規則結算 |
| 全量重寫失控 | 引擎、ECS、職業、網路同時改 | 先adapter與垂直切片，逐階保留回歸 |
| 來源與素材授權 | 拷貝客戶端／商標／GPL片段未記 | 權利盤點與發行前review；不自動公開／發布 |

## 6. 本輪交付的精確範圍

v0.2.1 舊輪曾做 SPEC 修訂、M0 來源／接口盤點與隔離還原副本 baseline；相關報告只屬歷史。v0.2.2 本輪只修 GD-T1 文件算例、候選身份與作者文件驗證，未重跑產品 baseline；詳見 [P2-FIX.md](P2-FIX.md)。沒有修改產品程式、既有package/lock、其他writer或主checkout dirty；沒有commit、push、PR、merge或deploy。新版finding只在有效獨立覆核後標相應結果，owner核定仍PENDING；不直接標可實作／可發布。
