# Meng To 生活職能技能研究

取證版本為 MengTo/Skills `2f8cb46167bec49ee3c4a6ca37972fc065b6b47e`。已讀三套技能各自的 SKILL.md、LICENSE、agents/openai.yaml、範例程式及原始測試。作者 Meng To，2026，MIT。共用庫匯入應連同原著作權與授權聲明、來源和本地變更紀錄一起保存。Runehaven 的魚種、數值、角色存檔及 Babylon.js 素材由遊戲專案管理。[上游固定版本](https://github.com/MengTo/Skills/tree/2f8cb46167bec49ee3c4a6ca37972fc065b6b47e/agent-skills/game-development)

| 技能 | 範例實際執行的規則 | Runehaven 要補的部分 |
|---|---|---|
| [build-game-fishing](https://github.com/MengTo/Skills/tree/2f8cb46167bec49ee3c4a6ca37972fc065b6b47e/agent-skills/game-development/build-game-fishing) | `hook` 按魚群 ID、季節與釣竿檢查可用性，以遞增 serial 記錄期限。`reel` 驗 serial 及是否逾期，`settle` 才按保留／放生／送料理處置。以有效遊玩秒數推進，三竿窗口範例為 9／11／13 秒 | 玩家走近、拋線、看見咬鉤、收竿和取消必須接真實場景。魚種與竿的差異用五職正常距離和手機輸入重新調校。滿包時要能保留待決魚或放生 |
| [build-game-cooking](https://github.com/MengTo/Skills/tree/2f8cb46167bec49ee3c4a6ca37972fc065b6b47e/agent-skills/game-development/build-game-cooking) | `start` 驗設施、火力時段和所有材料，在同一回傳狀態扣料並建立批次。`serve` 驗批次和剩餘份量，食用後寫有效期限。`work` 只計料理有效期與工作區間的交集 | 需定食譜解鎖、扣料後的取消／退款策略、成品保存、重開及跨分頁交易。第一版增益先用於生活職能，普通副本不以料理作門檻 |
| [build-game-farming](https://github.com/MengTo/Skills/tree/2f8cb46167bec49ee3c4a6ca37972fc065b6b47e/agent-skills/game-development/build-game-farming) | 每地塊有 revision，未採完的地塊不能重播。澆水只加快之後的進度；每個成熟格子以 revision、格號及剩餘空間決定能否採收。`nextPickDay` 算可收穫的季節日期 | 需把土地、種子、季節、作物階段、果樹採後週期與角色材料交易接入同一模擬時鐘。採後寫入須可抵抗重送、重開與兩分頁競寫 |

範例之間有具體斷點。釣魚的「送料理」把魚物件放入單格 `kitchen`，烹飪則從 `pantry.fish` 扣數量；兩者沒有交接交易。農業把採收量加進 `pantry`，空位數由呼叫者給定。在遊戲內應從同一角色交易內讀取最新背包及批次，一起驗容量、扣料、入庫與回條。現有 `fieldInventory` 僅接受既有護甲 stock 格式，遷移需保留裝備、歷史經驗及戰鬥領獎語意。[角色存檔與交易](../../src/scenes/harbor/character-profile.ts)

## 已驗證的層級

獨立使用 Node 22.22.0 跑三套原始 `node --test`，釣魚 3／3、烹飪 3／3、農業 3／3，零失敗、零略過。這些是記憶體中的範例函式，不涵蓋 IndexedDB、Babylon.js 畫面、實際操作或跨分頁。現行 P3／P4 的模型、救援、副本與 Small Magic 戰鬥體驗驗收依原順序執行。生活循環在前置階段放行後，由正常入口實玩釣魚、留魚、做菜、食用或留存，再從同角重開核對；P4 農業另驗部分採收、跨季節與重複採收。

共用技能庫匯入候選為 `4c657097b79743b444efb78687da32c611d6f44d`，獨立審查、匯入套件九項測試及技能庫 CI 均通過。等共用庫合併後，再以其正式版本和固定提交作為技能安裝來源。[共用技能庫 PR](https://github.com/monkey1sai/monkey1sai-ai-skill-library/pull/74)
