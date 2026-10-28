# 五職業第一版 — 本機背景 MCP 驗收

結果：本機來源與背景 MCP 流程 ACCEPT。原始基準為 2784e7b99f904bced228585a654989f65026f81a；精確來源／DLL／收據雜湊見 delivery-manifest.json。尚未發布至遠端。

## 範圍

死靈法師、德魯伊、刺客、野蠻人、聖騎士，各 8 個職業技能加普攻／解控。沿用 Forest、合法六素質配點、Base 10/15/20、Job 10、確定性戰鬥、原有劍士／法師對手及凍結摘要。使用原有資產的簡化外觀、變身、寵物與效果提示。

XP、獎勵、保存、Pixel Streaming、遠端發布不在本片；沒有修改串流插件、建置或 MCP 設定。

## 證據

- TypeScript：315 tests / 19 files PASS，tsc、Vite build PASS。
- catalog 匯出 --check：476 profile / 51 combat fixtures PASS，digest a3c5e69946bca1d564a59daeefea16a63d9b29d9a813545ea3f578507e6dee4a。
- 原生確定性：Classes 5、Growth 3、Rules 12、Stats 5，共 25 PASS；摘要修正後 Feedback 7 PASS。既有橋接政策測試 6 PASS。
- 背景實際場景回歸：Exercises、MagePractice、Growth.PauseOwnership 各 1 PASS；摘要修正後 Scene.Feedback 1 PASS。所有程序 exit 0。
- session-R39c7Y：五職業共七場、舊 growth 一場，自然 defeated 結算。每場核發 profile 等於摘要 profile；保留的兩輪歷史逐場不變。草稿取消回到原職業與等級，編輯期間 F3 被拒絕。
- 實際效果：野蠻人衝鋒／普攻；刺客潛行／煙幕／防護；死靈召喚／指令／狂熱、寵物 11 次傷害；德魯伊變身／回春四次各 62、治療 309；聖騎士聖光治療 288 與防護。所有 40 個職業技能的完整成功／拒絕契約由確定性測試涵蓋，未宣稱每個技能均在本次手動實戰施放。
- 原批次發現 regen 未進摘要而資源欄位 null，保留 runtime-before-feedback-fix.json。修正只接入已知 resource-regenerated 事件，保留核帳與可見性保護。
- session-wqWmQt：修正後刺客自然終局 25,904 ms；1000 - 100 + 100 = 1000，原始 regen 合計 100，見 runtime-after-feedback-fix.json。
- stop/audit/close PASS：R39c7Y 59 files / 0 matches / 0 skipped；wqWmQt 40 / 0 / 0；ownedProcessesGone、listenerGone 均 true。
- 獨立唯讀 reviewer 接受來源與 runtime；修正前拒絕及修正後接受記錄在 review.json。

原始日誌、命令、截圖及完整收據保留於 .local/classes/ 與 .local/unreal-mcp/session-R39c7Y、session-wqWmQt；manifest 提供 SHA256 與定位。早期 screenshot 檔名／數字鍵字串遭白名單拒絕的會話 p04RQP、Z5eJIE 均已清理，未放寬安全政策。

## 啟動與操作

從本 worktree 執行既有工具（執行時會核對 source/DLL binding）：

~~~powershell
node tools/unreal-mcp/cli.mjs --editor 'D:/Epic Games/UE_5.8/UE_5.8/Engine/Binaries/Win64/UnrealEditor.exe' --mcp-home 'C:/Users/IOT/.codex/worktrees/growth-study-20261028/agyGame/tools/unreal-mcp/runtime'
~~~

依序送入 JSON 行 start、policy、play，例如 {"op":"start"}。地圖為 /Game/Forest/Maps/ForestEdge。

準備階段 R 進入五職業，G 配點；編輯中 B 換職業、R 換玩家等級、Tab 換對手等級、One 至 Six 選素質、E 加點、Q 減點、X 全 1、T 套用、G 取消。F3 開局，Tab 選敵，One 至 Six、E、R 為八技能，T 普攻，Q 解控；F1 查看／關閉戰後摘要。若冷啟動資源載入觸發停頓保護，Enter 恢復。

橋接鍵名必須用 One/Two/Three/Four/Five/Six，不能用 1/2/3/4/5/6。截圖檔名必須符合 capture-[a-z0-9-]{1,80}.png。只用已允許輸入，勿用 Editor 有衝突的 Escape/F8 代替自然終局。完成後依序 stop、audit、close。

## 限制與保全

自然 OS 鍵鼠、完整音訊／game feel、FPS、職業平衡為 NOT_RUN；本次背景輸入與渲染成功不替代這些驗收。沒有新職業 AI、正式美術或正式發布主張。

保留主工作樹以提供已建置入口；growth-study 工作樹提供固定 MCP runtime 依賴。D:/agyGame/.worktrees/five-classes-native-v1 保留未提交的 17 檔原始交接作業，主控已整合，尚未遠端交付，依 dirty 保護不得直接刪除。未使用的 managed five-classes-native 工作樹只含忽略配置，已備份該檔，但 archive 被 App 拒絕：This worktree is protected by a pinned task or workspace. 保留該樹，不繞過保護；解除 pinned/workspace 保護後由主控使用 archive 工具收尾。
