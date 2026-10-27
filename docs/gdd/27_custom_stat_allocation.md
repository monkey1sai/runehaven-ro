# GDD27 — Free 對練自訂六素質配點

## 本片契約與來源

使用者於2026-10-27要求下一片規劃與實作，一片一PR、獨立worktree、背景真實引擎驗收、獨立審查與CI後正常合併main並清理本片worktree。基線為PR15後 `a9d7a910ba18d75c1324be157fa4c09e1bf7f571`。本片讓玩家由九個既有流派開始，自訂STR／AGI／VIT／INT／DEX／LUK並真正帶入Free對練。

採 Extend：沿用 `FDuelRuleBook::CreateProfile` 的合法性、非線性成本、職業加成、PvP上下限及完整技能核發；沿用BuildBook種子、Scene操作、原生HUD及Feedback不可變快照。不新增第二套公式、不改來源catalog或生成asset。Base20／Job10固定、總預算139；原九流派均spent135／remaining4，自訂可保留未花點數，不宣稱與九流派同成本。

正式升級／XP／裝備卡片／掉落／獎勵／保存、AI策略調整、勝率與平衡優劣結論均不在本片。

## 操作與狀態

- 未暫停、Free且非進行中，按C或準備畫面「C Custom stats」進入編輯器。進入時種子為目前已套用自訂配置，否則目前預設流派。開啟會清除移動意圖並關閉摘要。
- 每個素質有減1／加1按鈕；基礎值1–99，單次只准±1。每次透過原RuleBook核發完整新profile；預算不足或超界則保留原draft與已套用配置，明確顯示拒絕。面板顯示基礎素質、spent／budget／remaining、職業加成後HP／資源／攻擊間隔、物魔倍率與技能施法／消耗／傷害預覽。
- Apply把已核發profile當作不可變自訂配置並關閉；Cancel或C關閉並丟棄draft。先Apply再F3才開始。編輯期間F3、F4／5／7／9／11／12、F1及相應HUD操作均不能改配置或開始；不自動套用。Esc仍可暫停，暫停時不能改點或套用，Enter恢復。
- 編輯面板內外滑鼠點擊均被消費，避免穿透成地面移動；編輯期間WASD無移動。視角旋轉／縮放仍沿用原鏡頭設定。此處不修改原鍵鼠契約。
- 局中與固定演練拒絕開編輯器。選九流派、切換玩家職業或進入固定演練會明確清除自訂配置；變更敵人、AI風格或策略不清除。固定演練維持固定INT法師，返回Free不復活舊自訂。自訂僅存在本次程序記憶體。
- Free準備預覽與StartRound使用同一個已核發profile。自訂標示CUSTOM且九流派不再假亮為選中；終局摘要記錄custom標籤與整份實際issued內容，之後draft、取消、換流派不改舊摘要。不同點數配置不可被誤判為same setup；不把單局傷害當配點因果效果。
- 必要來源不可用時拒絕編輯，原六集中fallback仍可玩；不發明預覽數字。

## 驗收與交付順序

1. 先建新worktree、核對來源／設定，未改程式的原生baseline；更新本規格及任務入口並獨立預審。
2. 確定性原生：兩職業六素質、非線性成本邊界、預算139、下限／非法索引／非±1拒絕且不改draft、獨立直接核發完整快照相同、舊profile不變。
3. MCP背景啟動真正UE遊戲程序（GPU RenderOffScreen，task-local filesystem DDC，windowsHide），以UE InputKey及同一HUD handler測C／Apply／Cancel、空白與邊界消費、暫停、局中／演練鎖定、職業／預設清除、fallback、兩解析度。
4. 雙職業各帶入兩個不同自訂配置，合法選敵與主攻技能，記錄開始／發射／傷害／實付資源、施法時間與完整preview=issued；不改HP／CD／資源使測試通過。位置fixture另標。驗證舊摘要不可變及配置比較；獨立讀原始事件與截圖。
5. 同DLL核心及BuildSelection／Exercises／Feedback回歸，相關Web與tools及build。保存每次失敗與修正、來源／DLL／產物SHA256。背景驗收不宣稱自然OS鍵鼠、人耳音效或FPS；無前景啟動。
6. 唯讀獨立來源／QA／精確版本審查、同head三CI、既有明確核准獨立clone完整Git／LFS還原及獨立核對，再正常squash合併main並核對tree／可達性／main CI。保全證據於 `D:\agyGame\.local\custom-stats-delivery-20261027` 及遠端Git/LFS／獨立clone後，核對程序與所有檔案，以非force方式移除本片worktree。

Authorization Envelope：Destination=private monkey1sai/runehaven-ro；Purpose=本片單一PR交付；Allowed=本片分支push/LFS、建PR、正常merge main及本片本機worktree清理；Data=已檢查的程式／規格／QA，不含秘密；Forbidden=force/admin bypass、遠端刪除、公開／部署／正式獎勵保存、其他worktree變更；Stop=必要審查／CI／還原失敗、未解阻斷、head/base漂移或更嚴遠端保護未滿足。既有還原目錄 `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0` 續用前先確認乾淨及自有Git/LFS cache。
