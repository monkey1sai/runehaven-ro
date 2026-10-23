# Unreal 對練 v2 與戰術切片

本機開發，工作區 `D:\agyGame\.worktrees\combat-greybox-20261021`，HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f` 加既有及本輪未提交修改。計畫 GDD19，平衡要求 GDD18。正式升級／獎勵保存及遠端交付不在範圍。

## 3B-1 規則

- 基線 TS sixStatPvp／duel：38 tests PASS；baseline-automation：舊 Rules 4/4 PASS。
- 新 TS 手算與邊界4項PASS；generator產生5460個獨立policy fixtures，不是原作行為證明。
- build01、build02與web-build01成功。automation01為新舊Rules 6/6 PASS；依獨立審查補強後automation02為7/7 PASS，0 errors/warnings/failed/notRun/inProcess。
- 新模式限定dodge/parry零傷害，v1保留原結果與RNG；完整profile重新核發、當刻DefenseState、每次合法傷害兩draw、拒絕／取消零draw、付費／CD、完整重播、同刻cast順序及暴擊／爆發／防禦末端取整已執行驗證。
- import01先驗專案、存檔並讀回Data Asset內容後記錄成功；尚未宣稱場景已使用它。
- 獨立reviewer `/root/unreal_forest_review` 唯讀檢查，初次要求補新增契約回歸；補齊且實際編譯執行後 **3B-1 ACCEPT，無阻斷**。
- 12檔現行來源與source-3b1副本逐項符合manifest。`source-3b1-manifest.json` SHA256 `9ECADE1C46F6D3AFE83B9D208737C2B873D3D9322ED226E5B29924879231E80E`。後續切片更改共用核心時，以這份封存定位本次通過版本。

本段僅證明純規則與匯入；可見場景、AI、對局平衡與真人舒適度分開驗收。既有strict FPS FAIL、人工OS操作與人耳音效NOT_RUN不由本結果覆蓋。

## 3B-2 場景

- 共用 Training scheduler，固定20ms移動、精確讀條／普攻期限；場景載入v2 Data Asset。規則 facing與最後移動方向分開，選敵不轉向；mesh-only傾身、不同音調及事件文字區分迴避／招架。
- build03 初次編譯因明確指標／SharedRef型別及名稱遮蔽失敗；修正後build04成功。build04未納入新增test單元，build05加`-gather`重新收集並明確編譯TrainingTests；automation03 Rules9/9 PASS。
- 首輪獨立審查REJECT六項：geometry錯誤傳遞、閃移lastmove、死亡後stage、即時控制資格、暫停auto同步、事件當刻LOS。全部修正；build06成功、automation04 Rules9/9 PASS。
- build07/08成功，新增TrainingBoundaries與SceneV2，Visuals改用合法W輸入建立最後方向。增量獨立來源複核無新阻斷；automation05正在跑Rules10、Interaction、V2與Visuals，尚未預記PASS。
- 3C／3D尚待依序接續。截圖由可見引擎scripted操作產生，不代表真人OS鍵鼠或可聽音效。
- automation05：13/13 PASS，0 errors/warnings/notRun/inProcess（10 Rules＋Interaction/V2/Visuals）。原畫面／回放保存在automation-05-artifacts。
- build09提示字串型別初編譯失敗，build10修正後PASS。automation06：MovementRates、V2通過，Terminal一項FAIL（死亡後位置未凍結）；保留完整失敗與automation-06-artifacts，不以其他通過覆蓋。
- MovementRates九情境實測29.95–29.99、59.95–59.96、143.76–143.80 FPS；實際UE導航／掃掠的直走、斜走均200cm，撞牆均169.9000001cm。測試後恢復原t.MaxFPS=0、r.VSync=1。這是短時移動一致性，不是正式60秒戰鬥效能PASS。
- Finish原本重新啟用frame physics，修正為維持停止／tick disabled。build11 PASS、automation07限定Terminal回歸1/1 PASS：合法攻擊造成雙方死亡、重新開局、死亡後WASD位置／規則時鐘凍結通過。
- build10的34檔候選保存在source-3b2；build11修正版另存source-3b2-final。新版截圖明確顯示防禦者“You: DODGE / PARRY”，不把發動攻擊者誤認為防禦者。最後獨立證據複核待回覆。
- 最後獨立唯讀複核 **3B-2 ACCEPT**，無剩餘阻斷；34檔來源與副本全數符合source-3b2-final-manifest，SHA256 `E8500AA67BBB5CB8C092C93F5F5C602F1C4DBB49648FBC025D324C8206571522`。3C可依序續行。

## 3C-1 純決策

build12成功；automation08 4/4 PASS，0 errors/warnings/failed/notRun/inProcess。獨立唯讀review ACCEPT，涵蓋觀測值隔離、延遲承諾、1000ms記憶、三種策略及假唱換學派；尚不代表場景或實際空斷通過。四檔source-3c1封存，manifest SHA256 `55FE6E433E5536C7AE5D4CF877197A5423122E69BA5D95D918C23A564EFBE1F7`。

3C-2接合保持OwnReady只看自身條件、不含移動／射程／LOS；正式命令仍完整驗資格。fault brain不可由Reset恢復，新局新建。F6原固定練習保留；F9準備階段選AI風格、F10在局內切換戰術對手，與固定練習互斥，預設關閉。

## 3C-2 接合紀錄

- build13 PASS。import02因DataAsset缺BlueprintType、Python未曝露該類而FAIL；build14在該匯入程序尚持有DLL時link FAIL，屬流程占用衝突，不當作技能規則故障。程序退出後才重建。
- build15新增可見測試有SharedRef型別編譯錯誤，修正後build16 PASS；import03已成功存檔讀回tactics資產，0 errors/warnings。
- 獨立source複核指出F9繼承`shot showui`；已精確移除該debug binding，新增完整引擎InputKey路徑的切風格與無截圖斷言。尚待automation09結果，不先宣稱通過。
- 新測試覆蓋實際假唱／空斷與冷卻成本、公開敵情、OwnReady與moving分離、三風格分幀一致性、凍結目的地，以及真UE繞柱／暫停／模式互斥和雙職業六局可見畫面。
- automation09：19 PASS、TacticalAI 1 FAIL。F9/F10測試同幀檢查早於InputStack dispatch，已分幀修正；原導航失敗另列，未合併忽略。build17成功；automation10完成六局，唯繞柱FAIL，截圖改為明示pause階段，未豁免其他stall；原證據在automation-10-artifacts。
- build18加阻擋階段診斷，automation11同一導航FAIL，確認capsule無hit，拒絕源是nav-ray。build19 probe用錯const accessor編譯FAIL，build20修正後成功；automation12限定導航對照仍FAIL（未改產品），但同點投影NodeRef ray通過、原ray命中自身起點，無初始穿透。固定trace在nav-probe-12.json，詳細位置／NodeRef在engine-12.log。
- build21改用已驗證起點NodeRef的Recast ray，Start／End投影不得橫移超過0.1cm，保留capsule與導航檢查；縮緊的是有效位置護欄，未放寬到達25cm斷言。automation13正在做相關回歸，不先記PASS。
- automation13：MouseControls／MovementRates PASS；TacticalAI／TrainingNavigation FAIL，角色已通過第一角，但在第二角前444.077,242.282停止。build22再加NavHit診斷；automation14：Visuals PASS（包含部分閃移、貼牆拒絕無cost/CD），Navigation FAIL，NavHit仍等於起點，距終點8.505474234cm。因此拒絕套用「命中終點」假說，保留nav-probe-14.json。
- build23改查真正接觸相同3D起點的鄰接poly，候選由1cm盒查詢、closest point必須在1e-4cm內，排序後仍各自執行完整ray；只允許整段clear或數值上精確命中已驗終點，中途hit一律拒絕。加入穿柱／離網起點拒絕測試。automation15待讀回，仍未完成3C。
- automation15 Navigation仍FAIL、Visuals PASS。兩次實際修復失敗後取得獨立診斷；build24移除缺乏證據的終點例外，只記候選細節。automation16 Navigation FAIL：原poly ray Hit=From，其餘最近點距8.5–171cm，無共享起點替代poly。卡點貼外邊、浮點誤差導致Detour平行線拒絕是有來源支持的推論，尚未完整逐頂點重算n/d。
- 獨立診斷ACCEPT局部方向；build25採官方FNavMeshPath::OffsetFromCorners(5cm)，從native path讀新路點、檢查首末點保持且finite，沒有放寬碰撞／投影／ray／時間門檻。automation17 Navigation+Visuals 2/2 PASS、零errors/warnings；新route保存nav-offset-17.json，舊結果均保留。
- automation18 AI7項、MovementRates、TacticalAI共9/9 PASS、零errors/warnings；包含實際繞柱、資訊遮蔽、F9/F10、暫停保留pending、兩職×三風格六局，畫面與trace保存automation-18-artifacts。filter誤寫Scene.MouseControls未選到該測試，因此另外automation19正確Forest.MouseControls 1/1 PASS，沒有把未選到當PASS。
- 43檔source-3c2-final封存並逐副本hash一致；manifest SHA256 `48515E013573253833CDC8C63AD7E10ED83080109BE7F4C673AFD660B783F490`。等待獨立最終signoff。可見畫面以明示pause擷取，只支持HUD／場景呈現，動作與戰鬥行為依連續引擎操作／事件紀錄；不代表自然OS操作或人耳聽感。
- 獨立最終3C-2 signoff ACCEPT、無阻斷；43檔現況／副本hash再次一致。六局每局約12秒屬功能證據，不外推120秒穩定性或完整平衡。

## 3D 固定比較與當前效能

build26明確編譯DuelComparisonTests.cpp並成功。固定comparison-v1資料為396局，尚待幾何護欄通過後執行；比較使用同一實際C++核心、AI與排程器，不用統計假資料。137ms分段重跑只驗確定性，不稱獨立oracle。效能沿用60秒、1080p、10秒暖機、全程focus門檻，既有失敗不覆寫。
- automation20：Geometry PASS；舊單局Performance因Defeated提前停止FAIL，沒有完整60秒FPS，不能當性能數值。獨立核准新增連續合法對練TacticalPerformance（正常死亡重開、轉場幀照計，無HP覆寫）；原測試與失敗均保留。
- 比較器獨立review指出配置標籤順序及失敗時右側回放遺失兩個P2，已修FixedConfig完整契約與X/Y各自Evidence；build27成功、automation21 Contracts 1/1 PASS。build28補效能逐局時間／正常終局護欄。
- automation22在首局前因UE GenericPlatform GetSHA256Signature未實作而assert中止；engine-22.log與空run目錄保留，沒有宣稱396已執行。build29改Windows BCrypt SHA256（僅證據雜湊），加入空字串／abc已知向量，未降低hash門檻。
- 後續獨立review指出report使用錯誤avoidance事件key，以及部分效能失敗出口未存檔；已改正式attack-dodged／attack-parried，加入已知計數斷言；效能統一失敗出口、GUID唯一報告與最小無場景失敗回歸。build30成功，automation23待執行結果。
- automation23：Contracts／PerformanceFailureEvidence／TacticalPerformance **3/3 PASS**、零errors/warnings/notRun/inProcess。60.0165680014秒、3601幀、1920×1080、focus3601/3601、FPS **60.0000986381**、p95 **17.8621001542ms**、max32.6239019632ms；正常重開成本包含在同一採樣。獨立review重新加總原始frameMs一致並ACCEPT。平均貼近60，不能外推穩定餘裕或掩蓋舊失敗。
- `automation-23-artifacts/TacticalPerformance-8EA28CA14815661A5E7A55A7BEFF0CF1.json`是真實完整採樣；另一份63BE…報告是明確qa-missing-scene故障測試（合成16/17/22ms），其54.545FPS不是遊戲實測，不得混入性能結果。完整畫面在同資料夾TacticalPerformance.png，採樣後暫停擷取。
- automation24啟動固定396局；header／原始case會先保留在Saved/Comparisons/20261023-121510，再經完整hash／解壓核對保全至QA。UE含中文的JSON可能為UTF16LE BOM，彙整器已明確解碼而不改原始bytes／hash。
- automation24最終Matrix396 **PASS**，0 errors/warnings/notRun/inProcess，396/396 verified且137ms分段回放一致；玩家死亡23、對手死亡50、30秒超時323，全部納入。這是固定模型與決策集合結果，不是平衡或真人勝率PASS。
- [完整比較表](comparison-396/report.md)、[平衡觀察](balance-notes.md)、[聚合資料](comparison-396/aggregates.json)。雙方各花135點；雙方事件合計迴避961／招架130／暴擊149／成功打斷1367／空斷243／控制1499。獨立review從396份原始事件重新計數一致。
- 發現UE FindFilesRecursive第二次預設清空第一次結果，run header.sources漏cpp；保留原header，摘要工具另強制驗完整48檔manifest、現況與副本、同一DLL，並輸出[source-binding](comparison-396/source-binding.json)。完整來源在source-3d-delivery，manifest SHA256 `361D791A53F98371E6481C437649D1BDF976DAD00DE3510E4086F21635F49505`；原source-3d-final候選亦保留。
- 比較封存manifest SHA256 `E2DB81D84A025BB37952979D5AE80C8443F9034C88D8FE93E31B3B57E32294B2`，402項逐hash／大小核對，其中396 gzip全數解壓hash一致（約14.3MB壓縮），原始Saved run仍保留。61份已完成執行log封裝completed-execution-logs.zip（SHA A2F183FEDE3F0D972116D0AB161AFC324B4B296F7FFFCB95E2CBA8C7C0F036BF）；matrix-execution-log.zip另存24 log（SHA 0ACCE938930855D5014E8664FFF10C72FA53ABEE3FC14292F3401825E116CED3），避免只依賴被Git忽略的.log。
- 獨立最終3D signoff **ACCEPT，無剩餘阻斷**。此輪原生UE scripted與離線規則比較技術結案；自然OS鍵鼠、人耳音效、新舒適度仍NOT_RUN，恢復視窗不等於人工驗收。使用已讀取launch_unreal_forest.ps1從同worktree恢復互動UE PID20784，未附automation參數。
