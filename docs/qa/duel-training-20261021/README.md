# 雙職業攻防對練驗證 — 2026-10-21

**Code ACCEPT；整體 HELD。** 本次委託的程式與確定性檢查完成，可見Chrome實玩未完成，效能FAIL。正式獎勵、保存、多人同步、裝備卡片與外部交付未接入。

工作樹 `D:\agyGame\.worktrees\combat-greybox-20261021`；分支 `codex/combat-greybox-20261021`；base `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`，本輪與既有候選仍未提交。主控唯一writer，`/root/sixstat_review` 唯讀審查。規格見 `docs/gdd/11_duel_training.md`。

## 已完成候選

- `duel.html`／首頁入口，劍士8技能與法師9技能，各另有近戰普攻；資源恢復、硬控／DR／解控、控制爆發防禦交換、雙學派假唱、合法碰撞位移。
- 三AI：進攻；保守拉距離及固定柱側撤退；誘騙法師假唱換學派／劍士佯退突進。只讀自身完整狀態和可見敵情，無敵人資源／CD／未公開輸入。承諾決策後300／500／400ms才執行，不抽戰鬥RNG。
- 每組職業配對為六模板×三AI=18局，均135/139點、seed1、固定出生點、玩家同一進攻策略，單局最多30秒。CLI已跑四組職業配對共72局，完整事件在 `benchmark-events.json`，摘要在 `benchmark-summary.json`；頁面比較表尚未可見實測。
- 重用現有RO合法profile、SixStatPolicy、PvpCombat及SpatialStudy；共用核心只加有上限self資源效果與事件增量讀取，原模式回歸通過。

## 檢查與限度

| 完成條件 | 證據 | 結果 |
|---|---|---|
| 原候選基線 | logs/baseline.txt，214 tests | PASS |
| 最終確定性回歸 | `npm test -- --maxWorkers=2`，logs/tests-delivery.txt，236 tests／14files（新增22） | PASS |
| 型別及正式建置 | `npm run build`，logs/build-delivery.txt，含duel入口 | PASS |
| 獨立程式審查 | review.md，兩項P2及一次延遲越點根因修正後ACCEPT | PASS |
| 同成本模擬 | reproduce-benchmark.cjs、logs/benchmark-final.txt，72局，cost135/139，最長30000ms | PASS，僅CLI規則基準 |
| 可見Chrome劍士操作 | observations/02–08與screenshots/02 | PARTIAL，候選在AI審查修正之前 |
| 法師、保守／誘騙對手、比較表實玩 | Chrome故障前未進行 | NOT_RUN |
| Console | 未取得本頁最終error/warn讀回，不能沿用前輪combat頁的空紀錄 | NOT_RUN |
| 暫停／繼續 | 07暫停17.6s、08恢復後17.8s，生命／資源保留 | BOUNDED_PASS |
| 失焦自動暫停 | Control+L未證明焦點真的移出，不能當PASS | UNVERIFIED |
| 效能 | 05完整AX：180樣本，8.1FPS／p50 33.3ms／p95 1016.5ms，本頁處理均值0.9ms，visible/focused；07更低樣本也保留 | FAIL，根因UNVERIFIED |
| 音效 | 呼叫沿用程序音效，有實際按鍵／戰鬥事件；沒有喇叭／音訊擷取證據 | UNVERIFIED |

最終修正後未再操作Chrome，不把先前部分畫面套用成最終候選完整runtime通過。頁籤1345573796於開頁時已markDeliverable；故障後狀態不重查、不宣稱仍正常。初始建置指紋見 `logs/build.txt` 的 `duel-DOA6c7SM.js`，最終建置為 `duel-BIuItCoH.js`。

## 實玩可定位結果

1. 02：按開始、4震懾、E奮戰、T普攻；0.2s戰意750，爆發4.8s，敵硬控2.8s；設定鎖定。
2. 03：1破擊、2打斷、3格擋、5集氣；1.8s戰意450；打斷真實對手霜鎖讀條並鎖frost至5.8s；有爆發／減傷相乘與傷害。
3. 04：突進使距離2.0→0.8m，戰意450→350且CD12s；Q發動，但當時無硬控，**不將此算作成功解除硬控**。AI先前成功打斷集氣，physical學派鎖可見。
4. 05：9.1s玩家受硬控，集氣／破擊遭拒，敵人在恢復；本局180樣本效能FAIL。
5. 06：14.4s再次集氣；Ctrl+L沒有證實blur。07明確點暫停17.6s，08繼續並震懾，資源350→200；集氣因physical學派鎖被拒。**可見資源成功恢復尚未證實**，僅確定性測試PASS。
6. 09：正常按5後讀AX逾時，原始訊息保存10-browser-stop.txt；09檔未完成。input結果UNKNOWN，不補送。故障後未再執行任何瀏覽器控制。

AX observations部分為工具差異輸出，05是完整樹。截圖與AX不是同一瞬間，逐份保留其當下狀態，未改寫時間或挑選成通過結果。

## 比較解讀

每局是固定seed與固定政策的規則基準，不是人類勝率、完整平衡或WoW原作行為證明；傷害合計採事件記錄量，可能含最後一下的過量傷害。

例：對進攻劍士，劍士STR輸出2496、承傷1830；AGI輸出2375、承傷2190；VIT輸出2375、承傷2114且剩454HP；LUK出現2次普攻暴擊。法師VIT同對手30秒剩24HP，其餘多數流派落敗。這只提示「近身進攻政策與場景會影響比較」，不能據此直接調係數或宣稱某素質無效；下一步應先完成可見反制／拉距離實玩。

## 失敗分類、預算與保全

- 一次 TEST_FAILURE：last-seen測試沒有執行前一個auto決策，修正測試流程並清除逾期記憶後通過；1輪已用，沒有把測試失敗冒稱產品缺陷。
- 獨立審查P2：保守掩體路線、誘騙劍士缺少策略。第1輪補行為；第2輪依獨立真空間重現修正延遲越點。該撤退問題2輪已用完，最終ACCEPT不增加額度。
- Chrome TOOL_FAILURE：`Timed out after 10000ms waiting for CDP command DOMSnapshot.captureSnapshot.`；恢復5總／5已用／0剩，依既有上限停止。沒換工具、session、tab或重啟服務重算額度。
- 效能FAIL原因尚未確立；使用者曾指出並行程序多，僅為競爭假設，沒有關閉其程序或修改瀏覽器節流設定。
- `inputs/`保存本輪修改前的入口、共用core/space/vite/index bytes及比較中間結果。先前manifest與artifact不改寫；共用候選更新以保存副本核對舊hash。
- 主checkout的AGENTS.md及交接.html雜湊與本輪前相同，共享依賴未改。本輪沒有建立新worktree；現有工作樹仍含必要未提交候選與未完成驗收，保留，owner主控。

恢復條件：使用者明確增加Chrome診斷／恢復的範圍與額度，或接手提供同一候選的可見操作證據。待補：最終候選兩職業與三AI、成功恢復／解控、比較表、Console、失焦、效能、可聽音效；不牽涉正式獎勵或保存。
