# 資料、模組與交易契約

隸屬`RH-FOUNDATION-SPEC/0.3.1-draft`；均為待核定設計，不是目前程式已提供的API。新介面實作先驗證既有core能否組合，避免破壞既有RO／P1b資料。

統整狀態：新稿未獨審、未實作API。保存未知結果、同context一次發布、AI採用前重驗及三種revision的細節以 [AI-SAVE](AI-SAVE.md) 同版候選補充；非舊core已有export。

## 1. 單位、合法域與身份

| 欄位 | 序列化／範圍 | 規則 |
|---|---|---|
| ID | namespace字串，1..160字元 | 不作檔案路徑；user不得注入私有skillId |
| digest | 64個小寫hex | SHA256；只是內容身份，不保證來源授權或防作弊 |
| timeMs | JS safe integer，0..9007199254740991 | 單調模擬時間；不以Date.now作戰鬥權威 |
| positionMm | signed safe integer，絕對值≤1000000000 | 碰撞／距離權威；渲染px僅投影 |
| HP／damage／XP | 非負safe integer；上限由schema/table定義 | 不允許NaN、Infinity、小數或溢位後clamp |
| basisPoints | 整數，10000=100% | 不與0.2 ratio、20 percentage points混用 |
| currency | canonical decimal string，0..9223372036854775807 | JSON不放BigInt；計算／DB邊界用BigInt檢查 |
| base stat／total | 1..99／1..1000 | signed modifier與deferred HIT另域，不誤套非負限制 |
| text | 顯示名≤80、對話≤4000字元 | 純文字轉義；沒有script能力 |

角色、物品、spawn、session各有自己的ID。`actorId`不等於`characterId`；同角色新場次建立新actor。`spawnId=worldEpoch/zoneId/spawnSerial/generation`，死亡後不重用。資料定義ID不能直接充作物品實例uid。

## 2. 建議TypeScript邊界

以下是核心介面草圖；schema驗證、opaque type constructor與錯誤型別仍須實作，不以TS編譯當輸入驗證。

```typescript
type Id = string;
type Digest = string;
type StatKey = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';
type Profile = 'RO-LEGACY' | 'AC-P1B' | 'RO-PVP-Q1/v1' | 'RH-F1-candidate'
  | 'RH-ARCH-STUDY-candidate';
type Provenance = 'source-reading' | 'database-import' | 'artifact-static' |
  'runtime-observed' | 'original-design';

interface RuleReference {
  id: Id;
  provenance: Provenance;
  sourceLockDigest?: Digest;
  evidenceIds: Id[];
  mappingId?: Id;
  limitations: string[];
}
interface StatLedger {
  creationPolicyId: Id;
  creationBase: Record<StatKey, number>;
  granted: number;
  spent: number;
  unspent: number;
  // 必須保留逐筆受承認升級/花費事件，不能只信任四個總數。
  eventIds: Id[];
}
interface CharacterDraft {
  characterId: Id;
  revision: number;
  jobId: Id;
  baseLevel: number;
  jobLevel: number;
  baseStats: Record<StatKey, number>;
  statLedger: StatLedger;
  equipmentUids: Id[];
  learnedSkillIds: Id[];
}
interface FrozenProfile {
  profile: Profile;
  profileDigest: Digest;
  sourceDigests: Digest[];
  contentDigest: Digest;
  identityPolicyId: Id;
  characterRevision: number;
  sourceDerived: Readonly<Record<string, number | string>>;
  effective: Readonly<Record<string, number>>;
  deferred: ReadonlyArray<{key: string; sourceValue: number | string; reason: string}>;
}
interface Command {
  sessionId: Id;
  commandId: Id;
  sequence: number;
  atMs: number;
  actorId: Id;
  action: Id; // 邏輯action；不接受直接core私有skillId
  targetActorId?: Id;
  expectedRulesetDigest: Digest;
  expectedProfileDigest: Digest;
}
interface ActionResult {
  commandId: Id;
  accepted: boolean;
  reason?: string;
  eventIds: Id[];
  resultingRevision: number;
}
interface CombatEvent {
  id: Id;
  sessionId: Id;
  atMs: number;
  ordinal: number;
  kind: string;
  actorId?: Id;
  targetActorId?: Id;
  payload: Readonly<Record<string, unknown>>;
  ruleRefs: Id[];
}
interface CombatPort {
  execute(command: Command): ActionResult;
  advanceTo(atMs: number): void;
  snapshot(): Readonly<Record<string, unknown>>;
  eventsAfter(ordinal: number): ReadonlyArray<CombatEvent>;
}
```

FrozenProfile必須deep-copy／freeze有效輸入；caller後續改裝備陣列不得改掉正在戰鬥的profile。私有core及actor私有probe ID不回傳給UI或AI。`growth:<session>:<actor>:<logical-action>`可實現每actor量值，不允許另一actor借用高傷害ID。

## 3. 驗證順序與錯誤

建立profile的固定順序：

1. schema／policy／來源與lookup版本。
2. 型別／finite／safe integer／未知鍵。
3. job／level及角色身份／resource／skillbook。
4. 點數ledger、技能前置與點數。
5. item ownership／uid唯一／slot／雙手與盾／refine／cards。
6. 固定lookup及來源中間值／signed diagnostics。
7. effective量值與原創mapping合法域。
8. scenario白名單與freeze。

首次錯誤回穩定`code + fieldPath + expectedDomain`，不得返回部分可用profile或部分扣點。

| code | 觸發 | 必須不變的狀態 |
|---|---|---|
| VERSION_MISMATCH | source/policy/registry/profile digest不同 | actor、RNG、events、inventory |
| ROLE_QUALIFICATION_MISMATCH | job／research class／resource／技能資格錯配 | 不建立core、不放寬book |
| STAT_BUDGET | 點數不足或帳本不平 | 點數、素質、來源輸入 |
| LOADOUT_INVALID | 非法uid／槽／武器盾組合／卡片 | 背包與裝備原樣 |
| MODIFIER_UNCLASSIFIED | 新modifier無有效或deferred分類 | 不默認成0／中性值 |
| PROFILE_LOCKED | source/Q1研究session active；或F1 inCombat、casting、pending effect／durable batch時配點配裝／套成長 | HP、resource、CD、DR、lock、事件；F1世界session仍active但合法戰外可原子rebind |
| COMMAND_CONFLICT | 同命令ID異payload | 不advance、不再次execute |
| SESSION_FINISHED | 終局後傷害性輸入 | 終局snapshot與事件序列 |
| RESOURCE／COOLDOWN／CONTROLLED／SCHOOL_LOCK | 戰鬥資格不符 | 不扣新成本、不開新CD、不roll |
| OUT_OF_RANGE／NO_LINE_OF_SIGHT | 空間檢查不符 | 按start/launch policy；不偽造impact |
| IMPORT_REQUIRES_REVIEW | 舊save無可信版本／ledger | 舊資料不覆寫 |

## 4. 技能與effect資料

每筆SkillDef至少包含：

- `id/version/profile/jobOrClassQualification/ruleRefs/enabled/disabledReason`。
- `targetKind/rangeMm/requiresLOS/requiresFacing/allowedMovement`。
- `schoolMask/prevention/interruptible/usableWhileControlled/usableWhileCasting`。
- `castMs/channelTickSpec/gcdMs/spellCdMs/categoryId/categoryCdMs`。
- `resourceType/rawCost/costBase/costCommitAt/cancelGcdPolicy`。
- `snapshotPolicy/hitPolicy/critPolicy/effects[]`。
- `presentationId/telegraphMs/accessibilityLabel`。

Effect為封閉union：damage、heal、interrupt、control、cleanse、attackModifier、defenseModifier、resourceChange、movement。v1未驗的effect kind必須停用；不是允許任意`effects:any[]`。

- damage：powerKind、coefficientBp、school、maxTargets、canCrit、hitTableId、impactPolicy；沒有負damage。
- control：category/mechanic/duration/drPolicy/exclusiveRankGroup/breakConditions；未知破控規則disabled。
- interrupt：lockDuration/schoolMaskFromCurrentCast/emptyCastCostPolicy；空斷不創造school lock。
- modifier：stackingGroup、combineRule、duration、samplingAt；同組爆發／guard v1至多一個。
- heal／resource：cap與是否可過量；不得用負成本當回復。

F1有理數damage乘積用BigInt numerator/denominator，在終端half-up一次，再驗Number safe integer及domain上限。不能直接把多個basis-point桶相乘成超過2^53的Number；來源profile維持原本各步取整契約，不一律換成F1管線。

## 5. 同時事件與時間

F1候選 `rh-f1-total-order-v2`：每個 scheduledAtMs 的根事件依下表處理，任何一個 timestamp 全部處理完才進下一個。來源 AC-P1B／Q1 保留其既有 policy，不倒灌。

| phase | 根事件 | 同刻內次序／Then |
|---|---|---|
| 0 | aura／control expiry、DR reset、school/GCD/各CD 到期 | actorOrdinal、穩定 eventSerial；嚴格 DR reset 門檻仍由 drPolicy 決定 |
| 1 | HP／mana／energy regen、戰意 decay | actorOrdinal、資源種類固定 ID、eventSerial；先 cap regen，才讓後續技能驗資源 |
| 2 | 20ms movement／collision、感知發布 | actorOrdinal、eventSerial；本次位置／LOS 為後續 launch 的輸入 |
| 3 | 到期 cast launch、普攻 launch、已排程延遲 impact／tick | actorOrdinal、effectOrdinal、eventSerial；同一根事件的 effects 按陣列序原子因果執行 |
| 4 | respawn／spawn generation | spawn 穩定 ordinal、eventSerial；新 spawn 不能接收舊 generation 的攻擊 |
| 5 | 規則 AI／companion 到期命令 | Gateway sequence；仍驗當下資格／感知 revision，不讀尚未接收的玩家意圖 |
| 6 | 外部玩家命令 | Gateway sequence；同刻已結算傷害不回溯撤銷 |

同一根事件的即時子效果／死亡／EncounterResolved／RewardPlan 候選是因果鏈，繼承根 phase 並按 effectOrdinal 深度優先執行；死亡先於下一個 sibling effect／根事件。瞬發外部命令在 phase6 inline 執行 effects，不能假裝回到 phase3。任何新排程的根事件如果 scheduledAt=當前時間且 phase≤已消費 phase，回 `REJECT_PHASE_REGRESSION`，不得暗中補跑；要立即生效就必須是受限且有最大深度的因果子效果，否則最早排下一 ms。週期事件保留 nextTick 的餘數／cursor，不能按 frame 重新計時。

命令身份／digest／去重先於 advance。`advanceTo(t)`處理 scheduledAt≤t 全部既有事件；再執行 atMs=t 的新玩家命令。相同 timestamp 的後續新玩家命令按 Gateway sequence；已結束場次拒絕，不回滾。frame 只決定何時要求 advance，不改 scheduledAt。

RD-03 固定反例：t=5000 前 mana=100，phase1 戰內 tick +100，phase3 霜矢 launch 成本200，結果必須成功且 mana=0；不含 tick 的4999時不能成功。一次 advanceTo(5000) 與 4999→5000 完全一致。另測 aura expiry／guard、普攻與 cast、延遲 impact 致死與 respawn、AI 與玩家同刻輸入、phase 回排拒絕。

控制／damage效果只由規則改變；動畫freeze不停止時鐘。移動可視為分段速度指令，整數積分保留餘數並包含在snapshot，避免丟失0.5mm造成不同frame差異。

來源profile同刻順序優先沿用來源／已驗契約；上述F1新policy不改AC-P1B與Q1。

## 6. 命中與RNG

候選PRNG `xorshift32-v1`：非零uint32 state，依序`x ^= x << 13; x ^= x >>> 17; x ^= x << 5; state=x>>>0`。seed1前五個輸出：270369、67634689、2647435461、307599695、2398689233。正式實作必須對golden vectors測試，不只測「看起來隨機」。

`boundedInt(n)`取[0,n)，整數 n 的合法域為1..4294967295。非零 xorshift32 的完整輸出域為1..4294967295，不含0；因此設 R=4294967295，`raw=nextUint32()-1`（0..R-1），`limit=floor(R/n)*n`，拒絕 raw≥limit，接受時回 raw%n。每次拒絕仍遞增 stream counter；空／無效 seed、越界 n 明確拒絕。n=2 時 nextUint32=4294967295 被拒絕，下一個1回0，共消耗2次；nextUint32=2回1。n=R 所有合法輸出接受。這只修正輸出域的模偏差，不證明 PRNG 適合加密、不保證相鄰輸出獨立；掉落幾何報告的獨立同率假設與實作 RNG 統計檢查分列。浮點Math.random不進戰鬥／掉落權威。

stream隔離：combat-hit、combat-crit、loot、AI-reaction、world-events。特效／UI不取這些stream。一次不允許crit的技能不得消耗crit stream，規則版本變更須更新重播digest。

loot的seed由版本化hash派生：SHA256(worldSeed、spawnId、lootTableVersion、rewardId、category)取前32bit（big-endian），0映射為1；每類獨立子stream。RewardPlan保存實際roll、分母、選中項與counter。這提供可重現性，不防本機讀seed或故意修改save。

## 7. RewardPlan與存檔交易

```text
EncounterResolved
  -> verify frozen eligible sessionMode + compatible profile + owned character + hostile spawn + completed death
  -> build RewardPlan (deterministic; no inventory mutation)
  -> one SaveRepository transaction:
       validate schema/digests + authenticated local character ownership + current writer lease
       look up (saveId, characterId, rewardId)
       if receipt exists:
         require same owner + canonicalRewardPayloadDigest; else REWARD_CONFLICT
         return existing Receipt without revision check or state/carry/RNG changes
       require expectedRevision == current durable revision (first grant only)
       apply XP/level-point ledger/currency/materials
       mint deterministic item uid = rewardId + itemOrdinal
       overflow items -> pending chest (same item uid)
       capture same-time owned actor RecoveryCarry at resulting durable revision
       insert reward receipt + dedup + progression + carry + spawn tombstone atomically
       if checkpoint-eligible out-of-combat: update complete world checkpoint
     commit all or none
  -> UI RewardCommitted
```

v1獎勵eligibility在遭遇建立時綁本地player character與其owned companion；夥伴最後一擊仍歸同一遭遇的player，不另產第二筆掉落。hostile spawn有效死亡即可建立RewardPlan，即使玩家同刻死亡也不撤回已完成死亡；死亡次序照固定事件排序。訓練、自己召出的測試敵人、debug角色及未完成死亡不合資格。沒有其他玩家的分配或交易，不能以這個本地規則宣稱多人分寶公平。

不宣稱每個函式只執行一次；允許重試，保證同一持久rewardId至多一次有效發獎。去重receipt與資產異動必須在同一DB transaction。滿背包轉pending不等於未發獎，之後領取只移動所有權／位置，不重新mint物品。

SaveEnvelope至少有：schemaVersion、saveId、revision、ruleset/content/source digests、character/skill/stat ledgers、inventory/equipment/pending chest、XP/currency、world checkpoint/spawn generation、completed reward receipts、NPC facts、事件狀態、可選敘事摘要及校驗摘要。

`canonicalRewardPayloadDigest` 包含 save/character/reward 身份、固定 RewardPlan、spawn generation、來源／ruleset／loot 版本；以版本化 canonical 序列化產生，不包含 expectedRevision、transport requestId 或重試時間。由 encounter 證明查回原 plan，不在重試時重新擲 RNG／重建 item uid。合法重試仍須同 owner／目前 writer lease；換 writer 可驗同持久 plan 後領回原 receipt，但不能以碰撞 ID 越權。revision=7 首次提交至8、回應失聯、原7重試：回原 receipt、總資產仍一次、carry 保持 revision8；新 reward 用7則 REVISION_CONFLICT。

### 7.1 重載：durable-cost-carry-abandon-unfinished-v2（新增候選）

本節正式durable mutation／death規則適用持久PvE世界；training／研究場使用隔離的ephemeral actor/store，不觸及正式角色save、receipt、carry或經濟。相同ruleset profile不表示共用儲存namespace；mode由場次建立權威凍結。

完整可續行 checkpoint 仍只在戰外無 pending effect 時建立。創角初始 revision0 也必須同交易寫第一份 carry；正常 checkpoint 更新算 durable mutation，與最新 carry 同步。每筆持久變更（reward／事件／購買／拆解／道具消耗／死亡／復活等）以同一 DB transaction 更新 durableRevision 及 RecoveryCarry；沒有 carry 就不能發布收益或扣物。RecoveryCarry 至少包含：版本／saveId／characterId、durableRevision、capturedAtMs／checkpointId、所有 owned actor 的 HP／resourceType／raw resource、GCD／spell／category／item/shared CD 剩餘時間、school locks、負面 control/aura（來源規則引用、原剩餘時間）、DR level/refcount/resetRemaining、regen/decay nextTickRemaining 及 pending-growth cursor。以 character/companion 身份重綁新 actorId，不保留舊 session 私有引用。

捕捉點為該根事件因果效果全部完成後的同一邏輯時刻；同一根事件若造成多個死亡，先組成有序 durable mutation batch，再原子提交 gains/costs/carry，不能在第一個獎勵之後繼續改 owned actor 卻沿用舊 carry。等待 DB 時不 advance simulation；輸入可收集但不結算，模型不得參與此等待。提交失敗保持待提交 batch 與暫停狀態，僅允許同 mutationId 重試或只讀退出；不得邊繼續戰鬥邊遺失尚未提交的收益／carry。消耗品先計算 immutable post-launch state（含扣物、回復與共享 CD），原子寫 inventory／mutation receipt／該 post-state carry，提交成功才發布到 active actor；失敗前後都不能出現「已回血但未扣物」。重試已提交 mutation 時只回原 receipt，不重新套回復。

重載順序：驗證最新 durable revision→取得同 revision carry＋最新 progression／receipts／tombstones→從最後 checkpoint 取場景／安全位置→使用 carry 的成本與計時剩餘值→合法戰外套 pending growth（current=min(saved,newMax)，max 提高不補差額）→建立新 session／單調 spawn generation。**禁止使用較舊 checkpoint 的 HP／mana／CD**；缺 carry、低 revision、身份／digest 不符回 RECOVERY_CARRY_MISSING 並保留原資料／只讀，不 fallback。所有 timer 從 carry 剩餘值續走，離線真實時間為0；DR live 負面 aura refcount 必須相符，否則拒絕。

採保守放棄，不恢復完整 active 戰鬥：未完成遭遇、未 launch cast、pending projectile／effect 作廢且無獎勵；敵方已受傷害不帶入新 spawn。正面 aura（含 guard／burst）丟棄，不重開、不退已用 CD／資源；負面 aura／DR／school lock 原剩餘時間保留。致死必須形成強制durable death mutation，不能等下一筆reward才寫：即使沒有新收益／消耗／checkpoint，同一根事件的HP0／dead與carry也必須原子提交。提交成功才發布權威Death／死亡UI／回城完成；失敗沿用待提交batch暫停／重試規則，不發布死亡。提交後HP0保持dead，reload不隱含復活；若關頁早於任何death commit，恢復前一carry屬未完成計算放棄，不宣稱已提交死亡不丟失。明確revive是獨立規則／durable mutation，不能用換場或新actor構造滿血。若最新 carry 後有尚未持久的戰鬥，僅該無收益段可被放棄，不能留下對手傷害、物品成本或事件進度。此取捨需 owner D06 明示接受；不承諾防手動還原整份舊 save。

固定 GD-02/RD-02 反例：checkpoint HP3704／mana17890／guard ready；revision8 獎勵 carry 是 HP3200／mana17190／guard remaining28000，另一敵仍活。reload 保留 revision8 XP／物品，恢復3200／17190／28000，不得改回3704／17890／0；多次 reload 不多發獎、不改剩餘時間。新上限較低則 cap，較高不補；夥伴成本也同樣保留。若第二分頁無法取得真實 writer lease，僅提供 read-only UI。

F1的Encounter是同一持續WorldCombatSession中的獎勵／仇恨群組，不是每隻怪一個重建的Core。`session.state=active`不等於`inCombat=true`；F1只有inCombat、casting、pending effect或待提交durable batch才鎖配點／配裝／成長套用。安全戰外即使world session仍active也可原子rebind；source/Q1研究session仍按原契約active全程鎖定，不能藉此擴張研究book。跨Encounter保留當前HP/resource、冷卻、DR、school lock、aura、RNG與邏輯時間；只有本SPEC明定的脫戰regen／decay可改變數值。戰外且無待結算傷害時，profile rebind原子保留currentHP=min(oldHP,newMaxHP)、currentMana=min(oldMana,newMaxMana)；max提高不補差額，CD/DR/lock不清、既有aura不重開。換職／resourceType只在據點服務，原創v1清空新類型戰鬥資源且保留可對應shared CD；不得借換職免費刷滿資源。若既有core沒有安全的current-value／rebind接口，先列精確API變更與回歸測例，不以重建core偷實作。

戰內升級只更動持久成長ledger並標pending-growth，當前凍結profile不變；到合法戰外邊界才rebind。存檔的 durable/progressionRevision、recoveryCarryRevision 與 combatCheckpointRevision 分欄；前兩者在每個 durable mutation 同時推進且相等，checkpoint 可較舊，不能把較舊角色／成本快照覆蓋新收益。純 narrative 摘要另用非權威 revision，不改此 pair。

Migration protocol：原save備份→schema驗證→純函式遷移到新物件→帳本與uid檢查→原子發布→讀回。任一步失敗保留舊save並回報，不直接覆寫。匯入的html／JSON不包含可執行內容。

## 8. AI接點

`PerceivedWorld`僅含已看見actor、可見cast／位置、友方公開狀態與玩家命令。不得給enemy hidden cooldown、玩家輸入buffer、隱藏掉落seed或完整Core引用。

`TacticProposal`：requestId、snapshotRevision、actorId、intent enum、目標已知ID、expiresAt、reason（純顯示）。LLM只提出proposal，CommandGateway檢查後由BT轉Command。玩家的持續指令另存，不可被模型覆寫；明確manual override解除前最高優先。

LLM回覆錯誤／逾時／失聯不重試發獎、不等待UI、不清除既有玩家指令。事件建議轉換成既有template ID與白名單參數；陌生template拒絕。對話摘要與規則事實不同儲存欄位，只有事實可作條件。

## 9. 擴充pack與版本

ContentManifest：packId、version、schemaVersion、requires、ruleProfile、fileDigests、license、assetOrigin、skill/item/zone namespaces、acceptanceReceipt。缺少依賴或未知modifier時整包拒絕；不能部分載入再讓怪物缺技能。

相同version不可換bytes；任何改係數都改pack版本與digest。來源快照、原創ruleset與save schema各自版本，不以一個package版本混成全部相容。

## 10. 未來網路界線

本文件沒有聯網實作驗收。未來可沿用Command／Event／Snapshot形狀，但serverSequence／source/policy digests／RewardRepository必須由可信伺服器權威產生；client prediction只供表現。伺服器必須驗證ownership、位置、頻率、資源與去重。rollback／lag compensation、隊伍模式、隱藏資訊、斷線續戰與交易須另設可測契約，不能由單機重播成功直接推定。


## 11. 新增交接與能力邊界

v0.3.1新增RH-ARCH-STUDY-candidate僅作A0研究身份，mode=rh:mode/arch-study/v1、無持久獎勵；原四profile不改。這是建議型別的新增候選標籤，不表示現有parser/core已有支援。角色／book／原core timing policy及資源fixture按EARLY-VALIDATION封閉；active全程不重綁，重新配點比較用獨立fresh case。S0使用獨立技術保存namespace，不讀寫正式角色。原source資格／F1 retain GCD與出生戰意0仍不變。

來源資格沿用RuleReference，不用sourceVerified單一布林；bytes、rule支持、artifact/runtime及rights分欄。SaveRepository只對外readLatest／commitDurableBatch／recover，提交可有outcome-unknown，不當回滾；一般mutation也有同交易receipt。舊receipt不能回退較新store；同context等待中的已提交post-state至多安裝一次，跨session不安裝。每次採用／快取goal重用都驗nowMs<expiresAt及私有request context，模型TTL不追溯已接受Command。精確欄位、錯誤及例子見AI-SAVE。

原core尚缺Gateway、每actor power與公開安全rebind；未驗之前不承諾可用。MAPPING的port是候選邊界；不能用重建core清狀態替代。
