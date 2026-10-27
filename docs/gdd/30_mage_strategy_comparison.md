# GDD30 — 法師混合配點策略對照

使用者2026-10-27要求本片完成法師混合配點的打斷資源保留、回復時機與爆發後續施法策略對照。基線PR18／main `1ecd1c697c926b2e607258caea89c24f7112329c`；重用RuleBook、Classic Brain／Training、Comparison及事件分析器。主控唯一writer，必要獨立唯讀architecture reviewer審規格、來源及精確候選；背景真實UE無前景、單一PR、CI與完整獨立還原後正常合併及保全清理。正式獎勵、保存、XP、裝備卡片、戰鬥公式與既有v1–v4策略變更排除。

## 有界實驗與策略規則

新增可選`RH-UE-MAGE-STRATEGY-v1`資料／介面，僅Classic、aggressive法師可啟用；預設無策略，維持現有玩家操作與AI。控制組不傳策略，舊序列化／排程／行為完全保留。比較五組：control、reserve、recovery、followup、combined；後三個單因子各僅啟用對應規則，combined三者全開，不宣稱可以從combined拆分交互作用。

- reserve：對control、burst、frost、fire花費後保留一發interrupt的實際核發成本；guard／release與其他求生能力不受此保留約束。觀察到的可打斷施法須在reaction之後仍有剩餘時間才規畫；執行時重新核對公開目標施法的key／startedAt、可打斷、距離、剩餘時間，改變則記ai-reject，不扣資源／CD。這是一組「保留及避免空付」策略，不能把兩個子規則效果分別歸因。
- recovery：資源低於一發interrupt＋兩發最低成本主傷害法術時，優先停步並回復。只依自己的數值與可見敵方cast／burst／control判斷；有敵方施法／爆發／控制窗口或自身burst期間暫緩，原本資源不足的必要回復仍保留。看不見敵人不代表已確認安全。不能讀敵方資源、冷卻、隱藏位置或RNG。
- followup：burst前須有當前可用、射程內主傷害法術，且burst成本加該法術成本（combined另保留interrupt）足夠；名義reaction＋施法時間可容納於burst效果時長。自身burst期間優先接可容納的frost／fire，只有合法點狀預判，不保證未來不被打斷或目標不離開。求生／可見打斷仍優先，讀條不被策略自行取消。
- 反應延遲與既有Core資格檢查持續生效。延後命令在執行前重新驗證相應策略條件，拒絕記錄原因，不繞過Core資源／GCD／CD／學派／射程／LOS。只有自身公開技能metadata與自身buff期限新增至策略觀察；控制組trace保持原bytes對應內容。

## 對照與完成條件

獨立pre-plan審查ACCEPT（mage_strategy_review）：reserve只保證選技與延後命令admission當下的保留，Core在launch付費；讀條期間合法interrupt／guard仍可花費，不能宣稱每次傷害launch後必剩100。burst前時間判定為observe100＋reaction300＋castMs嚴格小於效果時長；active followup計reaction＋castMs，due guard只計剩餘castMs，均嚴格早於到期。報告效果窗使用半開`[launch,expiresAt)`，死亡截尾包含致死傷害，首次後續launch只計frost／fire。

固定`RH-UE-MAGE-STRATEGY-COMPARE-v1`，**360 unique bouts**＝混合A `[1,1,15,24,18,1]`、B `[1,1,24,18,15,1]` ×兩敵職（劍士STR40／法師INT40）×三敵方Classic風格×三seed1／7／42×兩出生位置×五策略。固定Base20／Job10、spent135／budget139、comparison-pillar-v1、120秒上限、player先於enemy排程；對手始終Classic，僅玩家策略變動。72設定各5組，共288個候選對control差。每局另做137ms分段重播，不增加n。

控制組72局與PR18混合A/B原始資料的playerIssued／enemyIssued／core／rng／training／attack／eligibility／finalPositions八欄完全相同；新input保留baseCaseId與strategy，剝離實驗標籤後逐項核對歷史input。全部360局均核對技能模板、非線性成本、花費／實回／HP／傷害、施法與普攻時間護欄及重播一致，失敗／缺檔／漂移不能PASS。來源與DLL及資料bytes綁定。

報告依配置、敵職、敵風格與策略分組列勝敗／超時、有效傷害／承傷、實付／實回、低資源時間、回復完成／中斷／取消、成功／空打斷、ai-reject、burst後5秒內實際launch／有效傷害及首次延遲。burst窗口以權威burst cast-launched為起點，截至效果期限／死亡／終局；同時保留既有5秒反制窗口，兩類不混加。記錄未接技能及點狀合法限制，不能從少數觀測宣稱可避免的錯失。

必要原生測試：精確250／249資源保留邊界、求生豁免、施法deadline及更換／消失的可見cast、reaction期間條件漂移拒絕、回復閾值與威脅／自身burst暫緩、burst affordability／名義時間容納／後續法術優先、隱藏敵人、不改control及v4行為。合法Training情境驗證真實花費、回復、打斷與傷害，測試不覆寫HP／資源／冷卻／RNG。

背景GPU沿用Node MCP／windowsHide／RenderOffScreen、同head編譯DLL與task-local DDC。正常HUD Apply兩混合配置，測試fixture透過同一SetAI介面啟用候選玩家AI與Classic敵人，保留實際core／training／issued／queries及截圖；覆蓋reserve拒絕、回復及burst後傷害，搭配既有MageTiming／StatComparison回歸。這是引擎InputKey／合法API的背景實機，非自然OS輸入、人耳、FPS、真人PvP或Unreal bridge連線證明。

不預設策略必須提升勝率；保留所有退步、超時與未覆蓋事件。策略差異可能改變RNG消耗與反應序列，同seed不是純因果對照；出生交換不交換排程。結論限於固定對局，不能直接設為正式AI預設。

## 交付與授權

worktree `D:\agyGame\.worktrees\mage-strategy-20261027`，branch `codex/mage-strategy-20261027`，證據 `D:\agyGame\.local\mage-strategy-delivery-20261027`。Authorization Envelope：Destination=private monkey1sai/runehaven-ro、本片worktree／證據、既有明確核准獨立clone `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0`；Purpose=本片唯一PR；Allowed=本片來源／測試／背景執行、branch push／LFS、PR、review／同head CI／完整還原後正常squash merge、main核對及本片worktree非force清理；Data=檢查過的來源與QA、不含秘密；Forbidden=前景、force／admin、遠端刪除、改保護／權限／憑證、部署付費、正式獎勵保存；Stop=版本漂移、阻斷review、CI／還原失敗或未滿足實際遠端門檻。清理前完整保全Binaries／Saved／QA逐檔hash，保留共享main既有修改、依賴、其他worktree與復原refs。
