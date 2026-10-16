# Pre-Renewal 校準契約

本次範圍來自使用者 2026-10-16 委託，參考 `D:\rathena-ref` 實際 source/database。rAthena 是開源模擬器，並非 Gravity 官方伺服器原始碼。本次只對現有底座與指定差異提供一致性證據，不宣稱全部戰鬥、物品、AI 與技能完整移植。

- ETL 沿用 `js-yaml`，按基底與 pre-re 覆寫順序讀取，輸出 runtime 靜態 TypeScript；遊戲不依賴 D 槽來源路徑。
- 屬性為四個完整 10×10 表，保留 0 與負倍率；不得以等級插值替代查表。
- 魔物 server 數值與 Canvas 美術/像素配置、單機掉落設定分開。保留現有 ID 與 UI 外觀，server 數值取生成資料。
- 職業 BonusStats 依實際 job level 累加；BaseHp/BaseSp 取資料表，避免 Job Lv10 拿滿一轉加成或自創線性 HP。
- HIT = BaseLv + DEX；FLEE = BaseLv + AGI；玩家基礎 Def2 = VIT。暴擊/完全迴避的內部精度依 source 核對，UI 可另格式化。
- 指定技能的倍率與分段、消耗共用函數，避免 hotkey 顯示、施放檢查和實際扣款各自計算。
- 手推車攻擊提供真實重量參數；沒有手推車庫存系統時，以明示沙盒重量設定供玩家調整，不暗設滿載。
- 原始魔物強度可能讓低等角色無法挑戰 MVP。先使用既有升級與裝備沙盒驗證，不修改原始資料迎合單機難度。

驗收分 source/ETL、公式測試、build、可見操作、音效與效能；每一項僅依其實際證據回報。
