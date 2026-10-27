# Free 自訂六素質配點 — 本機驗收候選

## 成果與操作

Free準備／終局按 **C** 或「C Custom stats」，調整六列 **−／＋**，查看帳本及完整核發配置的技能預覽。**Apply CUSTOM** 後按F3開局；**Cancel／C** 丟棄草稿。Base20／Job10、預算139固定；允許保留未花點數，自訂不假稱同成本流派。

每次調整沿用RuleBook核發；不新增公式或來源規則。編輯中、暫停中、局中、固定演練各保留鎖定；切玩家職業／九預設／進演練會清除自訂，換敵人或AI設定不清除。資料只在本次程序記憶體；正式升級、XP、裝備卡片、獎勵、掉落和保存均排除。

## 可定位版本與結果

基底 `a9d7a910ba18d75c1324be157fa4c09e1bf7f571`（PR15後main）。最終DLL SHA256 `CBAE728AF9FCB938E0E81886BA4DD28A38B842A15585CF5DDF9BC30A78A1A883`；來源／runtime資產／產物綁定見 `delivery-binding.json`。本機原始證據根目錄位於worktree外：`D:\agyGame\.local\custom-stats-delivery-20261027`。

| 驗證 | 狀態與證據 |
|---|---|
| 未改動基線 | build-baseline成功；regression01原生38/38，exit0 |
| 修正後建置 | build01／build02成功；build02補獨立審查指出的精確比較斷言及暫停遮罩位置 |
| 最終確定性測試 | regression02原生42/42，含四項Stats測試；零failed／notRun／test warnings，exit0 |
| 新片背景真實UE | background01 CustomStats 1 Success；雙解析度、編輯／取消／套用／滿額拒絕／暫停／移動及各入口鎖定、兩職業四攻擊、摘要相同及單點差異 |
| 九流派回歸 | background02 BuildSelection 1 Success；18選擇與四合法攻擊 |
| 三固定演練 | background03 Exercises 1 Success；打斷4020ms、逃生2651ms、掩體2532ms通過；提前中止維持incomplete |
| 戰後摘要回歸 | background04 Feedback 1 Success；原始事件及資源帳另核對PASS |
| Web／工具 | Web242、tools52及Web build PASS；package／lock未改 |
| 獨立審查 | 預審ACCEPT；來源P2比較測試缺口修正後，新片來源／背景runtime ACCEPT；整片精確版本另核對 |

四自訂配置的原始core／trace／binding／preview／summary，由 `audit-custom.mjs` 另外逐筆核對，結果 `background01-audit.json`：

| 配置 | STR/AGI/VIT/INT/DEX/LUK | 花費 | 實付資源 | 施法時間 | 實際傷害 |
|---|---|---:|---:|---:|---:|
| 劍士A | 19/19/2/2/17/2 | 132 | 200 | 0ms | 211 |
| 劍士B | 20/19/2/2/17/2 | 135 | 200 | 0ms | 212 |
| 法師A | 1/2/17/21/20/1 | 137 | 150 | 1947ms | 207 |
| 法師B | 1/2/17/20/20/1 | 134 | 150 | 1947ms | 207 |

此表只描述固定位置、相同目標的四筆合法攻擊，不支持勝率或流派因果優劣。施法／傷害／資源由真實戰鬥核心事件結算，沒有修改HP、資源或CD讓測試通過；位置fixture在測試來源明列。相同自訂重播是額外一個零攻擊短局，用來核對配置相等，與四次實際攻擊分列。不同配點即使實傷相同仍標示不同配置。

## 背景驗收邊界

Node MCP直接啟動安裝版UE5.8.4的真正遊戲程序，`windowsHide=true`、`-RenderOffScreen`、RTX4060Ti／D3D11_SM5；鍵盤透過UE InputKey派發，滑鼠走玩家共用HUD handler。各scene suite分別新程序，沒有前景啟動。task-local filesystem DDC使用引擎支援的InstalledNoZenLocalFallback及LocalDataCachePath，log讀回Writable，未改ACL或全域設定。

截圖先暫停凍結時間；暫停提示放在編輯器上方，兩解析度帳本與控制完整可見。這支持背景GPU渲染、引擎輸入及產品handler；一般OS背景視窗、自然鍵鼠、人耳音效及FPS為NOT_RUN。沒有宣稱Unreal專屬MCP bridge已連線；沿用已載入的Node MCP。

## 審查修正、環境與後續gate

獨立reviewer先指出「同custom標籤只差一素質」欠缺直接比較斷言；已加入RuleBook真實profile、相同context/source/modes的HistoryIdentity及場景Attack1/3斷言。原pause遮罩可能遮帳本，已移開並用兩張實際解析度圖片核對。未降低驗收門檻。所有build與runtime執行均保留原始收據。

新worktree使用追蹤的專案Config；與前一個有效引擎worktree四個專案檔hash相同。最初嘗試和stale共享main比較時，該舊版本尚無unreal路徑，因此第一份比對記為缺檔；v2以實際有效來源核對。共享AGENTS既有產品方向依使用者指引遵循但不混入此PR；共享主區及依賴保留。既有宿主config內容讀取拒絕未繞過，宿主配置完全相同不作未證實主張。

此提交只封存本機候選；**精確head三CI、完整獨立Git／LFS還原、遠端merge與main CI／可達性、清理**的最終結果由PR及worktree外收據讀回，不以本文預告PASS。清理僅涵蓋本輪新建 `D:\agyGame\.worktrees\custom-stats-20261027`；保全本目錄遠端版本、獨立clone及外部native binary／manifest後，採非force Git worktree remove，舊工作區／分支及共享依賴保留。
