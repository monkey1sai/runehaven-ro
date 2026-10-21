# 保存與AI：統一接口及首片候選參數

隸屬 `RH-FOUNDATION-SPEC/0.3.1-draft`。下列P-*為已審原稿語義的整合候選，新整合稿與新增schema／限額未獨審、未核定／未實作。原文SHA及舊審查見[差異](CHANGELOG.md)。新增具體行為／參數在[AI與保存資料域](DATA-SCHEMAS.md)，數字是作者提案不是來源值。

## 3. 共同Interface規約與術語

Interface不只型別：以下每個入口都包含排序、錯誤、狀態所有權及可觀察結果。所有方法名均為**候選操作名稱，不是現有export**。

- 繼承CONTRACTS的ID、digest、timeMs、安全整數、currency decimal string與文字域；JSON／TS型別不代替runtime驗證。
- `durableRevision`：正式保存／成長資料與同revision carry；`perceptionRevision`：感知快照；`playerOrderRevision`：有效玩家持續命令的版本，每次接受、解除或由規則判定失效都遞增，改回相同文字也不回退。三者不互相當作同一時鐘或權威。
- `sessionId/actorId`是當次執行身份；`saveId/characterId/companionId`是持久身份。重載後不能把舊actor引用直接套新actor。
- 所有權由runtime可查核的本機角色／保存context提供，不採信UI／模型自填owner字串；不宣稱防惡意本機save編輯或等同伺服器認證。
- UI／AI可送意圖，不能直寫actor、ledger、inventory、facts或receipt。私有core與來源lookup不暴露可變引用。
- 每個模擬案例固定code/config/source/pack身份、初始狀態、有序輸入、時鐘與故障排程；expected事前固定，不能用同一實作輸出生成自己的oracle。

## 4. P-SRC：來源資格與每基底測試環境

### 4.1 小而明確的來源查核操作

候選`qualify(request, frozenSourceSet)`是以已備齊metadata做純驗證／查詢；不負責下載、執行來源程式或取得授權。沿用既有source-lock／generated manifest／catalog讀取器，不再造平行來源資料庫。

| request／結果 | 必要內容與限制 |
|---|---|
| request | profile/policy身份、欲使用的RuleReference IDs／capabilities、欲提出的claim種類、必需的來源／配置／lookup digest |
| frozenSourceSet | 遊戲／版本／地區（適用時）、完整commit或artifact SHA、DB/config摘要、固定取得方式／授權文字索引、rule/evidence索引、已啟用及disabled能力、限制 |
| result | 每個rule的匹配／不匹配與理由；bytes身份、規則支持、artifact觀察、runtime case、rights記錄**各自分欄**；回固定manifest digest及適用範圍，不回可變來源物件 |
| 不負責 | runtime spellbook／當下資源驗證仍由原研究adapter／未來Gateway負責；來源資格通過不授予技能、來源下載、商用或發布權 |

**不可做單一sourceVerified=true。** 例如source-code blob可MATCH，而official-artifact evidence仍NOT_RUN，rights仍UNASSESSED；合法且已授權的emulator研究可在明示範圍進行，但不能因此宣稱官方原作已復刻。反過來，缺官方artifact只阻止該claim，不一律禁止原創模擬。

沿用FR-SRC-001四欄：`sourceObservation / artifactEvidence / originalMapping / runtimeAcceptance`。來源身份不符→既有`VERSION_MISMATCH`；未知／未支持能力維持disabled，不用0、空effect或猜值讓它通過。權利狀態是「記錄已提供／待判定／受限制」，不是程式自動法律認證。

### 4.2 每個基底都要有環境描述，不要求完整遊戲

**P-SRC-ENV候選必要欄位**：environmentId/version、來源與config digests、SUT module set、工具／依賴lock、入口命令、profile／場景限制、fixture及oracle出處、case IDs、輸出/receipt/hash、原始環境與融合環境的對照。絕對路徑只作本機出處，不進可攜身份或CI依賴。

| 基底環境 | 可沿用部分 | 未齊部分／不得宣稱 |
|---|---|---|
| RO adapter環境 | 已匯入Pre-RE資料、roFormula純計算與Vitest、固定rAthena e985006… | 不是完整官方RO伺服器；item/card prototype與後置效果需保留限制 |
| AC研究環境 | 1b4717c…來源、catalog／SourceDuel／PvpCombat／PvpFrameClock、固定資格tests | 只有指定executable子集／固定條件；不是完整WoW職業／空間／官方client |
| 天堂來源環境 | 已指定monkey1sai/classic；已定位103e6f6…候選commit與2009 US目標README | 尚待固定／查核同commit的DB、server config、規則覆蓋與可重現場景；不是缺repo。未追溯實際掉率／死亡邏輯前不填原作值，原創收益表仍另標original-design |
| 融合環境 | profile/映射ID與已核定差異、相同原始基底回歸 | 不能修改source GCD／資格讓新profile過，也不把三個獨立PASS合成共享狀態PASS |

### 4.3 來源驗收計畫

| ID | Given / When | 預期／不變量 | 追溯 |
|---|---|---|---|
| SRC-01 | 固定manifest，改1byte／config digest／版本 | VERSION_MISMATCH或明確無支持；不建立可用profile、不改來源物件 | AT-01/30/34 |
| SRC-02 | 請求未支持effect／disabled Poly或unknown rule | 保持disabled，無fallback effect；不得因原始SQL有row就執行 | AT-01/02/30 |
| SRC-03 | source-reading MATCH但無artifact/runtime／rights未定 | 四欄分開，不提升claim；權利待定不得冒稱發布核可 | AT-01/34 |
| SRC-04 | 同時載入source/Q1/F1、切換研究／訓練／PvE | profile policy／來源book／儲存mode不串用；原source回歸不變 | AT-02/09/42/43 |
| SRC-05 | RO job、量值角色或caller要求source技能資格 | 不因名稱或HP提升授予技能；沿用真資格adapter／Gateway | AT-02 |
| SRC-06 | 依環境描述在新目的地重建指定基底 | 三fork已指定；code/data/config及適用case結果可定位，缺資料明示HELD；不把repo存在當三套完整可執行環境均已驗 | AT-01/30/32 |

以上新計畫全部NOT_RUN；不是新REA執行紀錄。

## 5. P-SAV：保存Interface與交易交接

### 5.1 保留一個SaveRepository，不把交易步驟丟給各caller

候選三個外部操作；schema/migration檢查、receipt索引及原子寫入藏在同一Module，不另造一堆pass-through wrapper。

| 操作 | 輸入 | 結果／原則 |
|---|---|---|
| readLatest | save/character身份、runtime ownership context、所需schema／digests | 已驗SaveEnvelope／版本化拒絕；未知舊save為IMPORT_REQUIRES_REVIEW，原資料不覆寫 |
| commitDurableBatch | 可信規則根事件產生的immutable batch、expectedRevision、現writer lease、模式與身份context | Promise候選結果見下節；UI／模型不能組批次／決定獎勵或post-state |
| recover | 已驗最新保存身份、相容policy/lookup、讀取權限context | WorldRestorePlan：最新progression＋同revision carry＋較舊checkpoint場景位置、新session/generation；不是完整active snapshot |

**P-SAV-BATCH候選補充**：批次需固定mutationId、根事件身份／邏輯時刻、穩定有序的mutations與reward引用、來源／ruleset／content身份、預定resultingRevision及所有owned actors的同時刻post-state carry。序列來自規則因果順序，不按傳輸抵達順序重排。RewardPlan依舊由規則驗eligibility後產生，保存層不自行擲loot或猜HP。

批次狀態由世界協調者私有持有：prepared → pending → committed / retryable-or-unknown / rejected。這不是改寫既有session或event狀態enum；對外權威變更只在提交成功後發布。recover可供只讀檢視恢復計畫，但不因此授予寫入權；建立可寫世界或提交後續持久變更仍須真writer lease，第二個context不得藉recover成為另一writer。

### 5.2 非同步結果不可把未知當回滾

| 候選CommitResult | 意義／caller可做什麼 |
|---|---|
| committed | 有持久receipt、durableRevision及carryRevision；協調者對同mutationId只發布一次active post-state／事件 |
| replayed | 回原receipt／原resultingRevision；不得再次扣物、回血、擲RNG、重mint或把舊carry重新安裝至新session |
| rejected | 已確定未提交或契約不符，附穩定code/field；無部分寫入；保存故障仍依基線保持待提交batch／暫停或只讀退出 |
| outcome-unknown | 可能已commit但回應遺失；**不代表未提交**。保持原immutable batch、mutation/reward身份與暫停狀態，查回／重送同一操作；不另建rewardId或繼續結算 |

時間由原F1 policy主導：真durable batch pending時不advance權威世界、不可趁等待套成長／重綁；玩家輸入可收集但不結算。AI模型回覆不是解除保存等待的條件。重新取得已commit結果後，不用主機wall時間補跑CD或收益。

**P-SAV-PUBLISH候選補充**：協調者按runtime context＋mutationId保留一次性發布狀態。第一次回應遺失但同一世界仍等待該batch時，replayed可確認提交；若該context仍有效、目前durable revision相符且尚未發布，安裝已提交的immutable post-state一次，**不重新執行效果或加一次回復**。已發布者略過，不能每次收到replayed就再次套狀態。

成功回覆還要比對目前runtime session／actor generation與最新durable revision；若屬舊實例或目前進度已更高，只確認receipt，不把舊post-state改進新actor。新世界用recover讀最新資料，不能因舊callback再滿血或回舊revision。

### 5.3 去重／批次補充不能破壞既有合法reward重試

繼承順序：schema/digests＋owner＋現lease → 既有reward receipt → 首次發獎revision檢查。合法revision7提交至8、回應丟失、原7重試必須回原receipt，不能先用revision拒絕。若其他合法操作已把store推到9，再回原8receipt也不能回退當前revision／carry。

**P-SAV-RETRY候選補充**：mutationId及root-batch關聯是新增交接資料，不改掉既有reward語義。合法reward重試先查回原保存的RewardPlan／receipt與其root關聯，不因新transport requestId或重載後actorId而重新mint、roll或更新carry。單reward的回覆只確認該receipt，不表示重做整個舊root的active效果。既有receipt的digest與資格綁原持久plan；不能要求舊session仍active、舊spawn仍存在或當前已成長的profile仍等於當時profile才承認合法重試。這不略過目前owner／lease或payload衝突檢查；新reward仍須完整新資格／revision驗證。此處是保存交付重試／查receipt，不是允許舊session戰鬥命令繞過Gateway。

一般非reward mutation也需同交易receipt，以`(saveId,characterId,mutationId)`去重。候選payload指紋固定kind、root身份、原有序mutations與當時post-state carry等語意資料，排除expectedRevision／transport時間／requestId；重試沿用原immutable payload，不用當前世界重新計算。相同key同payload回原result，異payload為候選`MUTATION_CONFLICT`且無寫入；replayed result的舊revision只作該次結果，不覆寫最新store。該新增code與批次關聯仍待審，不宣稱現有API已提供。

同root多死亡須先組完整有序batch，XP/物品/receipts/tombstones/carry全在一次transaction。若新的root混入舊reward與新變更，不能「跳過舊項、提交新項」形成半批次。候選`BATCH_CONFLICT`拒絕並保留原資料／待查root，要求上游查原批次；這是新增待審錯誤，不宣稱現有API已有。真正合法獨立新root不應復用舊rewardId，應由規則身份契約產生其自己的ID。

### 5.4 canonical資料與可信context

沿用canonicalRewardPayloadDigest的欄位：save/character/reward、固定plan、spawn generation、來源／ruleset／loot版本；排除expectedRevision、transport requestId及重試時間。item uid仍由rewardId＋itemOrdinal決定。

**P-CANON候選補充**：序列化policy需版本化；objects的key用固定code-unit次序，不用localeCompare；arrays保留已定因果順序，不全域排序events或mutations。數字先驗合法safe integer／domain，拒NaN/Infinity；-0正規成0，currency保持canonical decimal string並驗既有BigInt上限，不能先轉Number。文字使用一致JSON escaping／UTF-8，拒非法surrogate；不暗中Unicode正規化改ID。digest是內容身份，不是防作弊簽章。

writer lease由實際互斥機制／runtime context提供，非caller任填的JSON布林。memory adapter可驗lease失效流程，但不能證明Web Locks／IndexedDB實際互斥。未知／失效lease進只讀；不把BroadcastChannel當強鎖。

### 5.5 Recovery與migration重用原規則

- durable/progressionRevision＝carryRevision，checkpointRevision可較舊；缺carry不可回舊HP/mana/ready CD。
- 所有owned actors按持久character/companion身份映至新actor；current只cap到新上限，不因上限增加補差額。
- 未完成遭遇／pending效果放棄，正面aura丟棄但不退成本；負面timers／DR／locks按carry剩餘值。death commit後仍dead；revive另transaction。
- 初始revision0、checkpoint、reward、event、purchase、salvage、consumable、death、revive皆須按基線更新同revision carry。純敘事cache不推進這一對revision。
- migration內部先保留原save、純轉換到新物件、驗ledger／uid／source，再原子發布與讀回。舊all9資料不默認套all1規則；未知schema／身份只讀保留。
- D06未核定；本補充只是描述若採該候選時的Interface，不把carry稱完整續戰snapshot。

### 5.6 保存驗收計畫

| ID | Given / When | 預期／不變量 | 追溯 |
|---|---|---|---|
| SAV-01 | 在批次各寫入點注入abort／容量失敗 | 讀回全舊或全新，沒有receipt先有／資產先有的半狀態，carry同revision | AT-28 |
| SAV-02 | revision7首次至8後回應失聯，原7同plan重試；另先有其他合法操作至9再重試 | 回原8receipt，資產一次；當前store/carry維持最新8或9、RNG不變，不把舊result當恢復快照 | AT-37 |
| SAV-03 | 既有receipt但異owner、失效lease或異payload | 安全檢查仍先於receipt利益；拒絕且無狀態改變 | AT-37 |
| SAV-04 | checkpoint3704/17890/CD0，carry8為3200/17190/CD28000；多次recover | 維持carry8；缺／低revision carry拒絕，不用舊checkpoint成本 | AT-36 |
| SAV-05 | 無新獎勵致死，commit前／失敗／成功後重建 | 成功death9才權威發布；recover9保持HP0/dead，commit前僅保證先前carry | AT-41 |
| SAV-06 | 消耗品post-state提交成功但回覆失聯；同context仍pending第一次replayed、再次回覆及舊session callback | 一次扣物／回復／CD；原context首次只安裝已提交post-state，不重算效果；其後不重套，新context只recover最新資料 | AT-28/36 |
| SAV-07 | 同根多死亡；整批失敗／重試；另新root夾舊reward | 全批一次carry，原批次可重送；混批不得部分apply，BATCH_CONFLICT為候選 | AT-28/36/38 |
| SAV-08 | 兩writer爭同save、lease失效或無強鎖能力 | 一個合法writer；其餘只讀，不以fake flag證平台互斥 | AT-29 |
| SAV-09 | 舊save／未知schema／壞digest／migration中斷 | 舊bytes不覆寫；明示IMPORT_REQUIRES_REVIEW／對應版本錯誤 | AT-27 |
| SAV-10 | 同F1 ruleset但training／pve或研究namespace；UI企圖改mode | training不觸及正式經濟／receipt／carry；pve須過其餘資格；mode凍結 | AT-43 |

## 6. P-AI：感知、建議、玩家仲裁與事件保存

### 6.1 信任分層與最小Interface

沿用PerceivedWorld、TacticProposal與CommandGateway，不引進「模型直接execute」捷徑。

| Module／候選操作 | 可知／可輸出 | 禁止及所有權 |
|---|---|---|
| Perception projector | 按observer／knowledge policy產只讀PerceivedWorld：已見actor/cast/position、友方公開狀態、已接受玩家指令及該observer可知facts | 不給hidden CD、輸入buffer、loot seed、全Core、完整save或未知敵方意圖 |
| Advice adapter.request | 非阻塞送限定感知／允許intent；Promise回**unknown**待驗JSON | 不是型別斷言即可信；不帶憑證入前端／save，不直寫規則，不要求真外部服務才能驗流程 |
| 本機仲裁／BT.step | 讀目前感知、已接受持續指令、已驗建議inbox，產當下合法邏輯Command | 走同Gateway；不直扣HP／發獎／教技能，不借用私有skillId |
| 規則event controller | template白名單／條件／objective判定，產既有RewardPlan與durable batch | LLM只能建議template＋合法參數，不能宣告completed或直接觸發發獎 |

投影、仲裁與BT必須是實際被測Module；只能將外部建議回覆用本地delay/fault adapter替代，不能把所有Module都stub後稱AI整合通過。現場沒有Gateway／BT等實作，仍是缺口。

### 6.2 請求與回覆關聯（P-AI-CONTEXT候選補充）

本機私有RequestContext固定：requestId、session/world epoch、actor generation、profile/ruleset/content身份、issued perceptionRevision、playerOrderRevision、issuedAtMs／expiresAt，以及准許intent/target範圍。外部輸出只用必要的opaque request關聯，不默認送save/character個資或全context。context由runtime持有，不能靠模型回覆自行宣告。

TacticProposal保留基線欄位requestId/snapshotRevision/actorId/intent/known target/expiry/reason；回覆必須關聯在途request且echo身份匹配已發出的context。`snapshotRevision`綁**發出時的感知**，不能由模型冒稱更新版本，也不等於durableRevision。

**P-AI-SHAPE候選補充**：每個request先固定唯一`responseKind`，回覆只能符合該封閉schema，不能從敘事／事件通道偷切成戰鬥命令：

| responseKind | 允許的payload | 接收後唯一去向 |
|---|---|---|
| tactic | 既有TacticProposal欄位，intent僅由request允許清單取，target須為可知ID | 已驗tactic inbox→仲裁／BT→Gateway |
| event-suggestion | requestId/snapshotRevision、白名單templateId及該template允許的params；worldEpoch/instance/completion身份由規則產生，不由模型指定 | 規則event controller查資格與objective；建議本身不完成事件 |
| narrative | requestId/snapshotRevision、purpose=dialogue或summary、限定text；speaker/subject由request context決定 | 純顯示或非權威摘要cache，不到Gateway或RewardPlan |

接收先驗大小／shape／未知欄位、context關聯、session/generation、profile/digests、expiry、玩家命令版本與已知目標；禁止damage／drop／points／物品實例／script／completed等權威欄位。沿用ID160、顯示文字既有上限；array／queue／payload大小須有versioned finite limit，案例可用小型fixture上限，不把fixture數字當產品設定。

**P-AI-USE採用前重驗（spec-01定點修正）**：接收檢查通過只准進inbox，不保證下一個BT step仍有效。仲裁／BT每次採用entry、或繼續使用由該proposal快取的高層goal以構造／提交Command前，都須以當前模擬nowMs重驗expiry及私有context：request仍可用、session/world epoch與actor generation、profile/ruleset/content身份、playerOrderRevision及當前可知target。P-AI候選明定有效窗口為nowMs < expiresAt，等於截止即過期；不新增產品TTL數值或改來源CD邊界。失效就丟棄該建議／goal、回合法本機策略，不能重標request/snapshot或清玩家命令。通過後仍依當前感知重規畫並走Gateway驗Command；這不取代Command合法度檢查。建議到期本身不追溯回滾已合法接受的Command或已launch／已結算效果；合法讀條仍依原規則可取消、被打斷或因死亡終止。模型TTL不套到玩家持續指令。

**P-AI-STALE候選語義**：回覆若已換session、actor重生、profile/policy不符、玩家命令版本已變或目標generation失效，整份拒絕。只有HP/位置等瞬時狀態改變時，高層intent不能直接執行舊技能／舊座標；在下一個BT step以**當前**可見資訊與合法度重新規畫，產新Command再驗。若目前不再可見／不可作用則拒絕。這個區分避免把任何tick都當全失效，也避免把過時指令當現在有效；屬待審補充，不宣稱原API已提供。

過時回覆可記非權威診斷，但不能重標成新request／新snapshot、清掉玩家命令或產生新獎勵。舊模型請求取消只表示本地不採用結果，不保證外部供應商停止運算／計費；本輪沒有外部呼叫或費用授權。

### 6.3 非阻塞／fallback／時序

- 輸入、模擬與BT不能await模型；adapter回覆進inbox，在原排程點取用。依既有SPEC，BT100ms／F1 AI命令phase5，玩家命令phase6，不另造scheduler。BT規畫頻率不等於所有actor的反應延遲；既有F1敵人250..650ms候選反應仍由seed／可見事件與actor policy決定，模型0秒回覆不能跳過它，也不把敵人限制硬套成玩家輸入gate。
- 模擬timeMs管理規則expiry；transport deadline可用獨立可控host時計，但不能灌入CD、regen、掉落或保存revision。暫停／保存barrier不推進權威世界；回覆仍要過context檢查。
- 已接受且有效的玩家Follow/Hold/Focus/Protect/Retreat/InterruptPriority持續到解除或目標失效；模型掉線／timeout不得清除。失效由規則回報，不由模型瞎猜解除。
- 沒模型時用真本機BT／模板續玩；不能以永遠noop的stub取得「夥伴功能完整」PASS。fallback行動來自合法的BT/pack設定，不在此新增技能或數值。
- 玩家優先是當下已接受持續命令的仲裁，不是時間回滾。t4999已有Hold應阻t5000 AI；t5000 phase5已launch後，phase6新Hold只影響後續規畫／合法取消，不回溯傷害。若產品要同ms輸入永遠先行，須另改phase版本核定，不能暗中重排。

### 6.4 NPC記憶與世界事件

規則facts由已提交事件帳本投影，記source event／knowledge policy與可知對象；不能因保存在同save就讓所有NPC知道全部事。模型敘事摘要是非權威cache，可重建／刪除；不作完成條件、資格或獎勵權威，不推進durable/carry pair。注入文字只作文字，沒有工具／規則執行能力。

**P-AI-MEMORY候選操作**：`readKnowledge(observerContext)`回經過可知資訊投影的facts與可選summary；`putNarrativeCache(requestContext, text)`只接已驗narrative回覆，標依據事件／非權威版本；`clearNarrativeMemory(subjectScope)`只刪授權範圍內非必要對話／摘要，不刪rules ledger、receipt或藉此重開發獎資格。facts不提供給模型可呼叫的write/delete入口；真正facts變更只由規則事件透過SaveRepository原子發布。

沿用eventTemplateId＋worldEpoch＋instanceId與既有completionKey。event實例凍結template/content版本，reload重用已保存身份，不以新session／新actor另建completionKey。模型陌生template或要求completed／reward直接拒絕；只有規則objective可判定達成。

完成事件的durable batch必須同交易寫event狀態、必要facts／ledger、RewardPlan／receipt／items及同revision carry。內部pending提交不新增對外權威event狀態enum；提交未知時先保持上一個已提交狀態並暫停，查回receipt後才發布完成。重複completionKey只回原結果，不重新發獎或重新mint；failed/expired等持久變更也依同carry契約處理。

### 6.5 候選拒絕代碼

P-AI新增穩定分類：`AI_PAYLOAD_INVALID`（shape/未知欄位/大小）、`AI_CONTEXT_MISMATCH`（不符發出context）、`AI_CONTEXT_STALE`（舊session/generation/profile/order）、`AI_PROPOSAL_EXPIRED`、`AI_TARGET_UNKNOWN`、`AI_TEMPLATE_UNKNOWN`。這些是本補充提案，不改原core的lowercase reason；通過之後真正Command若失敗，保留既有Gateway domain code與cause，不繞過RESOURCE／CONTROLLED等限制。reason只供顯示，不能作規則判斷。

### 6.6 AI驗收計畫

| ID | Given / When | 預期／不變量 | 追溯 |
|---|---|---|---|
| AI-01 | 真仲裁/BT配本地建議adapter，0/3/30秒、離線／限流；分別控制transport與模擬時間 | 輸入／規則不中斷、不快轉資源；不用sleep30秒才算驗真邏輯 | AT-24 |
| AI-02 | 玩家Hold/Focus/Retreat已接受後舊建議抵達，或命令改了又改回相同文字 | playerOrderRevision不同仍拒舊；持續指令不被timeout或回覆清掉 | AT-24 |
| AI-03 | 同request的新HP/位置與舊session／已死actor／新generation；另BT100/200ms，expiresAt150的建議149ms入隊、150或200ms才採用；入隊後玩家改令／換session，及高層goal快取重用 | 依P-AI-USE在每次採用前重驗：150/200ms拒過期，改令／新session拒舊context，不產Command／成本或清玩家指令；仍有效的瞬時狀態改變須重規畫，已合法接受的Command／launch不因模型TTL追溯回滾，合法取消／打斷仍依原規則；NOT_RUN | AT-24/29 |
| AI-04 | 投影輸入含完整Core／hidden CD／loot seed／他人秘密fact | 實際輸出只含observer可知資訊，模型不能靠metadata取得隱藏資料 | AT-22/24/25 |
| AI-05 | 無效JSON／超界／陌生intent/target/template／damage或script欄位／偽造revision | 分類拒絕、actor/ledger/RNG/玩家指令不變，仍可本機續玩 | AT-24/25/33 |
| AI-06 | 摘要刪除／prompt injection說已完成或可發獎 | facts／receipt／資格不變；摘要可刪但不能刪規則帳本當未領 | AT-25 |
| AI-07 | 同event completion重送／reload，合法與非法template兩組 | 真objective才完成、一次持久變更，unknown不進發獎路徑 | AT-25/28 |
| AI-08 | 模型完全停用、實際BT處理護衛／撤退／打斷等合法場景 | 主要功能可續行、玩家命令保留；不能用只回noop或直接假改state過關 | AT-24 |

## 7. 跨模組共同運作情境

這些是未來實際Module組合測試，不是四份不相通的demo；缺任何必要被測Module就BLOCKED，不能以runner代做結算或假保存補成PASS。

| ID | 共同情境 | 可否證預期 | 追溯 |
|---|---|---|---|
| X-01 | 已接受玩家Hold→敵死/同根多reward→批次commit但回應丟失→舊模型Focus→同ID重送 | 一次收益／carry；舊Focus拒絕、不改Hold；新revision後不重套舊active state | AT-24/28/36/37/38 |
| X-02 | 舊actor有在途建議與command，死亡／recover新session及generation後到達 | 保存的dead／成本保持，舊輸入不作用新actor，沒有藉新actor滿血或重發事件獎勵 | AT-08/25/29/41 |
| X-03 | RO/AC研究、Q1與F1 training/pve各有自己的profile／source／mode | cancel/rebind/來源資格各依policy，training不碰正式保存；不為融合修改原來源金標 | AT-02/09/18/42/43 |
| X-04 | 固定同seed/draws、actor順序／命令先後與保存故障排程，單次／分段advance；AI與玩家同ms | 依原phase與因果鏈一致；不把不同合法事件順序當同輸入，也不因wall時間／模型延遲改規則 | AT-05/07/24/38 |

## 8. 各基底自己的模擬驗收環境

| 環境 | 真正被測Module | 可替代的外部條件 | 不得擴大的證據 |
|---|---|---|---|
| Source資格環境 | 實際qualifier＋不可變來源manifest/parser | 缺檔／壞digest／claim request fixtures | metadata模擬不等於來源原作runtime |
| 保存領域環境 | 真SaveRepository協調／receipt／recover／migration | 可控atomic memory-store、lease/fault adapter | 這能真正驗領域流程；不證特定IndexedDB原子性／關頁耐久 |
| 保存平台adapter環境 | 真IndexedDB／實際互斥adapter | 中斷、abort、兩context／重開等條件 | 平台未驗另列NOT_RUN，不因此否定已完成領域模擬 |
| AI邏輯環境 | 真投影／仲裁／BT／Gateway、facts/event controller | 本地延遲或惡意建議adapter；時間、對手與已知world fixtures | 不宣稱真模型品質／外部隱私／費用或人類感受已驗 |
| 融合環境 | 具備後的成長／戰鬥／收益／保存／AI共用world狀態 | 事件排程、RNG draws、故障與玩家腳本 | 不是另寫一套模擬規則取代SUT；缺Module不算PASS |

重用現有Node22／Vitest與固定lock。現在不安裝fake-indexeddb、property-test或LLM套件、不選供應商；真正需要平台庫時另按需求查官方／維護方案。新情境全NOT_RUN；本輪只查文件追溯、資料結構與原bytes保持。



## 9. v0.3資料域與具體行為

本節交由[DATA-SCHEMAS](DATA-SCHEMAS.md)與[CONTENT](CONTENT.md)的三事件、六指令共同定義。接受補充的靜態審查不表示這些新內容也已審。
