# Unreal 規則移植 2B：戰鬥時序核心

依據：使用者「接下來做第二部分」、GDD15後續項目及已批准Unreal對練設計第8節第2步。保留既有v1規則辨識轉寫錯誤；不混入新版迴避／招架或場景／AI。

## 契約

唯一狀態擁有者為純C++ `FDuelCombat`。輸入為驗證後actor／skill資料、依序command、整數ms時間、場地資格查詢結果及傷害策略；輸出為命令接受／拒絕、完整snapshot、增量events。輸入資料深複製，外部不可直接改寫HP／資源／計時器／光環。

- 起始檢查通過才發出cast-started、啟動GCD及讀條；瞬發或完成時再次驗資格，通過才扣成本、啟動個別／分類CD、cast-launched及效果。
- 取消只清除該次仍擁有的GCD；off-GCD技能不奪取token。移動／手動／控制／打斷／死亡取消保留原事件原因。
- 時間一次推進或拆分推進必須一致；精確處理期間到期事件。同刻先所有光環expiry，再依actor建立順序launch；外部指令與advance呼叫的順序由呼叫方決定，不偷改為未實作的場景20ms排程。
- 控制DR為1、1/2、1/4、免疫，正值截斷ms；最後光環移除後嚴格超過15000ms才重置。先計算本次DR再refresh；免疫不移除現有光環。多caster／exclusiveKey／activeCount與選擇性cleanse保留來源行為。
- 打斷僅命中interruptible且prevention=silence的讀條；鎖定該讀條全部school，其他school仍可使用；空斷照常付費與CD。
- 恢復只補資源、上限封頂，滿資源拒絕；攻防光環同來源同技能同kind刷新，傷害以策略amount×attack×defense最後一次JS非負round。死亡取消讀條、移除光環並阻止後續行動。
- 舊SixStatPolicy以seed=1、uint32 wrap的LCG32-v1；只有合法普攻launch取命中骰，命中後才取暴擊骰，主動傷害不取骰。套用原traits減傷；不改成v2固定兩骰。

2A profile／完整duelKit以工廠核發值接入；duel技能ID到舊six策略的映射固定白名單且綁定actor。`FDuelV1Session` 先依本次catalog、job/stats與預期actor重新核發，完整語義比對profile／traits／資源／技能，拒絕規則混用；之後檢查每次skill owner與敵我目標。底層core本身沿用來源的skill查找契約；距離／LOS、動作與目標選取由下一場景adapter負責，不能把固定查詢證據冒稱已接場景。

## 型別與錯誤界線

純規則以int64儲存毫秒，外部數值先驗有限值、非負、整數及來源 `Number.MAX_SAFE_INTEGER/4` 上限；HP／資源／傷害保持double。拒絕不合法config／command／時間／cursor；外部傷害策略回傳非法數值時記明確fault並停止續行，不能靜默結算。C++不使用UE預設禁用的例外；以結果／錯誤值表達來源throw，正規事件輸出不新增欄位。

移植介面差異明示：optional boolean若有提供必須為JSON布林，不接受JS的任意truthy/falsy值；eligibility以空字串表達無拒絕原因，呼叫方只回空字串或非空原因。非法damage policy結果或攻防乘積非有限值會鎖定fault，保留當時已發生的資源／事件供診斷，之後禁止推進；不宣稱與JS捕捉例外後任意續行相同。catalog一致性指重新計算結果相符，並非來源檔案身分簽章；只有不影響核發結果的catalog差異可共用profile。

## 驗收

固定TS來源與傳遞依賴、來源SHA256、完整副本、scenario輸入及expected。TS原類別產生每一步result／snapshot／eventsSince／RNG；C++自行執行相同操作，逐欄比較，不能回傳expected。包含資料拒絕、GCD與CD邊界、假唱空斷、換學派、launch資源或資格失敗、target binding、DR15000／15001、重疊／刷新／免疫、多效果死亡、同刻順序、資源封頂與RNG固定重播。

需UE build及2A／2B automation通過、既有相關TS baseline保持、獨立唯讀審查接受；保留失敗證據與必要修復。不修改既有2A或滑鼠規格來通過。此切片不涉及新的可見遊戲操作，因此純規則證據與既有玩家實玩缺口分列。

獨立架構預審ACCEPT（2026-10-22）：需逐次記錄eligibility呼叫參數及順序（瞬發execute+launch、到期moving預查+launch）、保留合法小數量值、分類CD／多學派鎖／零duration DR／合法prototype名稱keys、省略欄位與null、snapshot／eventsSince隔離。2A接合層必須在核心外檢查skill owner並使用精確damage白名單；外部非法策略結果造成不可繼續fault是C++明示錯誤介面，不冒充TS例外後的恢復語義。
