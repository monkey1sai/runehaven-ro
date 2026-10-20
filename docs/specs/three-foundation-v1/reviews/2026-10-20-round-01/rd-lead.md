## 1. 職稱與審查基線

**Runehaven 獨立研發主管（lead-programmer）**

`bundleDigest=8b4e583276975a5ff82d646bf76a00ec1b63d11312dac04eefe89d725884d6d7`

## 2. 結論

**CHANGES_REQUESTED**

來源／原創／profile 隔離已有明確界線；退件原因是獎勵重試、重載成本回滾及 F1 同刻排程仍有可重現缺口，不是因為尚未實作。

## 3. 可推進／阻擋範圍

- **可推進**：M0 來源保全、schema／API 差異盤點、既有 RO／P1b／Q1 隔離回歸規劃。
- **阻擋**：將目前 F1 排程及 M4 獎勵／恢復契約直接作為無歧義的實作基線。
- 既有 core 擴充仍須遵守 M0 變更閘門；本審查不授權開工或整合。

## 4. Findings

| ID | 等級 | 相對檔名：行號／短證據 | 具體反例 | 最小修正 | 是否阻擋實作 |
|---|---|---|---|---|---|
| RD-01 | P1 | `spec/CONTRACTS.md:194–202`：先驗 `expectedRevision`，才查既有 receipt；`spec/SPEC.md:368` 要求重試回既有 receipt。 | revision=7 的獎勵提交成功成為8，但回應遺失。以原請求重試時先因 revision=7 過期遭拒，無法到達 receipt 分支；再次重試仍失敗。 | 在同一交易中先驗身份／writer lease，再查既有 rewardId 並回 receipt；只有首次發獎才要求 expectedRevision。補「提交成功但回應遺失」的明確預期。 | **是，M4 重試契約** |
| RD-02 | P1 | `spec/SPEC.md:372`、`spec/CONTRACTS.md:212–216`：保留最新收益，但恢復舊戰外 HP／resource／剩餘 CD。 | checkpoint 為滿血、滿 mana、guard 可用。多敵遭遇中消耗 mana、受傷並使用 guard，殺死 A 後獎勵已提交，但 B 尚存活，不能建立戰外 checkpoint。重載後 A 的 XP／物品保留，HP／mana／guard 卻回到戰前。tombstone 防止 A 重複發獎，**沒有防止已持久收益搭配成本回滾**。 | 在獎勵交易保存對應 revision 的「恢復用戰鬥成本 carry／cursor」，或定義不會退回這些成本的放棄遭遇策略；不必因此恢復完整 active 戰鬥。若刻意接受此紅利，須明列產品決策及收益驗收，不能只援引「不防手動改檔」。 | **是，M4 恢復與資源經濟** |
| RD-03 | P1 | `spec/CONTRACTS.md:164–172` 的 phase 未納入 regen／decay 等新增權威事件；`spec/SPEC.md:139–143` 又要求週期性資源效果。 | 魔法師以400 mana 開始霜矢，讀條中使用結界扣300，剩100；霜矢完成恰逢戰內 mana tick 回100。regen 先執行則支付200並命中，launch 先執行則資源不足失敗。現有 phase 表無法決定唯一結果。 | 補齊 F1 權威事件的 phase／tie-break，包括 regen、decay、普攻排程、延遲 impact、respawn 與規則 AI 命令；為上述同刻情境指定唯一 Then，納入不同 advance 分割測例。 | **是，M3 排程／資源** |
| RD-04 | P2 | `spec/CONTRACTS.md:180–182`：非零 xorshift32，卻以 `2^32` 作 boundedInt 的原始取樣範圍。 | `boundedInt(2)` 不拒絕任何輸出，但完整非零週期有 `2^31−1` 個偶數、`2^31` 個奇數，故兩結果不是等量。宣稱已消除模偏差並不精確。 | 可使用 `raw=nextUint32()-1`、範圍 `R=2^32−1` 計算 rejection limit，並限制 n 合法域；或換成涵蓋完整 uint32 域的產生器。補 boundedInt／拒絕路徑向量，不只測 PRNG 前五值。 | 否；F1 RNG 驗收前修正 |

## 5. 明確通過條件

1. RD-01～03 補成唯一、可實作的契約，並加入上述反例的 Given／When／Then。
2. SPEC、CONTRACTS、候選配置及驗收矩陣同步；修改後重新凍結版本／digest，不沿用本 bundle 的審查身分。
3. RD-04 修正取樣域與預期向量；不得以現有 golden vectors 代替無偏性檢查。
4. 後續實作依同一產品 manifest 執行時序、提交後失聯及 active-reload 故障測試；**本次文件審查不要求把未實作測試假標 PASS**。

## 6. 已審文件／未驗項目

已審隨附 manifest 與全部18份逐行內容：

- `spec/`：README、SPEC、CONTRACTS、ACCEPTANCE、ROADMAP、SOURCES、candidate-config、validate-spec、validation。
- `standards/`：AGENTS、CONTRIBUTING、git-workflow。
- `prior/Q1-design.md`。
- `reference/src/systems/pvp/{index.ts,dr.ts,profiles.ts}`、`reference/src/data/pvp/catalog.ts`、`reference/src/systems/combat/roFormula.ts`。

未執行工具、hash 重算、驗證腳本、產品測試／build、儲存故障注入、瀏覽器實玩、FPS／音訊、原作 REA 或聯網驗證。作者 validation 與歷史 Q1 review 均未視為新 F1 的通過證據。

**本結論僅為 advisory，不是 owner 設計核定、GitHub counted approval，亦非實作／push／merge／deploy 授權。**
