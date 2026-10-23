# 戰鬥灰盒：驗證與交接

## 候選與範圍
- Base / HEAD：`bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`。
- Branch：`codex/combat-greybox-20261021`；本輪變更未提交、未 push／PR／merge／deploy。
- Worktree：`D:\agyGame\.worktrees\combat-greybox-20261021`。
- 本機入口：`http://127.0.0.1:5186/combat.html`；主頁有可見連結。
- 操作範圍依 `docs/gdd/08_combat_greybox.md` 與本輪使用者授權；正式獎勵、保存、完整 C0／D01–D06 不納入。

## 工程與獨立審查
1. 隔離 `npm ci --ignore-scripts --no-audit --no-fund` 使用既有 lock（Vite 6.4.5），未更新主工作區共享依賴。沒有新增 dependency 或 lock 修改。
2. 基線 `npm test -- --maxWorkers=2`：172 tests / 10 files PASS；`npm run test:tools`：3 PASS；`npm run build` PASS。
3. 新接合後相同 Vitest：182 tests / 11 files PASS；`npm run build` PASS，輸出 `dist/index.html` 與 `dist/combat.html`。3 tools 沿用未受本輪修改影響的基線。
4. 架構 checkpoint `/root/greybox_plan_review`：ACCEPT，靜態確認空間 fixture、20ms 時間邊界與單一核心所有權；不當成實作審查。
5. 獨立 reviewer `/root/greybox_delivery_review`：ACCEPT，7 個候選檔 SHA256 MATCH；獨立重跑新增 10 tests PASS。未發現 blocking source/session issue；未冒充人類 GitHub approval。後續效能診斷明確不把 source ACCEPT 當 60 FPS PASS。
6. 新增 timeout 測試的首次生存情境假設有誤：走到左邊界仍在對手 30m 範圍，48000ms 死亡。改為合法柱後遮擋情境後 PASS；未改核心或 timeout 判定來讓測試通過。
7. 最終候選再次 `npm run build` PASS（TypeScript 無錯誤、Vite 6.4.5 產出兩個入口）；`git diff --check` PASS。未變更程式邏輯後不重複擴測。環境提供的 http-proxy／UNDICI experimental 警告保留，不當成編譯錯誤。

## 來源保全
- 主工作區 `AGENTS.md` SHA256：`606C36CA9D446969E5245A7F26F7C740747B2FA63A730FF04D1403DE215C5139`。
- 主工作區 `交接.html` SHA256：`846C72533CC81EA3D505FE737F60DD3696A912ED123A141CC43460491986918A`。
- 對照既有 `shared-dependencies-before.json`，主工作區 node_modules 的829個檔案 SHA256 全部一致；未刪除／替換共享依賴。
- `manifest.json` 記錄本次來源、截圖與文件 SHA256；候選7檔與獨立審查時一致。檔案保全不代表尚未完成的效能與音訊驗收已通過。

## 可見 Chrome 操作證據
工具為 CUA Chrome extension、Chrome 155 / Windows。使用按鈕、原生選單與實際鍵盤輸入，未以內部 API 修改生命、資源、勝敗、位置或時間。HUD 文字由獨立讀取／斷言確認；畫面截圖見本目錄。來源與截圖雜湊另列 manifest。

| 情境 | 實際觀察 | 狀態 |
|---|---|---|
| 舊入口 → 灰盒 | 點擊可見「戰鬥灰盒」連結，看到角色選擇、三位角色、同一座柱與操作說明 | PASS |
| 劍士破擊 | 按 1；怒氣 1000→800、敵人 HP 2357→2146 | PASS |
| 打斷＋防禦 | 見寒冰讀條按 2、3；怒氣再扣100，寒冰學派鎖定、減傷50%與冷卻顯示 | PASS（02截圖） |
| 夥伴指令 | 新局按 C；2.1秒紀錄夥伴打斷，夥伴怒氣900／冷卻，玩家怒氣仍1000 | PASS（03截圖） |
| 法師與施法 | 原生職業選單切換；新局 HP2357／法力16108；按1出現2秒讀條，命中後雙方對應生命與法力變化；玩家扣200 | PASS（04截圖） |
| 取消／移動取消 | 按2→X，再按1並向下移動；紀錄「主動取消」及「移動」，取消不扣法力 | PASS（05截圖） |
| 柱後拒絕 | 移動至(24.0,27.1)m；HUD視線遮擋；按1顯示「柱子遮擋視線」，法力仍15908 | PASS（06截圖） |
| 碰撞 | 從柱子下方向上按住，停在(28.5,23.4)m，無穿牆 | PASS（工具HUD讀回） |
| 重開 | 職業變更／重開將時間、資源、HP、夥伴命令重設 | PASS |
| 120秒上限 | 真實運行至120.0，按鈕停止、顯示練習結束與無獎勵／保存 | PASS（07截圖） |
| 失焦 | 確認工具預設模擬focus後，暫關該測試頁焦點模擬再切至另一頁；讀回focus=false／visibility=hidden／phase已暫停／clock0.4 | PASS |
| 恢復無漂移 | 回原頁繼續，位置仍(22.0,14.0)m，沒有沿上一個方向繼續走 | PASS（HUD斷言） |
| Console | 截至柱後驗證，tab.dev.logs warn/error回傳空陣列 | PASS（限該次讀取） |

## 效能、音訊與工具限制
- 前景環境讀回：1413×810、devicePixelRatio 1.100000023841858、Chrome/155.0.0.0；焦點模擬關閉後量測focus=true／visibility=visible。
- Running sample：6012.1ms、87 intervals，mean68.7747ms、p50=33.3ms、p95=216.8ms；約14.5 FPS，**不符合60 FPS門檻**。
- Paused sample：3029.2ms、90 intervals，mean33.3333ms、p50=33.3ms、p95=33.4ms。此對照顯示暫停狀態也只有30Hz；不足以單獨歸因硬體／Chrome／遊戲。
- 獨立 source 診斷：session每20ms反覆完整snapshot、每80ms重建HUD及log都是待量測候選熱點；沒有 profiler 證據時不將它們當作已證實主因，也不裁短核心事件／放寬step或clamp。
- `Profiler.enable` 回傳 -32601 not found。改做無遊戲迴圈暫存頁對照時 CUA 逾時/reset；首次恢復原tab又在 `Emulation.setFocusEmulationEnabled` 逾時。原始失敗保留，不以換頁或重跑改寫成PASS。
- 獨立 debugger `/root/greybox_browser_diagnosis` 確認這是控制鏈阻礙，未歸因為遊戲或特定硬體；OS CPU／GPU／刷新率查詢受環境限制，沒有有效資料。依其診斷完成最後一次同browser3／同target1345573726恢復，成功取得原頁；接續3秒同方法短測又在Runtime.evaluate 5000ms逾時。**本問題2輪恢復預算已用盡**，未新增target／協定繞過。control sample與final sample沒有結果，均NOT_RUN／HELD。
- 曾暫時加入performance.measure作診斷，未取得其資料即移除；7個source/test/build入口候選hash與獨審manifest重新全部MATCH。因此既有功能證據仍對應同一候選，沒有將診斷版本混充成最終版本。
- 部分CUA文字等待／點擊曾逾時；先讀回狀態再續行。一次隔輪讀取劍士HUD時狀態已變，該斷言失敗不當成產品通過；保留立即截圖。截圖有一幀延遲，05圖是取消過程，06才是穩定柱後畫面。
- 程序音效呼叫與靜音控制已接入既有音效引擎；沒有獨立人耳播放證據，**audible audio UNVERIFIED**，不由AudioContext或按鈕推定人耳已聽見。
- 沒有測量正式對戰平衡、正式獎勵／保存、外部模型或部署；此輪不是完整遊戲發布。

## 狀態
功能實作與 source/session review 已完成；核心可見操作已驗到。完整驗收仍需關閉60 FPS與音訊證據缺口；目前不得宣稱整體里程碑完成。
