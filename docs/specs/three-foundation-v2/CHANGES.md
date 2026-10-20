# v0.1.0 → v0.2.2 退修對照

## v0.2.2／GD-T1 P2 作者修正，尚待獨立覆核

歷史 v0.2.1 round-03 總監為 CHANGES_REQUESTED；新候選不沿用其 bundle 或研發的有限設計接受。`canRebind` 補 `pendingDurableBatch` gate；反例先 RED（14 PASS／1 FAIL），只加 gate 即 GREEN（15 PASS）。安全 active／created、casting／combat／pending effect、source/Q1 active 與終局邊界一併涵蓋。candidate-config 新增相同明示條件，係數未改，releaseEnabled=false／owner PENDING。

狀態：**FIXED_BY_AUTHOR_PENDING_REVIEW**，不是獨立 CLOSED。命令、實際證據與新 digest 見 [P2-FIX.md](P2-FIX.md)。以下保留 v0.2.0 → v0.2.1 的歷史修訂敘述。

**v0.2.0雙獨立覆核已收到CHANGES_REQUESTED；以下v0.2.1修正不沿用舊digest的批准，非作者自證CLOSED。**

v0.2.0固定bundle=`91fb9c8822a5a656ee8a8caa911ac4004c7db2a5e4a50a6d08a0275ccc592da3`，原報告與manifest保留reviews/2026-10-20-round-02/。兩位均正常結束，無逾時／模型fallback；同模型不同context為職能獨立，不是第二位人類approval。

## 覆核後一次針對性修正

| v0.2.0新finding | v0.2.1回應 | 新驗收 |
|---|---|---|
| GD-N1/RD-N3：training誤禁整個F1 profile | sessionModeId在建立時凍結，training拒獎，pve僅在其他eligibility全過時可獎 | AT-43；同profile雙mode設計參考測試 |
| GD-N3/RD-N1：未落盤死亡可能回alive carry | death／revive列強制durable mutation；commit後才發布權威Death；提交前只保證先前carry，無不可能的零窗口承諾 | AT-41；提交成功／失敗與HP0恢復參考測試 |
| RD-N2：active世界與戰外rebind衝突 | F1鎖定看inCombat/cast/pending，不由session.active單獨決定；source研究保留原鎖 | AT-42；安全／戰內／source對照 |
| GD-N2：F1 stun DR未固定 | player/creature各自原創policy ID，明示倍率、嚴格reset、immune不刪live、cleanse最後refcount、boss例外 | AT-44；15000/15001/45000邊界 |

新設計測試先觀察5個預期失敗（版本與4個缺口），再修文件與參考模型；不是F1產品TDD或runtimePASS。

原版與七項finding保留於 [round-01 SUMMARY](../three-foundation-v1/reviews/2026-10-20-round-01/SUMMARY.md)。此候選不修改原作來源，不把本輪文件測試當F1/M4產品PASS。

| Finding | 修訂 | 本輪可驗證 | 尚待 |
|---|---|---|---|
| GD-01 P1 | SPEC§2/10/23、F1-ACCEPTANCE、AT-35／F1-01～06；魔法師假唱故事、完整12技能、六等成本build、LOS／夥伴對抗 | 案例覆蓋及單擊366/183紙面算例；不以Q1/PvE代替 | 新版總監覆核、合法build／事件／可見操作產品驗收 |
| GD-02／RD-02 P1（同一問題） | SPEC§19、CONTRACTS§7.1、AT-36；每筆durable變更同revision RecoveryCarry；舊checkpoint不供成本，缺carry只讀拒絕 | 3704/17890/ready→carry3200/17190/CD28000，恢復與新max cap紙面反例 | 新版架構覆核、owner D06、真DB原子／故障／reload測試 |
| RD-01 P1 | CONTRACTS§7、AT-37；身份／lease→同owner/payload receipt→只有首次grant驗revision | revision7提交成8、舊7重試回原receipt；異owner／lease／payload拒絕的設計參考測試 | 真IndexedDB及提交後失聯故障測試 |
| RD-03 P1 | CONTRACTS§5、eventOrdering、AT-38；7個phase與因果子效果／回排拒絕 | mana100+tick100→cost200成功／mana0紙面分支；種類覆蓋 | 同advance分割／LOS／致死與respawn實際排程回歸 |
| GD-03 P2 | SPEC§15、ECONOMY-TAIL、lootPools／longTail、AT-39 | 指定卡1/6000，4159/13815/27629；低效率100h淨貨幣期望15000；常規cap明示 | owner D03接受有限戰力切片或重新設計；實玩／10萬玩家／低尾與置信區間 |
| RD-04 P2 | CONTRACTS§6、rng、AT-40；R=2^32−1、raw=next−1與rejection | n2拒4294967295後接1→0，counter2；raw2→1及非法域 | 產品stream/counter／完整RNG邊界與統計檢查 |

## 設計取捨（未替owner作核定）

1. 採reward/durable-mutation-bound carry，而不是承諾完整active snapshot續戰。正常reload放棄未完成遭遇、正面aura丟棄但成本／CD不退；保留負面剩餘時間。缺點是可能損失仍有效的buff；D06必須接受。
2. 指定掉落池固定成24裝備／12卡／1命名稀有的等權設計ID，不宣稱已寫完整ItemDef；無保底／LUK加率。常規進度有限，D03需明示接受cap，不能以庫存持續增加等同無限戰力。
3. F1的總序僅套F1，保持AC-P1B／Q1研究不變；即時子效果在原根phase內完成，不回排已結束phase。
4. 保留原56需求，AT從34增到44（初修40，覆核後再補4案）。main與還原候選的基線測試另列M0；未擅自開始M1。

## Owner決策摘要

| 決策 | 本輪推薦／仍待核定 |
|---|---|
| D01 | 先本機單人PvE＋獨立無獎勵F1對抗訓練，不預定正式PvP／聯網 |
| D02 | Q1先驗證有界映射，F1六素質／新係數另核定 |
| D03 | 候選收益／固定池／無保底；明確接受常規目錄有限cap，否則經濟設計保持HELD |
| D04 | 兩職業／三戰鬥區切片，其餘四職業後續 |
| D05 | 本機BT／模板，模型可選，不自動付費或上傳玩家資料 |
| D06 | Carry恢復已變現成本、放棄未完成遭遇、discard正面aura而不退成本 |

接受時須指定SPEC version與candidate-config SHA256，不能只以文件進main或測試綠燈當核定。審查結果以同版本實際review receipt為準。
