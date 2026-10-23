# 六素質 PvP 接合 — 2026-10-21

狀態：**IMPLEMENTED / CODE_REVIEW_ACCEPT / TESTS_PASS / BROWSER_PARTIAL / OVERALL_HELD**。
使用者授權本機實作、主控操作測試、獨立審查與可見 Chrome；正式獎勵／保存明確排除，無新 push／PR／merge／deploy。單一 writer 沿用專屬 `D:\agyGame\.worktrees\combat-greybox-20261021`，branch `codex/combat-greybox-20261021`，基準 HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`，候選未提交。規格見 `docs/gdd/10_six_stat_pvp.md`。

## 已完成接合

| 素質 | 可操作世界實際消費 | 確定性證據 |
|---|---|---|
| STR | 破擊／近戰普攻的 physicalUnit | 直接比較實際 damage events |
| AGI | 普攻間隔、FLEE 降低敵方普攻命中 | 1498→1458ms；同一第9次命中 roll8608 發生 hit/miss 差異 |
| VIT | 最大 HP、物理減傷、MDEF 副項 | 相同實際攻擊下傷害下降、剩餘生命上升 |
| INT | 魔法傷害、mana 上限、魔法減傷 | 寒冰實際傷害／資源扣除與受傷對照 |
| DEX | 普攻 HIT、有界讀條加速 | 同 roll 命中差異；cast end 前1ms無傷害、到期才命中 |
| LUK | 普攻暴擊與目標暴擊抑制、ATK 副項 | 同 seed 低LUK無暴擊、高LUK產生 critical＋較大傷害 |

六個模板均成本135／budget139，不給隱藏點數。UI顯示基礎／職業加成總素質與映射值；ready／ended 才能套用，running／paused 執行層拒絕。新模式／技能ID獨立，舊 ARCH／來源研究預設無新 RNG。兩職普攻本階段都是近戰3m、physical prevention=none。主動傷害不擲命中或暴擊，打斷／guard／控制不耗新 RNG；GCD／CD／DR／學派鎖定／移速保持原契約。

## 檢查與獨立審查

- 修改前 baseline：198 tests PASS（本次工具輸出，18:34）。
- 最終 `npm test -- --reporter=dot`：**214/214、13 files PASS**，見 `logs/tests-final.txt`。
- 最終 `npm run build`：**tsc＋Vite 三入口 build PASS**，見 `logs/build-final.txt`。
- 初版新增測試13/15通過；2項錯誤地假定「miss會跳過crit draw」之後的總命中數必然嚴格單調。修復1改成兩路共同前綴的第9次 roll8608／13482ms 邊界，保留失敗記錄 `logs/six-stat-first.txt`，產品演算法未為迎合測試改動。
- 獨立 `sixstat_review`（architecture_reviewer，唯讀）先接受架構，後完成全候選與最終增補 review，**ACCEPT，無阻斷問題**。代理核對實際 source／hashes 和測試紀錄，未自行重跑測試。
- Reviewer唯一P3：原新LOSfixture先被range擋住。已改成3m內跨柱角，斷言確切 `line-of-sight` 和 RNG0；另補新模式30／60／144Hz全快照等價與pause檢查。16項接合 tests PASS。

## 可見 Chrome 實玩

使用既有 Chrome browser3、tab1345573774、`http://127.0.0.1:5186/combat.html`；原生 click／pressKey／有限按住輸入。圖片為 viewport 約1399×802，不修改 viewport，不使用 DEV 傳送／回血／強制狀態。

| 情境 | 實際觀察 | 狀態 |
|---|---|---|
| STR40合法模板套用 |135/139點，破擊220傷害／戰意800；普攻110，定期實際扣敵方HP | PASS（工具AX transcript＋combat截圖／觀察） |
| 防禦／夥伴 | guard顯示50%；命中50；夥伴下令後戰意900與打斷CD | PASS（AX transcript、str/combat observations） |
| 手動打斷 |對手可見寒冰讀條中按2，戰意800→700、寒冰鎖4.0秒、打斷CD10.0秒 | PASS（工具AX transcript＋interrupt.jpg） |
| DEX40法師 |總DEX42、寒冰1.915s、火焰1.436s；按1/X/1有取消及重開讀條，法力未在取消時扣 | PASS（AX transcript、dex-cast觀察） |
| 移動／視線 |S有限按住移動取消；柱側位置24.0,17.4m，按1顯示「柱子遮擋視線，換個角度」 | PASS（movement/los observations） |
| 戰內配點鎖定 |running及paused時job、preset、六input及套用button disabled；核心另有拒絕測試 | PASS |
| AGI／VIT／INT／LUK受控模板 |確定性實際世界測試已驗，但未完成四組Chrome比較 | NOT_RUN |
| 最終版Console讀取 |頁籤中斷前未執行，不能以無可見錯誤代替 | NOT_RUN |
| 真實聲音輸出 |使用者回覆「目前無法確認」，沒有電腦音訊擷取 | UNVERIFIED |

AX檔為工具原樣回傳的差異樹，不能把未列出的欄位當成空值。部分完整數值只在對話工具輸出，報告如實標示；未從遊戲內部狀態冒充玩家觀察。

效能分開：早期active畫面回呼9–12FPS，p95最高1000ms，頁面工作約1–2ms；普通 `Page.bringToFront` 成功後可見60.0FPS／p95 16.8ms／處理0.7ms／180樣本。後者只支持該段observed sample，不能證明低FPS根因或整體效能通過。該段還出現未由本代理已記錄動作涵蓋的移動／兩次施法，後來36s死亡，視為非受控觀察，**不當作受控情境成功**。最後程式增補讓每局重置效能樣本並列visibility/focus；這個最後診斷增補尚未完成Chrome驗證。歷史低FPS紀錄不刪、不改為PASS。

## 中斷與恢復額度

前次Chrome問題預算3、已用3。本次正常輸入可用；之後 `getAXState` 回報 tab不屬於session，唯讀listTabs確認原頁已不存在，未猜測是誰關閉。使用者明確再追加1輪，總額4。追加開新Chrome頁呼叫因 `Capability is not available: visibility` 未取得頁籤；錯誤來自不支援的visibility選項，不能當作遊戲程式失敗。遵照「失敗即停止恢復」，已用4、剩0，未再開頁／換工具／重啟服務。

另一個限定DOM觀測 `ownerDocument.hasFocus()` 被readonly DOM API回報非函式，非產品錯誤，也未改用長時間Runtime.evaluate。可見focus／visibility診斷已改在本頁正常程式中呈現，仍待最終runtime補驗。

## 保全、清理與恢復條件

- 新source／測試／文件及本輪QA檔案綁定 `manifest.json`；前輪current_task bytes保存在 `inputs/current-task-before.md`，舊QA不改寫。
- main `AGENTS.md` SHA256 `606C36CA9D446969E5245A7F26F7C740747B2FA63A730FF04D1403DE215C5139`、`交接.html` `846C72533CC81EA3D505FE737F60DD3696A912ED123A141CC43460491986918A` 與前輪一致；共享依賴未改。
- 本次沒有新建subagent worktree，reviewer唯讀。主控worktree仍含必要未提交實作及前輪候選，未合併、仍需交付，故保留。負責人：主控；待正式交付並完成保全條件再依授權清理，不刪未知檔案。
- 恢復條件：可操作Chrome頁及新的明確恢復額度／使用者接手開頁後可用控制，補四模板、最終Console與受控效能；實際音效需可聽證據。沒有這些證據不宣稱本次完整實玩驗收PASS。正式獎勵／保存繼續排除。
