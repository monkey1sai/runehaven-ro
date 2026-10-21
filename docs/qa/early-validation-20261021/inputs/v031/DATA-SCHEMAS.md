# 首片資料域、AI限額與行為候選

隸屬RH-FOUNDATION-SPEC/0.3.1-draft。沿用CONTRACTS與AI-SAVE已明定的權威／順序，只補首片對外資料形狀及有限參數。**新增值是original-design提案、未核定／獨審／實作，不是現有runtime schema**；不要求先指定DB內部類別或建通用事件平台。

## 1. 版本與共同拒絕

候選schema IDs：rh:save-envelope-candidate/1、rh:durable-batch-candidate/1、rh:restore-plan-candidate/1、rh:advice-tactic-candidate/1、rh:advice-event-candidate/1、rh:advice-narrative-candidate/1。SPEC版本只綁manifest，不把所有schema改同號；相同schemaId不得換語義。未知版本／欄位整份拒絕，不自動把舊all9保存套成all1。

ID1..160字元；digest64小寫hex；timeMs/revision/序號0..MAX_SAFE_INTEGER；位置絕對值≤1e9mm；currency canonical decimal string0..9223372036854775807，不經Number。非法surrogate拒絕、-0正規0；object key code-unit排序，array因果序保持，canonical policy帶版本。輸入拒絕不改actor／store／RNG／指令。

## 2. 保存對外形狀

以下正式契約先以[S0極小保存實驗](EARLY-VALIDATION.md)驗可實作性，不必等待完整內容／經濟。memory-fault領域結果不取代IndexedDB與跨分頁平台結果；原子性／carry／death／lease門檻不降低。


| 物件 | 必需欄位／型別 | 不變量／所有權 |
|---|---|---|
| SaveEnvelope | schemaId,saveId,characterId,revision,carryRevision,rulesetDigest,profileDigest,contentDigest,sourceDigests[],character,inventory,equipment,pendingChest,checkpoint,carry,receipts[],tombstones[],facts[],events[] | revision=carryRevision=carry.durableRevision；checkpoint.revision可較舊，不得未來；character/uid/ledger全驗後原子發布 |
| character | characterId,jobId,baseLevel,jobLevel,baseStats,statLedger,skillLedgers[],xp,currency,pendingGrowthCursor | ledger包含policy/eventIds/granted/spent/unspent；技能免費與付費分列；job/level/refine/catalog按固定lookup驗，不信總數或UI字串 |
| inventory/pending item | uid,itemId,ownerCharacterId,quantity,refine,upgraded,cardInstances[] | uid在全部位置唯一；card實例uid/cardId唯一所有權，卡ID可重複；nonstack quantity=1，stack域依ItemDef；移動位置不重新mint |
| equipment | position,itemUid | 六位置引用同owned實例；雙手+盾拒絕、targetSlot/job檢查；pendingChest未裝備 |
| checkpoint | id,revision,zoneId,positionMm,logicalTimeMs,worldEpoch,spawnGenerationCursor | 只有戰外無pending建立；restore只取安全場景／位置，不取舊HP/CD；未知zone拒絕 |
| carry | durableRevision,capturedAtMs,checkpointId,ownedActors[],pendingGrowthCursor | 每root全部效果後同時捕捉；最多player＋一owned companion；各actor以持久id重綁新runtime id |
| carry actor | persistentActorId,kind,alive,hp,resourceType,resourceRaw,gcdRemainingMs,cooldowns[],schoolLocks[],negativeAuras[],drStates[],periodicCursors[] | hp0必dead；resource與profile匹配；各timer非負剩餘，DR refcount與live aura相符；不得把此物件當完整active snapshot |
| timer/aura/DR | cooldown kind與key/remainingMs；auraId/ruleRef/remainingMs；category/level/refcount/resetRemainingMs；periodic kind/nextTickRemainingMs | 白名單kind與固定rule lookup；未知effect不執行；beneficial aura不恢復，負面與成本不因wall時間縮短 |
| receipt | saveId,characterId,mutationId,rootEventId,payloadDigest,resultingRevision,rewardIds[] | immutable；與assets/carry/tombstones同交易；舊result不覆寫新revision |
| fact/event | stableId/sourceEventId/observerPolicyId/value；templateId/contentDigest/worldEpoch/instanceId/state/completionKey | facts只由已提交規則事件寫；event state封閉，模型不能給completed；summary另存非權威cache |

首次保存revision0也有carry。SaveEnvelope不是可由模型呼叫的write入口；owner/lease是runtime capability context，不是JSON的true。內部store/index選型留給builder，不以一份SQL表冒稱Web Locks／IndexedDB已驗。

## 3. DurableBatch與Recover

commitDurableBatch只收規則協調者產生的immutable：schemaId、mutationId、rootEventId、logicalTimeMs、saveId/characterId、ruleset/content/source身份、orderedMutations[]、resultingRevision及全owned actors post-state carry。expectedRevision、writer lease及runtime session/generation在私有context傳遞，不進canonical payload identity。支援的mutation kind僅creation/checkpoint/reward/event/purchase/salvage/consumable/death/revive；各kind的domain plan必須符合其已定義規則與catalog，未知／未實作kind拒絕，不接任意script/Record當通用執行器。

順序：schema/digest/owner/lease→原receipt→只有首次commit驗expectedRevision；同root有序mutation全部一次，不跳過舊項形成半批。返回committed/replayed/rejected/outcome-unknown與原receipt/resultingRevision；結果未知仍保存原batch與暫停，不新造ID。有效原context首次replayed只能安裝已提交post-state一次，不再計算回復；舊context不套新actor，revision9不退8。

recover輸入已驗身份／policy，輸出RestorePlan含latestRevision/latestProgression/sameRevisionCarry、安全checkpoint位置、新session及單調generation映射、discardedUnfinishedEncounterIds；不恢復舊pending effect、正面aura或敵方殘血。沒有同revision carry或版本不符只讀拒絕，不fallback舊成本。恢復dead不自動revive。讀取plan不授writer權。

作者候選限制：單一匯入SaveEnvelope UTF-8上限8MiB，超限IMPORT_TOO_LARGE且原bytes不覆寫；寫入超配額依原保存barrier，不能刪receipt／已提交物品以湊大小。這不是永不達容量的長期承諾；需另版分頁／有證據的壓縮策略才可擴大，不先造通用框架。沒有承諾關頁前未commit的死亡或收益必保存。

## 4. AI三種reply與限額

每request固定responseKind，不允許跨通道。所有reply視unknown，先驗UTF-8大小與closed shape；unknown field拒絕，不只靠TS assertion。

| kind | 必需欄位 | 只可流向 |
|---|---|---|
| tactic | requestId,snapshotRevision,actorId,intent,expiresAt,reason；targetActorId只在intent要求時 | 已驗inbox→當前仲裁／BT→Gateway |
| event-suggestion | requestId,snapshotRevision,templateId,params | controller驗白名單參數／真objective，不接受模型completionKey／completed |
| narrative | requestId,snapshotRevision,purpose(dialogue/summary),text | 只顯示或非權威cache；speaker/subject由私有context決定 |

snapshotRevision只echo發出時perceptionRevision；expiresAt（整數模擬ms，保留原欄名）必等發出context，不許模型延長。intent白名單advance/focus/retreat/interrupt-priority，仍不能覆蓋玩家持續命令。event params僅template定義的zone/known target等欄位；本片三template的完成／獎勵不由params更改。damage/drop/points/items/script/completed等欄位一律拒絕。

作者候選限額：每actor一個in-flight request、inbox最多4項、每reply最多16384 UTF-8 bytes、每感知最多32個可見actor／64個可知fact、reason≤256字元、narrative≤4000字元、params≤16鍵。超量新request不排無限queue；保持原玩家命令與BT，回AI_BUSY。overflow inbox丟最舊未採用entry，不丟玩家命令或規則事件。可見對象取距離再actorOrdinal穩定排序，不把hidden metadata送入模型。

新增候選advice TTL=5000ms模擬時間；它不是先前spec-01修正所選的產品數值，該修正只定now<expiresAt。這裡另提出待核定的prototype參數，不倒灌舊profile。transport deadline亦候選5000ms host時計，timeout fallback；模擬暫停不進TTL，host timeout只取消採用、不快轉世界。30秒回覆仍能測context拒絕與離線續玩，不要求真sleep。

每次採用／cached goal重用前重驗expiry/private context/order revision/known target；HP位置變化只可用當下感知重規畫，換session/generation/policy/order則拒絕。TTL不追溯回滾已合法Command／launch，玩家命令沒有模型TTL。

## 5. 六種玩家指令的候選具體行為

每100ms BT規畫，行動照phase5與當下合法度；既有phase6同ms新玩家命令不倒退已launch。所有移動經同碰撞／Gateway，沒有私下改座標、加盾或教技能。

| 指令 | 候選行為與失效 |
|---|---|
| Follow(player) | 同zone可見player距離>3000mm沿合法路徑接近至2000mm；較近不抖動；不能到達回PATH_BLOCKED，保持指令不瞬移 |
| Hold | 停止自主接近／追擊與新敵對施法；已launch不回滾，未launch可取消依原GCD policy；可用已合法self防禦；直到解除 |
| Focus(target) | generation有效、可見hostile才接近合法range／LOS並用自己的book；失效發ORDER_TARGET_INVALID，回Follow，不自選新隱藏目標 |
| Protect(actor) | 跟隨該友方，優先打斷可見對其施放的威脅；無合法interrupt可攻擊可見威脅源／自身防禦；劍士self guard不能施予玩家，不能憑空heal/cleanse |
| Retreat(player) | 停自主敵對輸出，沿合法路徑回player附近2000mm；可self防禦，不能脫離控制或越牆；原命令直到解除，不因模型逾時清除 |
| InterruptPriority | 作持續策略：有可見interruptible敵cast、距離LOS與資源CD合法才interrupt；多目標按最早launch、距離、actorOrdinal；不足資源回報不空斷亂耗，無cast回Follow |

第一片僅一owned companion，使用CONTENT劍士／法師的合法已學book；創建／資源／裝備按相同profile驗，不能直接塞100戰意讓案例過。指令接受／解除／規則失效遞增playerOrderRevision，改回同字串也不回退。

## 6. 事件與故障驗收責任

CONTENT三事件是具體候選；facts有observer policy，NPC不讀同save全部秘密。summary cache可刪除但不刪ledger/receipt；事件完成／必要fact／資產／同revision carry同交易。事件已提交completionKey在reload沿用，未知提交先保持舊權威state並暫停。沒有expiry的template不默加真實時間deadline。

WP-SAVE實測全舊或全新、revision7→8回應失聯／store9、same-context一次發布、death commit／recover與雙writer；WP-AI用真BT／投影／Gateway配可控回覆驗0/3/30秒、5000邊界、改令／重生／hidden state／大小上限。這些全部NOT_RUN；文件schema與限額存在不證平台或AI行為通過。
