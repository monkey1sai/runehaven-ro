# 法師混合配點時機與資源診斷

108 unique bouts＋108重播，108歷史九欄完全相同；36contexts／72同成本配對。914反制後傷害窗（完整868、截尾46）。

反制窗是5秒觀察區間，只有實際目標死亡才算窗內擊殺；重疊窗的傷害／時間不可加總。低資源時間是存活且不足最低付費傷害技能cost的時間。回復cap裁切只計已完成回復，取消／中斷另列。

| 配點 | 敵職 | 風格 | 敵死/玩家死/超時 | 平均實付 | 平均實回 | 低資源秒 | 回復完成/中斷/取消 | 成功/空打斷 |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |
| baseline | swordsman | aggressive | 0/6/0 | 1800.00 | 800.00 | 3.71 | 2.00/0.00/0.67 | 2.00/0.00 |
| baseline | swordsman | defensive | 6/0/0 | 2250.00 | 1466.67 | 10.12 | 3.67/0.00/0.00 | 2.00/0.00 |
| baseline | swordsman | deceptive | 6/0/0 | 2000.00 | 1200.00 | 10.93 | 3.00/0.00/0.00 | 2.00/0.00 |
| baseline | magician | aggressive | 6/0/0 | 4800.00 | 4000.00 | 58.77 | 10.00/2.00/1.00 | 7.00/1.00 |
| baseline | magician | defensive | 0/0/6 | 4100.00 | 3200.00 | 78.49 | 8.00/6.00/0.00 | 6.00/0.00 |
| baseline | magician | deceptive | 6/0/0 | 3600.00 | 2800.00 | 56.89 | 7.00/3.00/2.00 | 7.00/0.00 |
| custom-a | swordsman | aggressive | 0/6/0 | 1900.00 | 1066.67 | 4.54 | 2.67/0.00/0.33 | 2.00/0.00 |
| custom-a | swordsman | defensive | 6/0/0 | 2250.00 | 1333.33 | 8.83 | 3.33/0.00/0.00 | 2.00/0.00 |
| custom-a | swordsman | deceptive | 6/0/0 | 2000.00 | 1200.00 | 10.92 | 3.00/0.00/0.00 | 2.00/0.00 |
| custom-a | magician | aggressive | 0/0/6 | 4900.00 | 4000.00 | 61.83 | 10.00/2.00/1.00 | 7.00/1.00 |
| custom-a | magician | defensive | 0/0/6 | 4150.00 | 3200.00 | 83.26 | 8.00/6.00/1.00 | 7.00/0.00 |
| custom-a | magician | deceptive | 6/0/0 | 3750.00 | 2800.00 | 56.84 | 7.00/3.00/2.00 | 7.00/0.00 |
| custom-b | swordsman | aggressive | 0/6/0 | 1900.00 | 1066.67 | 4.54 | 2.67/0.00/0.33 | 2.00/0.00 |
| custom-b | swordsman | defensive | 6/0/0 | 2583.33 | 1733.33 | 14.39 | 4.33/0.00/0.00 | 2.33/0.00 |
| custom-b | swordsman | deceptive | 6/0/0 | 2000.00 | 1200.00 | 10.92 | 3.00/0.00/0.00 | 2.00/0.00 |
| custom-b | magician | aggressive | 0/0/6 | 4900.00 | 4000.00 | 61.85 | 10.00/2.00/1.00 | 7.00/1.00 |
| custom-b | magician | defensive | 0/0/6 | 4150.00 | 3200.00 | 83.27 | 8.00/6.00/1.00 | 7.00/0.00 |
| custom-b | magician | deceptive | 6/0/0 | 3750.00 | 2800.00 | 56.84 | 7.00/3.00/2.00 | 7.00/0.00 |

每列6局；表中事件數為每局平均。詳report.json逐局窗口／回復／打斷索引與配對差。

- Classic fixed Base20/Job10 only; not human PvP or global balance
- Point legality and nominal fit do not establish continuous opportunity or a strategy fault
- Same seed may consume rolls in different order; spawn swap retains player-first scheduling
- No formula/AI changes, rewards or saving; no foreground, natural OS input, audible audio or FPS claim
