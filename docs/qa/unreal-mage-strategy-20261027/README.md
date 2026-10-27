# 法師混合配點策略對照 — 背景 Unreal 驗收

來源：使用者本片要求及[GDD30](../../gdd/30_mage_strategy_comparison.md)，base `1ecd1c697c926b2e607258caea89c24f7112329c`。本片只新增可選策略與對照工具；Classic及v2–v4、六素質公式、正式獎勵與保存不變。未增加依賴。

## 實作與驗證

五組為control（不傳策略）、reserve（資源保留及過期打斷拒絕）、recovery（可見安全窗口提早回復）、followup（爆發預算與後續主法術）、combined。僅Classic aggressive法師可啟用，並由Core維持技能／資源／GCD／射程／LOS等資格。正式UI未增加策略selector，玩家操作及敵方預設不變。

| 證據 | 結果 |
| --- | --- |
| 未改基線 regression01 | PASS 45項 |
| 最終build07／regression03 | PASS 47項；含延後條件漂移、reserve250/249、效果期限前1ms／同毫秒及合法讀條花費 |
| Web／工具／建置 | PASS 242／71及npm run build |
| background02 | PASS 原生InputKey＋正常HUD Apply兩混合配置；8個操作階段／8張1280×720 GPU截圖 |
| background03 | PASS MageTiming、StatComparison、Exercises三個既有真實場景 |
| scene-audit.json | PASS 原始core／trace重算資源、HP與策略事件綁定 |
| matrix02 | PASS 360局＋360次137ms重播、72歷史control八欄完全相同／72設定288策略配對 |
| 獨立審查 | pre-plan、來源修正、47原生及8實機階段ACCEPT；完整矩陣／固定head另核對 |

最終DLL SHA-256：`CC90BA119E18CA4C177E979BDEE230CB678A0EB62DDB9534F7E3BAF760267309`。最終執行選擇、來源與檔案雜湊由run-selection／delivery-binding記錄。合併與清理最終收據保留於`D:\agyGame\.local\mage-strategy-delivery-20261027`，不以此提交前報告宣稱遠端門檻已完成。

## 策略結果與取捨

每組72局（兩配點、兩敵職、三風格、三seed、兩出生位置），以下為總數，不是彼此獨立抽樣的人類PvP勝率。詳[matrix報告](matrix/README.md)與[逐局資料](matrix/report.json)。

| 策略 | 擊殺／死亡／超時 | 成功／空打斷 | burst主法術launch | 未接主法術的burst窗 |
| --- | --- | --- | ---: | ---: |
| control | 36／12／24 | 326／12 | 174 | 116 |
| reserve | 32／28／12 | 376／0 | 156 | 100 |
| recovery | 36／12／24 | 326／12 | 174 | 116 |
| followup | 46／20／6 | 318／6 | 256 | 22 |
| combined | 34／14／24 | 360／0 | 244 | 4 |

followup增加擊殺與爆發後主法術，但死亡也增加；reserve雖消除空打斷，死亡明顯較多，不能據此認定更強。combined減少未接技能的burst窗，仍未優於control的擊殺與存活結果。recovery保持相同總勝敗，低資源總時間從2748.160秒降至2620.206秒；不能把這個時間差直接視為擊殺提升。

對aggressive法師這一分層，兩配點各6局：control全超時、reserve全死亡、followup全擊殺、combined仍全超時。這只支持固定情境有不同交換結果，不能用總表掩蓋分層差異，也不能從此直接推論正式AI最佳預設。

## 已核對的實機行為

兩混合配置為A `[1,1,15,24,18,1]`、B `[1,1,24,18,15,1]`，均spent135／budget139／remaining4。兩組stale interrupt均在300ms reaction後拒絕，未送interrupt命令、未扣其資源或啟動冷卻。combined burst於3200ms launch；frost分別在5551／5557ms命中314／306，位於`[3200,8200)`。主動回復於10500ms起施，12256／12261ms各實回400。之後正常SetAI啟用Classic敵人，敵方觀察不帶候選策略metadata。詳scene-audit原始事件索引。

背景驗收透過Node MCP啟動隱藏程序，使用`-RenderOffScreen`及task-local DDC；沒有前景啟動或OS輸入。截圖暫停以保留時鐘；HUD的AI開關反映產品enemy toggle，player策略是同SetAI API的驗收fixture。截圖支持正常渲染及數值回讀，不能代替自然操作、人耳音效、FPS或真人PvP。

## 定義、失敗保留與限制

- Reserve只在選技與延後命令admission判斷保留。Core在launch付費，讀條期間合法interrupt／guard可使後續launch餘額低於100；沒有新增資源鎖。
- Burst效果窗為`[launch,expiresAt)`，死亡截尾包含致死傷害；首次主法術只計frost／fire。反制窗與burst窗分開，重疊傷害不能加總為增益。
- 控制組及單因子／combined分開，reserve包含避免空付與保留兩子規則，不能各別歸因。同seed可能改變RNG消耗順序，出生交換仍是player先排程。
- build02漏include、GPU01過去時間fixture與build06 DLL占用等失敗保留；matrix01停止，完整partial Saved會在移除worktree前另完整備份，不算PASS。詳failure-diagnosis。
- 結論限Base20／Job10、兩同成本配置、Classic固定對局；不強求策略提升勝率，不把候選設為正式預設。正式獎勵、保存、XP、裝備卡片未接入。
