# WotLK PvP 基底第一階段驗證

日期：2026-10-19。範圍來源：使用者要求確認 REA 工具與來源，建立控制遞減、打斷、冷卻及攻防技能交換。交付是固定 AzerothCore 來源語意的有界 TypeScript 重建，加上共用核心的本機雙方操作場。

## 版本與保全

- Base：`82b1644f081dd23d993139a12084dfb1487d86f7`，App managed worktree：`C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame`，detached HEAD；未 stage／commit／push／PR／merge／deploy。
- 原 `D:/agyGame` 的 main 保留原有 `AGENTS.md` 42 行修改；最終唯讀核對仍只有這項變更。
- 來源：`monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`。`tools/azerothcore/source-lock.json` 固定完整 Git blob SHA1 及含行號區間的 SHA256。授權副本與歸屬見 `tools/azerothcore/LICENSE.azerothcore`、`THIRD_PARTY_NOTICES.md`。
- `pvp-product-manifest.json` 固定本次產品／規則／測試檔案 SHA256；文件與證據不是執行中的原作版本。未提交檔仍屬此 managed worktree。

## 工具與來源

| 項目 | 結果 | 意義 |
| --- | --- | --- |
| REA CLI 6.4.0 version/help | PASS | task-local npx cache 可執行 |
| REA doctor | FAIL | 診斷完成，但 Codex MCP 註冊及 Ghidra／IDA providers 未就緒 |
| 原生 REA／原作 runtime | NOT_RUN | 未選定原生 artifact，未執行原生分析 |
| 固定來源核對 | PASS | 6 個完整 Git blobs、8 個規則片段通過雙層雜湊 |

原始 doctor 僅存在忽略的 `.local/rea-check/`，不公開完整環境診斷；可交付的去敏摘要為 `rea-readiness.json`。本次未執行 setup、全域配置或分析引擎安裝。

## 確定性檢查

| 命令 | 結果 |
| --- | --- |
| `npm test -- --maxWorkers=2` | PASS，5 files／65 tests：既有 RO 25、PvP core 34、frame clock 4、實際 UI 接線 2 |
| `npm run test:tools` | PASS，8 tests |
| `npm run check:pvp-source` | PASS，6 Git blobs／8 SHA256 spans |
| `npm run build` | PASS，TypeScript noEmit、Vite 多入口 `dist/index.html` 與 `dist/pvp.html` |
| `git diff --check` | PASS |

針對來源契約測試 DR 100%／50%／25%／免疫、14999／15000／15001ms、最後 aura 移除與重疊、奇數時長截斷與零時長、打斷資格／學派交集、個人與 category 冷卻、prepare／launch 成本、命中時攻防、死亡、同刻排序、分段等價及 snapshot 隔離。單元測試用獨立常數，不以實作結果生成期待值。

## 獨立審查與修復

唯讀 `architecture_reviewer` 首輪 reject，發現兩項實際可重現問題。P1：rAF 小數毫秒傳入整數核心會拋錯；P2：普通物件繼承鍵可使三種冷卻 map 變成 NaN。

- P1：4 項 RED → 4 項 GREEN；新增保留餘數的整數 frame clock，600 個 60Hz 小數幀正確累積 10000ms，覆蓋 pause／resume／reset 及 100ms cap。可見 Chrome 亦先重現原 `Invalid time`，重載修正後可持續推進及暫停。
- P2：3 項 RED → 33 項 core GREEN；改無原型 map，核對 `toString`／`valueOf` 在個人冷卻、category、school lock 的阻擋及到期，同時維持 snapshot 隔離。
- 重審：reviewer 獨立執行型別檢查及記憶體內實際核心 trace，核對上述邊界及 UI 接線，兩項關閉，結論 accept。完整 suite／build 由主控執行；reviewer 沒有宣稱獨立重跑全部 suite 或瀏覽器。
- GDD 被打斷時 GCD 的文字曾與程式不符，已依實際 cancel ownership 路徑更正並由 reviewer 讀回。產品未為迎合文件更改。

另份協調固定快照審查 `ro-foundation-pvp-diff-review.md` 發現 R01：rAF 死亡發生在 40ms render 節流間隔內時，存活者仍可能施放 self 技能；R02 是上述已更正 GDD 矛盾。本輪處理如下：

- R01 首輪 RED 2／2 → GREEN 2／2。測試直接 import 真正 `pvp-lab.ts`／core／fixture，使用 DOM/rAF stub，核對非 render 幀死亡後按鈕先行與鍵盤先行皆不能新增事件、CD 或 aura；終局立即呈現及暫停，後續幀不推進，reset 後兩種輸入恢復。`syncDuelEnd()` 在每次 advance 後即時檢查，與 40ms 畫面節流分開；共用 `act()` 入口再查一次。
- R02 新增獨立預期：t=100 打斷 frost，原成本 40 不扣，frost 鎖至 5100；holy 當刻成功扣 15、傷害 70、新 GCD 至 1600，再次 holy 拒絕，frost 仍鎖，原 bolt 不會遲到命中。
- 原唯讀 reviewer 對新版本再作實際 UI 模組記憶體探針及型別檢查，R01／R02 均關閉、accept。主控重跑最終 65 tests 與雙入口 build PASS。來源工具與 lock 未變，其先前通過的 8 tests／6 blobs／8 spans 以最終 manifest 同一 SHA256 綁定。

協調端另一個 session `01a143a4-8144-7950-9e6b-eca662f32f54` 於 13:14 的有界覆核也已完成，結論 `accept_bounded_r01_r02`，兩項 CLOSED。其獨立核對最終 manifest `13bfe4dd…b99b29be`、19 檔 bytes／SHA256 與 patch，實際 UI 記憶體探針的兩種輸入順序／reset、跨學派 GCD、四產品模組 strict noEmit，以及 Unit／Spell 兩個固定完整 Git blobs 均 PASS。該 session 親讀作者最終 QA／截圖／命令輸出，沒有宣稱重跑完整 suite 或重開 Chrome，也沒有認證模型符合性。完整歷史與覆核在 `D:/agyGame/.local/coordinator/board/reviews/ro-foundation-pvp-diff-review.md`，不得以此有界接受外推完整遊戲或治理通過。

路由 ledger：`pvp-before-delivery-20261019` 為單一合格候選，沒有呼叫外部 provider。`observe` 證實 parent／child／role 匹配，但 requested `gpt-6-astra/high` 與 native `gpt-6.1-sol/high` 不符，selection conformance 明列 FAIL；不宣稱指定模型已生效。獨立性、實際審查發現及修復證據仍保留。第一次 `outcome` 已記 completed、caller-validated review PASS、rework_count=1；R01 後續修復後嘗試更新為 2，工具以 `missing decision or duplicate outcome` 回 HELD，沒有改寫 ledger。實際兩輪修復以本報告及 JSON 補充，不能把 ledger 的 1 當最終返工統計。沒有 token／成本量測，也不宣稱節省。未為此修改全域配置或反覆抽選模型。

## 可見 Chrome 操作

使用協調排程 `pvp-lab-runtime-01`，僅本任務 Chrome tab 與 Vite `http://127.0.0.1:5187/pvp.html`，不碰 5173 或其他頁面。所有狀態由真實按鈕／鍵盤觸發，讀取 DOM／AX 與畫面；未注入模擬狀態或呼叫核心繞過 UI。

| 實際操作 | 可見結果 |
| --- | --- |
| Q 開始讀條 → 取消 → 對手打斷 | 取消成功，資源維持 1000，空斷事件，沒有學派鎖 |
| 讀條 → 對手打斷 → 再試秘法／物理打擊 | arcane 鎖 5 秒，秘法被拒絕；物理打擊仍造成 120 傷害 |
| 震擊 → 對手普通施法 → 解控徽記 | 普通施法因控制拒絕；解控移除 aura，DR 層級 1／生效 0 保留 |
| 連續四次迷惑術，步進完成 | 依序 8000／4000／2000ms／免疫；免疫不刷新既有尚未到期 aura |
| 打擊 → 重擊 | 第二個技能以 category 冷卻拒絕，沒有第二筆傷害 |
| 普通秘法彈 | 2 秒完成，傷害 200，資源 950，對手生命 1800 |
| 爆發 ×1.5 ＋對手防禦 ×0.5 → 秘法彈 | 傷害 150，資源 950，對手生命 1850，效果剩餘時間可見 |
| 十次普通秘法彈 | t=20 秒對手生命 0，Sentinel 獲勝，技能及時間操作 disabled |
| 終局後重置 | t=0，雙方 2000 生命／1000 資源，無 cast／aura／DR／鎖定，事件清空，可再次播放 |
| 開始／暫停／重開 | 修正後觀察 0→0.9 秒及重置後 0→0.8 秒；可暫停，未再出現 Invalid time |
| 音效開關與技能 | 開關可操作，未擷取到警告／錯誤；未驗證人耳聽感 |
| 原入口 `/` | Canvas 與六大素質／裝備介面可見，Console 無擷取到警告／錯誤；僅 smoke，未重驗原遊戲全流程 |

最後擷取的 Console warn/error 為空。原錯誤時間為 `2026-10-19T04:53:52.368Z`，發生於修正前；不得將它從失敗歷史抹除。`pvp-runtime-observations.json` 保留後段 DOM 觀察；較早 DR／假唱等逐步輸出存在本 chat 工具紀錄，以上為其人工整理。`pvp-exchange.png` 保存兩方完整可見的 150 傷害後畫面，`ro-entry-smoke.png` 保存原入口。完整頁 CDP 截圖逾時，僅將可見視窗截圖列證據，沒有冒稱全頁截圖成功。一次較長 UI 動作批次逾時後，先讀實際 t=18／剩餘 200HP／正在讀條，再完成剩餘步進；沒有重新執行整批或重複計傷。

R01 最終版本獲協調延長後另開自己的 Chrome tab，以九次步進普通 bolt 將對手降至 200HP，再用即時播放完成最後命中。先觀察到 t=19 秒仍在讀條，待畫面明確顯示勝利後才測終局輸入；t=20.1 秒終局，按 S 後可見狀態／時間線完全不變，guard 與時間控制均 disabled。reset 後按鈕 guard 與鍵盤 A/burst 均恢復；最後再核對 150 傷害、對手 1850HP。最終 Console warn/error 為空。精確的死亡幀到下一個 rAF 前窗口由真 UI 接線單測及獨立探針證明，沒有以正常瀏覽器操作冒稱捕捉該微小窗口。

畫面及後段原始觀察位於 `docs/qa/pvp-runtime/`；最終新增 `pvp-r01-runtime.json`、`pvp-r01-ended.png`、`pvp-exchange-final.png`。兩次本任務 Vite（PID 43404，後為 53168）均以所屬終端正常停止；最後核對 5187 listener=0、原 PID 不存在。兩個自己的 Chrome tabs 均已關閉，其他頁面／5173 未操作。重新試玩請於本 worktree 執行 `npm run dev -- --host 127.0.0.1 --port 5187 --strictPort`，再開啟 `/pvp.html`；共用資源仍依協調排程。

## 邊界及後續

全部職業／技能的 DBC、DB/config 固定版本包仍缺；本次技能名稱、傷害、成本、冷卻及修正值是 synthetic fixture。channel、移動／距離／LOS、受傷破控、完整韌性／抗性／護甲、網路同步、原作 PvP 手感、60fps 與人耳聽感均 NOT_RUN。攻防乘算及同 timestamp 排序是明示的本作 adapter。

第一階段可作為後續擴充與回歸驗證基礎。下一步應先補固定 DBC／職業技能及完整 DR 分組映射，再擴充 channel／破控／位置資格；RO 成長映射、天堂經濟與 AI runtime 仍屬後續階段。本次未把這些納入完成宣稱。
