# 來源規則沙盒

依2026-10-21使用者要求復刻來源研究、六素質影響與Jev圖片驗收。採有界來源研究切片：可操作的技能交換＋可調參的來源公式探針。原灰盒與正式遊戲保留。

## 可觀察完成條件

1. `source-study.html` 可從舊入口進入；戰士／法師各有固定測試技能書，開始、暫停、重開、取消讀條可用；失焦停止時間。所有行動走既有PvpCombat；死亡／120秒停止。可見HP、資源、讀條、GCD、學派鎖定與事件；不接正式獎勵保存。
2. 六素質1–200自由探針、Base1–99、Job1–50、劍士／法師；重用裸裝RO adapter，展示HP/SP、ATK/MATK、命中／迴避／暴擊／soft防禦／攻擊間隔／詠唱。具體Landmine、Blitz、Heal來源項說明多素質技能。非法值拒絕並清除舊結果；不宣稱合法配點或完整RO server。
3. 六素質不偷偷縮減WoW GCD或CD；上方對戰與RO公式明確分欄。當前AGI等尚未映射至對戰的缺口明列，不用展示值冒充實際戰鬥接合。
4. 冰凍探針只計算verified條件：IceLance frozen×3，glyph且高等級目標×4；Shatter+17/34/50百分點。slow不當frozen，不以既有generic control冒充FrostNova root。Nova破控、完整效果資料與資格另有未驗項。
5. WoW XP79列threshold算術可跨級與保留餘額；只在probe中顯示，無真人物升級、補滿、持久化、trainer或talentbuild合法性承諾。
6. Jev1.14以圖片headertrue、Noul存在＋Box＋Choice判讀畫面；固定目的地、最多3呼叫、不自動retry，拒絕任意模型程式。歷史圖片能力、fresh畫面、真實操作與程式斷言分開列結果。
7. 原有回歸、source fixtures、完整build、獨立source/formulareview；可見Chrome重試總3輪已2餘1，必要可見圖像／操作證據。未驗60fps、音效可聽性或原服行為不得宣稱PASS。

## 架構決策

`reconstruction_plan`指出genericcontrol把root做成stun的風險；本切片選擇獨立frozenprobe，保留既有核心語義。RO裸裝計算重用roFormula；時序重用PvpCombat與PvpFrameClock；音效重用RoSoundEngine。新sourceStudy是具體來源fixture與純算式，不新增通用戰鬥引擎。主控UI/documentation；source_sandbox_logic擁有sourceStudy與unit test；獨立reviewer不參與實作。

資料值來源與限制見 `docs/research/wow-balance-skills-leveling-20261021/README.md`、`docs/research/six-stats-20261021.md`。原創項：人物1000HP/資源、攻擊100、guard0.5/3s/30s、對手8s節奏、120s結束；UI明示，不稱原作數值。
