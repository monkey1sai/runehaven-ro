# GDD29 — 法師混合配點的反擊窗口、資源與回復／打斷驗證

## 目標與來源

使用者2026-10-27要求規劃並執行下一片；基線為PR17合併main `5fc71c96ab3c16923edda8d82dceff0d7674a4b3`。本片是有界平衡診斷：先確定同成本混合配點的傷害窗口、低資源及回復／打斷事件，只有證實本片規則缺陷才修正。不預設勝率目標或自動提高混合配點傷害。正式獎勵、保存、XP、裝備卡片、新AI策略排除。

Compose現有CustomComparison／RuleBook核發、FDuelTraining、AttachProbe、auditSamples、diagnoseBout與classifyWindow；沿用Classic tactics-v1及既有幾何，不改舊360／396／v4契約。來源規則仍為原創RH-SIX-PVP映射，不宣稱本片重新驗證原作WoW／RO。

## 固定樣本與不干擾護欄

新增獨立實驗版本`RH-UE-MAGE-TIMING-v1`，108 unique bouts：法師INT40基準、混合A `[1,1,15,24,18,1]`、混合B `[1,1,24,18,15,1]` × 劍士STR40／法師INT40敵人 × aggressive／defensive／deceptive × seed1／7／42 × 兩出生位置。向量STR／AGI／VIT／INT／DEX／LUK，每組實際spent135、budget139、remaining4，固定Base20／Job10。每case另做137ms分段無probe重播，完整core／RNG／training／attack／eligibility／positions與有probe主執行完全相同。重播不增加樣本數。

108輸入必須逐項等同PR17矩陣的法師前三配置子集；input／playerIssued／enemyIssued／core／rng／training／attack／eligibility／finalPositions九欄逐項核對歷史原始資料，確保probe未改變結果。input不新增metadata；mageActor只在分析器的auditSamples參數副本補player，原始case不變。完整唯一清單／逐case雜湊／source及DLL綁定，缺檔、未知、漂移或失敗均不能PASS。

## 分析定義

- 「反制後傷害窗」從玩家成功control-applied／interrupted事件之後開始，觀察至事件後5000ms、任一方死亡或終局的較早者。完整／截尾分開；重疊窗口不能把傷害或時間加總成總收益。實際目標死亡才稱窗口內擊殺；不以低HP或Ready預覽稱必殺。
- 每窗報首個有效傷害延遲、有效傷害、目標死亡、首個own-ready／完整admission／名義施法能容納的採樣點與首要阻擋原因。100ms點狀證據不證明連續合法、未來LOS或可避免的錯失，保留UNKNOWN／UNPROVEN。
- 資源依權威事件從resourceMax重算：cast-launched實付、resource-restored實回、終值及非負／上限；低資源時間為存活且不足最便宜非basic傷害技能cost的時間，不等於所有技能不可用。列出回復開始、完成、取消（含被打斷）、失敗、終局仍施法，及成功回復的名義量與實回差（cap裁切）。
- 打斷方向分開：玩家成功／空打斷、玩家施法被打斷；成功打斷綁定目標被取消的實際技能、開始與打斷時差／剩餘名義施法時間，回復與傷害施法分列。事件順序含同ms索引，不以時間排序覆寫來源。
- 依36相同設定contexts形成72組候選對基準差；分開敵職／敵風格，保留全部勝、敗與timeout。相同seed可能因事件順序改變roll對應；出生交換不交換player優先排程，結果不是純素質因果效果或人類PvP勝率。

## 時機契約與真實背景驗收

新增三配置原生合法行動情境：滿資源回復拒絕；花費後回復；移動取消回復不恢復且不計cap裁切；讀條開始前的過早空打斷正常付成本／啟動CD；在回復完成前1ms與完成同ms排入打斷（以現行command-before-deadline規則裁決）；完成後1ms空打斷仍付成本／啟動CD；被打斷的回復不恢復且學派鎖定；同場可用其他學派。只經Queue／Execute，不寫HP、resource、CD、RNG。明確測試成本／恢復cap裁切及不得以回復增益冒充傷害。

Node MCP啟動真正UE，windowsHide、RenderOffScreen、task-local filesystem DDC，不啟動前景。透過UE排隊InputKey及產品HUD完成混合A／B Apply、實際法術消耗、回復、觀察敵方施法並打斷；固定敵方行動可由既有Session.Queue注入作可重現對練fixture，無戰鬥狀態覆寫。截圖綁定同場source／issued／core／trace／queries。既有StatComparison與Exercises回歸可補足配點介面及掩體回復。背景GPU不宣稱自然OS輸入、人耳音效或FPS。

## 交付與授權

主控唯一writer：`D:\agyGame\.worktrees\mage-window-balance-20261027`，分支`codex/mage-window-balance-20261027`。必要獨立唯讀reviewer做規格、完整diff、原始runtime／報告、精確候選與清理審查。相關原生／Web／tools／build、同head三CI、已核准獨立clone的完整Git／LFS還原，正常squash合併後核對main tree／可達性及CI。保全完整Binaries／Saved和QA於`D:\agyGame\.local\mage-window-delivery-20261027`後，只非force移除此worktree；共享main既有修改／依賴及其他worktree／分支保留。

Authorization Envelope：Destination=private monkey1sai/runehaven-ro、本輪獨立worktree、外部證據及既有明確批准還原目錄`D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0`；Purpose=本片唯一PR交付；Allowed=本片branch push／LFS、PR、正常merge main、完整還原續驗、本片worktree清理；Data=已檢查來源／規格／QA，不含秘密；Forbidden=force／admin／遠端刪除／改保護權限／前景／正式獎勵保存／部署付費；Stop=阻斷審查、版本漂移、CI或還原失敗、必要遠端保護未滿足。
