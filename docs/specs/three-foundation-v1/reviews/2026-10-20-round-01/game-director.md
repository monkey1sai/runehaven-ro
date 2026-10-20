## 1. 職稱與審查版本

**Runehaven 獨立遊戲總監（Producer）**

Bundle digest：`8b4e583276975a5ff82d646bf76a00ec1b63d11312dac04eefe89d725884d6d7`

## 2. 單一結論

**CHANGES_REQUESTED**

三系分工、來源隔離及 AI 降級方向可保留。阻斷在於：**F1 攻防驗收未完整對應實際 kit，以及正常重載會返還已取得獎勵所付出的戰鬥成本**。不是因規格尚未實作而退件。

## 3. 可推進／阻擋範圍

- **未被本輪阻擋**：來源保全、M1 來源回歸、Q1 隔離研究，以及 BT／模板、原子獎勵的設計方向；仍須各自核定與適用審查。
- **阻擋定版**：M3／M6 的 F1 戰鬥體驗驗收，以及 M4 戰內獎勵與重載恢復政策。
- 不要求提前加入正式 PvP、排位或聯網；本機無獎勵對抗訓練即可補足必要驗收。

## 4. Findings

| ID | 等級 | 定位／短證據 | 具體反例 | 最小修正 | 是否阻擋實作 |
|---|---|---|---|---|---|
| **GD-01** | **P1** | `standards/AGENTS.md:15–18`：PvE 不能代替 PvP 節奏。`spec/ACCEPTANCE.md:23–26,32`：量化回應時點案例僅限 Q1。`spec/SPEC.md:255–268,424–427`：劍士 kit 全瞬發，故事卻要求玩家假唱。 | Q1 無 CC 的 probe 驗收不能判斷 F1 的「控制→爆發→防禦／解控」交換是否成立。另依現有劍士 kit，故事中的假唱沒有合法讀條可取消，無法照故事驗收。 | 補無獎勵 F1 對抗案例：完整 kit、控制爆發、防禦／解控、假唱空斷、換學派、LOS 與夥伴解圍；明列合法回應時間、前綴傷害及回應／不回應結果。假唱故事改為魔法師路線，不默增劍士技能。 | **是：F1 戰鬥切片與驗收基準；不阻 M1。** |
| **GD-02** | **P1** | `spec/SPEC.md:372`；`spec/CONTRACTS.md:212–216`：戰內獎勵持久提交，重載卻恢復最後戰外 checkpoint 的 HP／resource／剩餘 CD。 | checkpoint 時 guard 就緒；玩家戰內用掉 guard、受傷並殺怪，獎勵已提交，但第二敵人仍維持戰鬥。正常重新整理即可保留 XP／戰利品，同時取回舊 checkpoint 較高的 HP／mana 和就緒 guard。這不需要手動修改或回復舊檔。 | 定義不返還已變現戰鬥成本的恢復政策：例如與獎勵同 revision 持久保存必要消耗／CD 債務，再與 checkpoint 合併；或另訂不獎勵重載的放棄政策。AT-29 必須加入此反例。無須因此承諾完整戰內續戰。 | **是：M4 儲存／恢復與經濟契約。** |
| **GD-03** | **P2** | `spec/SPEC.md:307–315`；`spec/candidate-config.json:112–115,139`：卡片類別率與十二張卡。`spec/ACCEPTANCE.md:30–31`：主要驗類別分布及短時長報表。 | 若十二卡等權，指定一張卡的每殺機率是 **1/6000**，不是 1/500。紙面計算於 90 殺／小時，指定卡 P50 約 **46.2 小時**，100 小時仍約 **22.3%** 未取得；「任何卡」的 3.86 小時中位數不能代表配裝目標。現有驗收亦未具體列出長期未得者還能完成哪些有效目標。 | 固定目標物卡池／權重，按指定追求物報尾部；補 10／40／100 小時未取得時的常規能力、配裝或收藏目標及失敗判準。常規進度須計入補品成本與死亡時間；不必自動加入保底。 | **否：不阻底層工程；阻擋長期經濟完成宣稱。** |

## 5. 明確通過條件

1. **GD-01 關閉**：F1 有獨立於 Q1、可重現且具明確失敗條件的攻防驗收；兩職業故事均能用既定技能完成。
2. **GD-02 關閉**：普通重載／提交後關頁不能同時保留已提交獎勵，又返還對應戰鬥成本；規則、交易資料與 AT-29 一致。
3. **GD-03 列入 M4 前置閘門**：指定目標物尾部與長期未取得者的可達進度，不能只交類別掉率報表。

本次規格再審要求的是**補齊規則、紙面反例與驗收契約**；產品測試、實玩及十萬玩家模擬仍留在相應里程碑執行。

## 6. 已審文件／未驗項目

已靜態審閱所附 **18 份文件**及輸入 manifest：

- 規格：`spec/README.md`、`spec/SPEC.md`、`spec/CONTRACTS.md`、`spec/ACCEPTANCE.md`、`spec/ROADMAP.md`、`spec/SOURCES.md`、`spec/candidate-config.json`、`spec/validate-spec.mjs`、`spec/validation.json`。
- 標準：`standards/AGENTS.md`、`standards/CONTRIBUTING.md`、`standards/git-workflow.md`。
- 舊案：`prior/Q1-design.md`；未將其歷史審查延用至 F1。
- 程式參考：`reference/src/systems/pvp/index.ts`、`reference/src/systems/pvp/dr.ts`、`reference/src/systems/pvp/profiles.ts`、`reference/src/data/pvp/catalog.ts`、`reference/src/systems/combat/roFormula.ts`。

**未驗**：未執行 validator、測試、build、模擬、實玩、FPS／人耳、原作 REA 或聯網；未重新計算檔案雜湊。作者 validation 不作本輪獨立產品 PASS。

**本結論僅為 advisory，不是 owner 設計核定、GitHub counted approval，亦非實作／push／merge／deploy 授權。**
