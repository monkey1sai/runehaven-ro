# 六素質 Chrome 補驗 — 2026-10-21

結果：四模板的本輪有界功能操作已取得證據，Console 讀回無 error／warn；效能 **FAIL**，整體實玩驗收 **HELD**。已停止恢復，沒有修改遊戲程式或接入正式獎勵／保存。

## 授權、版本與方法

- 使用者明確追加一輪，要求移除不支援的 visibility 參數，補 AGI／VIT／INT／LUK、Console、效能；失敗保全並停止恢復。
- 單一 writer worktree：`D:/agyGame/.worktrees/combat-greybox-20261021`；branch `codex/combat-greybox-20261021`，base/HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`，候選仍未提交。
- 沿用 Chrome browser 3；`createBrowserTab('3','http://127.0.0.1:5186/combat.html',{sessionName:'⚔️ 六素質驗收補完'})` 成功，未傳 visibility／visible。新 tab `1345573796` 已標記 deliverable，最後暫停於 LUK 10.4 秒。
- 恢復總額 **5／已用5／剩0**。本輪開頁成功後使用同頁正常選單、開始／暫停、鍵盤 T／1／C 及捲動。沒有 reset、再開 target、重啟服務、Page.bringToFront、模擬 focus、時間／狀態注入或其他恢復。
- 每次開始前套用同成本135點模板（Lv20／Job10、裸裝、固定seed1），各局都先核對ready值。AGI／VIT劍士只開T普攻；INT法師只按1寒冰；LUK劍士開T，先保存普通命中，再於6.1秒用C合法夥伴打斷，9.0秒觀察到暴擊，10.4秒暫停。LUK沒有重開或改種子。
- AX完整快照保留HUD與模板；事件列表在部分AX未展開，故另保存畫面已捲到事件區後的DOM innerText與原始截圖。所有本輪UI操作均由主控完成；獨審不冒稱親自操作。

## 可見功能結果

| 項目 | 本輪實際觀察 | 判定與邊界 |
|---|---|---|
| AGI | base AGI40套用後總AGI40、HP2445、普攻1458ms；T後4.4／5.8秒普攻各99傷害，對手HP降至1961；RNG14 | 有界普攻操作PASS；精確毫秒排程由既有整合測試補證，UI時間只顯示0.1秒。本段未見閃避，不能當作瀏覽器閃避率／勝率驗證 |
| VIT | base VIT40→總VIT41、HP2568、物防3.40%；同對手普通命中98，對照AGI低VIT局101；寒冰210；普攻1498ms | 生命／實際減傷操作PASS。與AGI局總生命差123；單次傷害比較，不比較不等時長的總受傷量 |
| INT | base INT40→總INT41、法力16466、魔法229、魔防3.40%；按1完成1.991秒寒冰，對手2357→2133（224傷害），法力16466→16266；對手寒冰207 | 魔法／法力實際操作PASS；不是全技能或長期平衡驗證 |
| LUK | base LUK40、對敵普攻暴擊14.1%；普通命中101，9.0秒事件「你普攻暴擊！」及152傷害；最終玩家HP1625、對手HP1700、RNG24 | 暴擊實際結算PASS；一個固定種子樣本不證明長期頻率，C夥伴行動明示保留 |
| Console | `tab.dev.logs({levels:['error','warn'],limit:100})` 中段與最終均為 `[]` | 本tab可擷取的Console error／warn為0；沒有清除log，不宣稱擷取器外的訊息也已證明不存在 |

主要定位：`observations/*-ready.txt`、`agi-paused.txt`、`vit-paused.txt`、`int-cast.txt`、`int-paused.txt`、`luk-final.txt`，以及各 `*-events-visible.txt`、`luk-critical-events.txt`。`screenshots/final-critical-log.jpg` 同時可見暴擊152與失敗效能；`final-luk-performance.jpg` 是上半部角色HUD，檔名不代表它顯示效能欄。

## 效能結果與停止條件

本頁既有診斷取running時rAF間隔，逐局reset，最近最多180筆；暫停後保留最後樣本。三局早期60FPS與LUK低FPS都是這個候選、同一tab的觀察，全部保留。

| 情境 | 模擬時間 | 樣本 | FPS | p95間隔 | 本頁處理均值 | 顯示狀態 |
|---|---:|---:|---:|---:|---:|---|
| AGI 暫停前最後窗口 | 6.4s | 180 | 60.0 | 16.8ms | 0.4ms | visible / focused |
| VIT 暫停前最後窗口 | 5.8s | 180 | 60.0 | 16.8ms | 0.5ms | visible / focused |
| INT 暫停前最後窗口 | 5.4s | 180 | 60.0 | 16.8ms | 0.6ms | visible / focused |
| LUK 第一段 | 2.0s | 51 | 9.3 | 999.9ms | 0.9ms | visible / focused |
| LUK 第二段 | 6.0s | 145 | 7.8 | 1000.0ms | 0.9ms | visible / focused |
| LUK 最終窗口 | 10.4s | 180 | 7.4 | 1000.1ms | 1.1ms | visible / focused |

效能未達60FPS。`visible / focused` 是頁面API當下值，不證明OS遮擋狀態、compositor／GPU或Chrome排程正常；處理均值僅包住本頁session.frame＋update，不代表整個呈現成本。沒有trace／獨立隔離，根因 **UNVERIFIED**，不能歸因LUK演算法、主機或Chrome。遇低FPS後只完成同候選合法功能操作與證據讀回，沒有修正或新恢復。瀏覽器恢復預算耗盡，後續修復／恢復HELD。

## 證據保全與審查

- 本輪之前已核對前輪manifest37檔零漂移。現在其 `docs/current_task.md` 歷史hash對應本目錄 `inputs/current-task-before.md`；其餘按原位置核對。原README、manifest、失敗與音效證據不改。
- 前輪214 tests／13files及build PASS、獨立程式ACCEPT沿用已綁定未變候選，這次沒有重跑或冒稱新跑。新metadata核對結果在 `verification.json`；新證據與候選hash列於 `manifest.json`。
- 本輪只新增此QA目錄並更新任務入口，未改source/tests/package/lock、main既有AGENTS.md／交接.html或共享依賴。沒有stage／commit／外部寫入。
- 獨立唯讀QA審查另見 `review.md`。整體產品仍HELD；實際可聽音效沿用使用者「目前無法確認」，維持UNVERIFIED；正式獎勵、保存及多人對戰未接入。
- worktree含未提交候選及必要證據，尚未合併，故保留；主控負責後續。恢復條件是新的明確診斷／修復範圍與Chrome額度，或使用者接手提供實機證據。本輪不再追加恢復。
