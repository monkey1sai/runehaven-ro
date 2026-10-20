# 資料、模組與交易契約

隸屬`RH-FOUNDATION-SPEC/0.1.0`；均為待核定設計，不是目前程式已提供的API。新介面實作先驗證既有core能否組合，避免破壞既有RO／P1b資料。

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
type Profile = 'RO-LEGACY' | 'AC-P1B' | 'RO-PVP-Q1/v1' | 'RH-F1-candidate';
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
| PROFILE_LOCKED | active中配點／配裝／升級套用 | HP、resource、CD、DR、lock、事件 |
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

F1候選順序固定：

1. 到期aura與控制移除、school/CD到期狀態更新。
2. 到期移動步進／感知狀態更新。
3. 到期cast launch，依建立場次時固定actorOrdinal。
4. 其effect陣列次序；同effect產生的death先提交，再處理該actor後續動作；其他已launch效果按自身policy。
5. 命令`atMs`已經過advance的外部輸入，按Gateway sequence執行。

`advanceTo(t)`處理scheduledAt≤t全部事件後才執行該命令；同ms防禦若在傷害已處理後抵達，不回溯。為比較不同frame分割，事件保留原始scheduledAt，不把整批標成當前frame時間。

控制／damage效果只由規則改變；動畫freeze不停止時鐘。移動可視為分段速度指令，整數積分保留餘數並包含在snapshot，避免丟失0.5mm造成不同frame差異。

來源profile同刻順序優先沿用來源／已驗契約；上述F1新policy不改AC-P1B與Q1。

## 6. 命中與RNG

候選PRNG `xorshift32-v1`：非零uint32 state，依序`x ^= x << 13; x ^= x >>> 17; x ^= x << 5; state=x>>>0`。seed1前五個輸出：270369、67634689、2647435461、307599695、2398689233。正式實作必須對golden vectors測試，不只測「看起來隨機」。

`boundedInt(n)`取[0,n)，以`limit=floor(2^32/n)*n`拒絕raw≥limit，不能直接raw%n造成偏差。浮點Math.random不進戰鬥／掉落權威。

stream隔離：combat-hit、combat-crit、loot、AI-reaction、world-events。特效／UI不取這些stream。一次不允許crit的技能不得消耗crit stream，規則版本變更須更新重播digest。

loot的seed由版本化hash派生：SHA256(worldSeed、spawnId、lootTableVersion、rewardId、category)取前32bit（big-endian），0映射為1；每類獨立子stream。RewardPlan保存實際roll、分母、選中項與counter。這提供可重現性，不防本機讀seed或故意修改save。

## 7. RewardPlan與存檔交易

```text
EncounterResolved
  -> verify eligible profile + hostile spawn + completed death
  -> build RewardPlan (deterministic; no inventory mutation)
  -> one SaveRepository transaction:
       require expectedRevision and current writer lease
       if rewardId exists: return existing Receipt
       apply XP/level-point ledger/currency/materials
       mint deterministic item uid = rewardId + itemOrdinal
       overflow items -> pending chest (same item uid)
       insert reward receipt + dedup + durable progression revision
       if checkpoint-eligible out-of-combat: update world combat checkpoint
     commit all or none
  -> UI RewardCommitted
```

v1獎勵eligibility在遭遇建立時綁本地player character與其owned companion；夥伴最後一擊仍歸同一遭遇的player，不另產第二筆掉落。hostile spawn有效死亡即可建立RewardPlan，即使玩家同刻死亡也不撤回已完成死亡；死亡次序照固定事件排序。訓練、自己召出的測試敵人、debug角色及未完成死亡不合資格。沒有其他玩家的分配或交易，不能以這個本地規則宣稱多人分寶公平。

不宣稱每個函式只執行一次；允許重試，保證同一持久rewardId至多一次有效發獎。去重receipt與資產異動必須在同一DB transaction。滿背包轉pending不等於未發獎，之後領取只移動所有權／位置，不重新mint物品。

SaveEnvelope至少有：schemaVersion、saveId、revision、ruleset/content/source digests、character/skill/stat ledgers、inventory/equipment/pending chest、XP/currency、world checkpoint/spawn generation、completed reward receipts、NPC facts、事件狀態、可選敘事摘要及校驗摘要。

v1只存可續行的戰外checkpoint；active獎勵提交更新持久progression／receipt／spawn tombstone，但不能只更新HP就冒充完整active checkpoint。重新載入時採最新已提交progression，再以最後戰外checkpoint的HP/resource/剩餘CD等恢復世界，cap到新的max但不補血；不重播XP與物品ledger。未完成遭遇作廢，已完成spawn tombstone及單調generation從持久world ledger合併，不能把過去已發獎的spawn當新死亡再發一次。這是本機容錯，不承諾阻止使用者手動回復整份舊檔刷取結果。舊session命令拒絕。若第二分頁無法取得真實writer lease，僅提供read-only UI。

F1的Encounter是同一持續WorldCombatSession中的獎勵／仇恨群組，不是每隻怪一個重建的Core。跨Encounter保留當前HP/resource、冷卻、DR、school lock、aura、RNG與邏輯時間；只有本SPEC明定的脫戰regen／decay可改變數值。戰外且無待結算傷害時，profile rebind原子保留currentHP=min(oldHP,newMaxHP)、currentMana=min(oldMana,newMaxMana)；max提高不補差額，CD/DR/lock不清、既有aura不重開。換職／resourceType只在據點服務，原創v1清空新類型戰鬥資源且保留可對應shared CD；不得借換職免費刷滿資源。若既有core沒有安全的current-value／rebind接口，先列精確API變更與回歸測例，不以重建core偷實作。

戰內升級只更動持久成長ledger並標pending-growth，當前凍結profile不變；到合法戰外邊界才rebind。存檔的progressionRevision與combatCheckpointRevision分欄，讀取時有明確合併順序與去重cursor，不能把較舊角色快照覆蓋新獎勵。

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
