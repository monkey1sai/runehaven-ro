# WotLK PvP 戰鬥基底第一階段

使用者於 2026-10-19 授權確認 REA 工具與來源，從 AzerothCore 3.3.5a 的 PvP 開始復刻，優先建立控制遞減、打斷、冷卻與攻防技能交換。此階段交付可獨立測試的 TypeScript 規則核心、合成技能資料及共用核心的本機雙方操作頁。

原有 RO 遊戲入口、成長公式與資料維持原路徑。PvP 核心不讀取 RO 的 DEX／ASPD；正式素質映射、完整職業、世界與網路對戰另外驗證。

## 來源及證據

- 程式快照：`monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`。固定檔案 Git blob 與行片段 SHA256 在 `tools/azerothcore/source-lock.json`。
- `npm run check:pvp-source -- --fetch` 下載公開固定快照，核對完整 Git blob，再核對含起訖行、LF 換行及最終換行的片段 SHA256；離線執行不帶 `--fetch`。重用既有 rAthena 來源路徑和 SHA256 驗證 helper，不修改該 helper。
- `docs/qa/rea-readiness.json` 記錄 CLI 6.4.0 可執行，但本 session 的 MCP 註冊及 Ghidra／IDA 未就緒。沒有選定原生 AzerothCore 執行檔，也沒有原作 runtime 證據；本階段是來源規則的有界重建。
- DBC、DB 修正及有效配置未取得完整版本包。`src/data/pvp/lab.ts` 全部數值及名稱為 synthetic fixture，不宣稱是完整 WoW 職業或具名技能數據。

## 來源語意與本作映射

| 項目 | 來源可證語意 | 第一階段實作邊界 |
| --- | --- | --- |
| 控制遞減 | 適用的普通 DR 組依序全長、半長、四分之一、免疫；整數截斷 | 只處理明示配置的玩家控制組；不含 taunt、NONE／LIMITONLY、實際 spell 分組及 PvP duration cap |
| 重置及重疊 | 最後同組 aura 移除才開始計時，嚴格超過 15000ms 重置 | 每個目標／群組獨立保存 level、activeCount 和可空的移除時間；t=0 是合法時間 |
| aura 生命週期 | 套用、移除影響 active count；DR 在 hit 時推進 | 同一來源／技能刷新先移除舊 aura；自然到期、解控、死亡走同一移除路徑；零時間命中推進階數但不註冊 aura |
| 打斷 | 正在讀條且符合 silence prevention、可打斷旗標才中止；鎖被打斷技能的學派 | 支援 generic 讀條；channel 明確不支援。沒有讀條的假唱目標不會被憑空鎖學派，但攻擊者仍付技能本身成本與冷卻 |
| 學派鎖定 | 玩家對相交且受 silence prevention 的技能限制，不能縮短較長既有冷卻 | 獨立 school-lock map，技能任一 school 相交時檢查；不模擬 NPC、event-start 或已學技能表例外 |
| 冷卻與資源 | prepare 的 GCD 與成功 cast 流程的自身／category cooldown 分開；取消 PREPARING 可撤 GCD | GCD 使用已求得的有效 fixture 毫秒值；成本及個人／共用冷卻於 launch 重查成功後結算；取消只撤目前 cast 擁有的 GCD |
| 攻防交換 | 本階段沒有移植完整原作傷害管線 | 合成基礎傷害乘攻擊／防禦修正，命中時讀取有效 buff，依效果陣列順序計算，四捨五入傷害；明示為原創 adapter |

每個技能最多接受一個 control effect，仍可與 damage 等其他效果並存；多 aura spell、完整控制／免疫與驅散分類留待另立資料契約。此限制避免把同一 hit 的 DR 錯誤累加多次。

## 確定性時間與行動

引擎只接受單調、不含小數且安全範圍內的整數毫秒，由呼叫者以 `advanceTo` 推進。沒有隱藏時鐘或亂數。同一時間先移除到期 aura，再按 actor 定義順序結算已完成的 cast，最後接受該刻外部指令。因此完成時間點才送來的打斷已太晚；這是本作明示的排序，不能推稱是原作網路封包的精確處理順序。

施法先驗 actor／target 存活、控制、學派鎖定、獨立與共用冷卻、資源、讀條互斥及 GCD。launch 再查成本與目標，拒絕時不扣成本或開個人冷卻。僅明確標記的瞬發且 off-GCD 技能能於讀條中使用。此互斥 adapter 不代表所有 WoW 法術的屬性例外。

| 行動結果 | 資源 | GCD | 個人／category 冷卻 | 證據層級 |
| --- | --- | --- | --- | --- |
| 成功 prepare，讀條未完成 | 尚不扣除 | prepare 時開始 | 尚不開始 | 依來源生命週期映射；有效毫秒與成本由 fixture 提供 |
| 成功 launch／瞬發 | 扣除一次 | 保留 prepare 所開 GCD；off-GCD 值為零 | launch 時開始 | 依來源生命週期映射；category 配置為合成資料 |
| 自行取消 PREPARING | 不扣除 | 只撤銷該 cast 擁有的 GCD | 不開始 | 來源 CancelGlobalCooldown 加上本作 ownership token |
| 被有效打斷 | 被打斷者不扣尚未 launch 的成本；打斷者照常付費 | 只撤銷被打斷 cast 擁有的 GCD | 被打斷技能不開；打斷技能正常開始 | PREPARING cancel 與本作 ownership token；學派鎖定依來源 eligibility 映射 |
| 空斷／假唱後打斷 | 打斷者照常付費 | 打斷技能依配置 | 打斷技能正常開始；沒有學派鎖 | 來源打斷效果的 eligibility 加上合成技能配置 |
| prepare 前無效目標／其他拒絕 | 不扣除 | 不開始 | 不開始 | 本作驗證契約 |
| 讀條完成時目標已無效 | 不扣除 | 已開 GCD 不回溯 | 不開始 | 本作 launch 重查契約 |

正在讀條時重送一般 cast 指令會拒絕，不產生第二次消耗或效果。傳輸層 command ID 的去重尚未實作；允許的 off-GCD 技能仍依自身冷卻與資格判定，不能把相同 payload 一概視為重播封包。

驗證頁以 `PvpFrameClock` 將 rAF 小數毫秒累積成整數，保留不足一毫秒的餘額。暫停清除 wall-clock 起點，重置同時清餘額；每幀最多推進 100ms，長時間停頓不補算戰鬥。這是頁面呈現策略，核心的可重播性仍以有序整數時間指令為準。

受控制時普通技能拒絕；解控需透過具資格且付正常冷卻的技能。沒有任意清除敵方狀態的公開指令。死亡取消讀條並移除 aura；雙方頁在一方死亡時轉為結束、停用操作並暫停，重置建立全新引擎。這個雙方終局屬驗證頁，核心本身可承載多 actor，未定義完整 arena／world match 管理。

快照深複製，外部讀取或更動 snapshot 不能改寫核心。相同初始資料及有序指令以不同時間分段推進，狀態與事件必須相同。網路指令驗證、去重、同步與持久存檔未在此階段實作。

## 獨立預期值與驗收

`tests/unit/pvpCore.test.ts` 以獨立常數核對全長／半長／四分之一、14999／15000／15001ms、重疊及解控、奇數時長截斷、零時長、假唱、學派交集、不同冷卻、消耗、攻防乘算、死亡、同刻排序、分段等價與快照隔離。來源下載工具另測 Git blob、片段 SHA256、路徑、版本與行範圍驗證。

可見頁 `/pvp.html` 直接使用相同引擎。兩方可由按鈕及鍵盤操作；可觀察生命、資源、讀條、控制／DR、學派鎖定、冷卻與事件時間線，並支援時間暫停／步進／重置及失焦暫停。

必要操作情境：一方讀條、另一方打斷；取消假唱後對手空斷；控制後解控；爆發與防禦改變實際傷害；同組控制與 DR 邊界；結束後重置。核心測試與 build 不代替可見操作，AudioContext 也不代替人耳聽感。

## 後續資料與能力缺口

未涵蓋 channel、移動／距離／視線、彈道、完整韌性／護甲／抗性、普攻時鐘、受傷破控、完整 spell-family category／haste 例外、DBC rank 與職業配裝、多玩家網路及原作手感。擴充時先補來源與資料契約，再加入獨立測例，不能把合成數值升格為原作數值。
