# 法師混合配點的擊殺窗口、資源與回復／打斷驗證

依GDD29，基線PR17／main `5fc71c96ab3c16923edda8d82dceff0d7674a4b3`。新增獨立108局診斷、18個原生時機邊界情境與背景真實UE操作驗收；沿用原有規則、Classic AI及混合配置，沒有調整戰鬥公式或策略。正式獎勵、保存、XP、裝備卡片與新AI策略排除。

## 完整結果與平衡判讀

108 unique bouts＋108次137ms分段無probe重播全部成功；108筆與PR17歷史input／playerIssued／enemyIssued／core／rng／training／attack／eligibility／finalPositions九欄精確相同。新增觀測沒有改變原始戰鬥結果。36個配對設定、72組候選對基準差，逐局原始case gzip、header／summary／來源及DLL雜湊、manifest與報表見[matrix](matrix/README.md)。

| 配點 | 每組局數 | 敵死／玩家死／超時 | 平均低資源秒 | 平均實付／實回 |
| --- | ---: | --- | ---: | --- |
| INT40基準 | 36 | 24／6／6 | 36.49 | 3091.67／2244.44 |
| A `[1,1,15,24,18,1]` | 36 | 18／6／12 | 37.70 | 3158.33／2266.67 |
| B `[1,1,24,18,15,1]` | 36 | 18／6／12 | 38.63 | 3213.89／2333.33 |

向量依STR／AGI／VIT／INT／DEX／LUK；各實際spent135／budget139／remaining4，Base20／Job10。上表是不同敵職／風格的描述性總覽，不能代替report.json的18分組與72配對差，亦非人類勝率或配點純因果效果。

差異集中於aggressive法師對手：基準6局均擊殺，混合A／B各6局均120秒超時；三者平均成功打斷7、空打斷1，回復完成10／中斷2／一般取消1，反制窗13個／其中有傷害6個，均相同。基準有效傷害2333，A2257／B2192；低資源時間58.77秒對61.83／61.85秒。這支持「相同事件次數仍有傷害與資源壓力差異」，不支持直接歸咎少打斷、證實可避免的錯失或盲目提高傷害。三者此分組均無5秒反制窗內擊殺，基準的最終擊殺發生於窗外。

玩家共914個5秒反制後觀察窗：完整868、終局／死亡截尾46。有傷害622、全觀察點資源不足142、點狀合法但連續性未證120、無觀察到完整admission18、截尾無傷害12。32個窗口包含目標死亡、分布20個case；重疊窗口不能加總為32次擊殺。全108局回復完成616、一般取消74、被打斷198、終局仍讀條6；完成回復cap裁切0。18個獨立邊界情境另刻意只消耗100後回復400，驗證實回100／裁切300，不能混入108局統計。

優先後續方向是固定同敵職與配對條件，對照保留打斷資源、回復時機與爆發後續施法的決策；先設計對照再評估數值。這只是後續建議，本片未新增策略或調整公式。

## 真實背景操作與時機邊界

最終build03 DLL SHA256 `C21E37FBF11D9EA62A570FB7FBA00143E7FFA213AFE71E2A33B6F4BFCAD19ADA`。Node MCP直接啟動Unreal5.8.4，windowsHide／RenderOffScreen／D3D11_SM5，task-local filesystem DDC，沒有前景啟動要求。

- regression02：45／45原生測試，零automation warnings／failed／notRun，exit0；其中18情境為三配置×過早／完成前1ms／同ms／後1ms／正常完成／移動取消。正常Queue／Execute驗證付費、空打斷CD、回復cap、arcane學派鎖定及frost另一學派可施放。
- background02：MageTiming Success，兩混合配點Apply後，正常技能付費→回復→打斷敵方回復→frost傷害。各總付350／實回100；A／B施法1951／1957ms，打斷後2111／2097ms命中314／306。八張PNG及各階段core／trace／queries／issued／binding保留；scene-audit.json獨立重算PASS。
- background03：既有StatComparison／Exercises兩項Success，雙職比較／四次攻擊及三演練回歸。equal-1024圖底部Reference unavailable舊Status來自既有測試刻意注入source-unavailable，恢復來源後上方same-cost與原始JSON正確；不是本片新增回歸。兩場景也exit0、零automation warnings／failed／notRun。
- Web242／242、tools66／66及Web build PASS。遠端CI涵蓋Web／工具／資料重現，不能代替上述本機原生與GPU證據。

![背景法師成功打斷](background02/build0-interrupt-success.png)

測試透過引擎佇列InputKey與產品HUD，固定敵方腳本由Session.Queue及位置fixture安排，沒有覆寫HP、資源、冷卻或RNG。截圖以Pause凍結，不能據此評估連續動作手感。自然OS輸入、可聽喇叭、人類PvP、FPS、前景視窗及Unreal專用MCP bridge連線均不在本次PASS主張。

## 失敗與修復

background01新增驗收helper迭代臨時Json owner的array reference，觸發EXCEPTION_ACCESS_VIOLATION；獨立review確認生命週期問題。同片兩個helper改為保留Core owner後build03／regression02／background02重跑成功，沒有修改產品規則。原始失敗log、exit3、首張圖與failure-diagnosis.json保留，失敗不計入驗收。完整Saved／crash與Binaries在清理前另做外部逐檔保全。

原生JSON含UTF16LE／UTF8 BOM，分析器沿用既有decoder，原始bytes原樣封存。Node MCP跨工具的臨時讀取曾用錯UTF8／未去BOM，修正讀取方式，沒有重寫原始報告。其他一次性診斷命令錯誤不構成產品失敗或PASS。

## 交付與保全

delivery-binding.json綁定完整來源、最終DLL、選定run及全部QA產物；matrix manifest保留解壓後原始雜湊核對。獨立來源／runtime審查已ACCEPT，最終完整矩陣及精確候選仍另做獨立審查。

此提交記錄本機候選；同head三CI、指定獨立clone完整Git／LFS還原與獨立核對、正常PR合併、main tree／可達性／CI、完整Binaries／Saved／QA備份及非force清理，以 `D:\agyGame\.local\mage-window-delivery-20261027` 外部最終receipt及PR讀回為準。共享main、AGENTS.md、交接.html、依賴、其他worktree與復原分支保持原狀。
