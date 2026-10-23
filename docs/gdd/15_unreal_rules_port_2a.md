# Unreal 規則移植 2A：Profile 與技能基線

來源：使用者要求完成滑鼠操作後進入下一切片，以及已確認 Unreal 設計第 8 節第 2 步。控制候選通過編譯、3/3 引擎回歸及獨立程式審查後開始。本子切片完成可獨立驗證的規則資料基礎；完整時序核心標為 2B，不以 2A 冒稱戰鬥已接入。

## 範圍

移植 `freezeProfile` 的兩職 Base20／Job10 裸裝合法六素質、139 點預算、完整裸裝 derived、ledger、PvP quantities、sixTraits，以及 `duelKit` 的全部技能資料。數值來源保持 TS 及其固定 rAthena 產物；C++ 自行計算結果，不讀 fixtures 的 expected 欄位。輸出保持舊 v1，包括原技能名稱，v2 招架與戰鬥 HUD 命名於後續適配。

固定來源完整檔案 SHA256 與匯出工具；匯出為版本化 JSON 目錄，再匯入 UE Data Asset。Data Asset 是生成物，不另手填第二張數值表。載入時驗證版本、欄位與值域；失敗回傳明確錯誤，不能退回預設成功。此階段無戰中熱載入。

Profile 輸入只允許 `{job,stats}` 與精確六個 key；兩個職業、整數 1–99、總花費不超預算。RO 導出與原創 PvP 映射分開欄位；不帶裝備／卡片／buff。Actor ID 仍遵循原來源格式，技能 ID 使用 `rh:duel/v1/`。

## 驗證

- TS 原函式產生固定預期，含兩職六個135點模板、混合合法配點、預算邊界及非法輸入；資料表含從指定版本取出的職業基礎 HP／SP、Job10 bonus 與裸手 delay。
- C++ 在 UE 執行計算，逐欄比對完整 profile、traits、資源上限、技能。測試不是直接將 JSON expected 回傳。
- 匯出可重現、來源 hash 固定、資料版本及 malformed 輸入拒絕測試；必要 TS 回歸與 UE build／automation 通過。
- 獨立唯讀審查公式、資料界線與對照測試。

2026-10-22 獨立架構預審 ACCEPT：要求完整來源／下游依賴保全、工廠核發的不可變 profile、兩職含普攻9／10技能全部metadata/effects、JS double運算順序與取整點、139合法／最小超額與成本階梯案例。這些納入本子切片驗收，不由通過profile比對推定時序核心完成。

## 後續

2B 轉寫精確 ms 時鐘、事件、資源、GCD／CD、DR／解控、打斷／學派鎖與攻防倍率，另做完整事件／快照 parity。其後再接選敵、場景戰鬥、新 v2 攻擊表與三種 AI。本子切片不改玩家操作，不接正式獎勵、保存或網路模型。
