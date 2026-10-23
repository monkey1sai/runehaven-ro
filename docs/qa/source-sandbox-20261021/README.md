# 來源規則沙盒與 Jev 圖片驗收

2026-10-21；worktree `D:/agyGame/.worktrees/combat-greybox-20261021`，base `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`，候選未commit。驗收契約 `docs/gdd/09_source_study.md`。完整候選hash見manifest.json；過去研究／greybox evidence保持原狀，舊current_task bytes有單獨快照。

## 結果

| 層次 | 結果／證據 | 邊界 |
|---|---|---|
| 來源 | rAthena status/battle manifest吻合；skill.cpp完整LF Gitblob匹配pinned commit；XP79行逐筆相符 | 指定Pre-RE branch，不是running server或原作binary |
| deterministic | 198 tests／12 files PASS；Node tools9 PASS；build PASS | 公式、契約、回歸；不替代runtime |
| independent review | reconstruction_plan architecture/formula/code ACCEPT；Jev security ACCEPT | 高素質bonus P2已修，有red→green與獨立重現；不是GitHub approval |
| Jev live | 固定jev-1.14.0，圖片headertrue，2次成功；JSON記model、usage、hash、Box與Noul | 只判畫面階段／按鈕，不決定公式或整體PASS |
| 可見Chrome | tab1345573774 / localhost5186；真實click/key/setValue，4張截圖、visible-assertions.json PASS | 僅本輪來源頁；舊greybox效能FAIL未解 |
| console | 最後讀取本tab error logs為空 | 有界觀察，不等於整站永無錯誤 |
| 尚未驗 | 60fps、音效可聽性、完整六素質PvP映射、完整原作效果／資格 | 不稱全功能完成或release-ready |

## 可見操作軌跡

1. 新Chrome頁顯示準備開始，`ready.png`。Jev第2次視覺輸出ready=0.99、按鈕存在=0.92、Box(left.21,right.29,top.42,bottom.48)，回應383ms。重讀AX確認仍ready，才用已知開始按鈕真實點擊；沒有執行模型程式。
2. 戰士按2打斷、3防禦、1攻擊；HUD玩家資源900，敵HP900；事件顯示33ms打斷、frost lock4s、50ms defense0.5與100傷害。暫停在1.2s，`combat.png`。
3. 切法師重建，開始、1寒冰、X取消、4反制；事件manual cancel，不扣未完成寒冰成本；只扣90反制，資源910，frost lock8s。暫停0.9s。
4. 六素質INT35／DEX150，Base30/Job1：MATK60..84、1500ms詠唱0ms。再全200/Base99/Job50/劍士/技能5：Landmine4170、Blitz320、Heal1628、總DEX203，成功而非誤拒。`stats.png`。
5. frozen+glyph+higher target+Shatter3：冰槍400、+50百分點、暴擊60%；XP Lv1+1500→Lv3/餘200。`combinations.png`與可見DOM自動斷言PASS。
6. console error readout `[]`；分頁markDeliverable保留。操作不能證明實際聽見音效；本輪沒有FPS抽樣。

## 故障與預算

- Chrome/CDP：歷史2輪耗盡，使用者追加1輪。原遊戲tab已不在inventory，新建本任務tab後正常；追加輪成功，恢復總3/3，餘0。沒有重試長Runtime.evaluate或Profiler。
- Node圖片client：首次localpreflight因歷史`.png`實為JPEG而拒絕，尚未讀key或POST；依magic選MIME修復，6offline tests與安全複審通過。歷史截圖bytes不重寫。
- Vitest錯收Node `.test.mjs`：196項原本PASS但1suite FAIL；改名`test-image-acceptance.mjs`並納tools script。最後198 Vitest/9Node皆PASS。沒有把先前suite failure算PASS。
- 六素質：獨立review發現合法base200+jobbonus被當base>200；分離total status範圍後兩job測試PASS、可見畫面PASS。

圖片檔由CUA原樣保存，`.png`副檔名可能為JPEG bytes；hash固定，Jev adapter依magic選MIME。金鑰檔不在manifest、不在Git、不在frontend或QA內容。未push／PR／merge／deploy，未改全域Jev。
