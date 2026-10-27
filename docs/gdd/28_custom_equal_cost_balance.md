# GDD28 — 自訂六素質同成本比較與有限情境平衡驗證

## 目標、基線與界線

使用者2026-10-27要求下一片實作：獨立worktree、一片一PR、背景真實Unreal驗收（不啟動前景）、獨立審查與CI後合併main並清理本片worktree。基線PR16／main `6236b38db436a7b201382179088d60928ace1827`。正式獎勵、保存、XP／升級、裝備卡片及新AI策略排除。

採Extend／Compose：沿用RuleBook唯一成本／profile核發、StatDraft、原生編輯器、FDuelTraining及Comparison既有幾何／事件／137ms分段重播。沒有證實規則缺陷前不調整公式或AI；本片的平衡驗證指有限受控條件下的差異與規則護欄，不是宣布所有流派已平衡。

## 玩家可用的A／B比較

- 現有C編輯器新增「Pin A」：把目前已核發draft固定為記憶體中的不可變參考；按鈕不Apply、不開戰、不改草稿。新增「Clear A」清除參考。原Apply／Cancel與六素質操作沿用。
- 顯示A的六素質、spent、B−A六素質差，以及HP／resourceMax／基本攻擊間隔／物魔能力與主攻技能cast／cost／damage的核發差。避免把mana欄冒充戰鬥resourceMax；damage預覽仍未扣目標防禦與增益。
- 只有相同不可變RuleBook身分（綁定來源／固定Base20 Job10）、職業及精確ledger.spent相同，才能顯示「SAME COST」。同總素質不代表同成本。不同花費顯示兩者spent及「COST MISMATCH」，仍可編輯或Apply合法B，不製造同成本結論。沒有A或來源失效明確顯示原因。
- Adjust、Apply、Cancel、重開編輯器或更換preset不改A。換玩家職業、進固定演練時清除A；換敵人／風格不改A。A只是核發能力參考，沒有記錄對手或宣稱兩場戰鬥情境相同。
- Pin／Clear與Apply相同，僅在未暫停的Free編輯器可用；暫停、局中、固定演練拒絕。所有點擊仍由modal消費，原按鈕與鍵盤不穿透。1280×720及1024×768可讀；不改鏡頭／音效。

## 固定矩陣與護欄

新獨立版本 `RH-UE-CUSTOM-COMPARE-v1`，不把新資料混入既有comparison-v1／396版本。固定120000ms、既有comparison-pillar-v1幾何、Classic tactics-v1、玩家aggressive、敵人三風格aggressive／defensive／deceptive。2玩家職業×5配置×2敵職×3seed（1、7、42）×2出生位置×3敵風格＝360 unique bouts；每case另做137ms分段重播，重播不增加樣本數。

| 玩家職業 | 基準 | custom-a | custom-b | 極端護欄 |
| --- | --- | --- | --- | --- |
| swordsman | STR40，其餘1 | 24,15,1,1,18,1 | 1,24,15,1,1,18 | AGI40、DEX40，其餘1 |
| magician | INT40，其餘1 | 1,1,15,24,18,1 | 1,1,24,18,15,1 | AGI40、DEX40，其餘1 |

向量順序STR／AGI／VIT／INT／DEX／LUK。所有配置及固定敵模板須實際RuleBook核發spent135／budget139／remaining4，否則拒絕執行。固定敵人劍士STR40／法師INT40。不寫HP／資源／CD／RNG使測試通過。

每組job／enemy／style／seed／spawn共有一個基準與四個配對差，共72contexts／288pairs。配對前嚴格核對除了玩家素質以外情境完全相同。保留所有勝敗、timeout、fault與原始事件，不挑勝局。報告列核發能力差、damage事件總額（可能含overkill）、有效HP下降、資源實付／恢復／終值、施法與普攻窗口、迴避／招架／控制／打斷及實際終止時間。

必要護欄：非負且不超上限的HP／資源、資源帳守恆、attack interval／非零cast floor、技能GCD／CD／控制參數不被配點縮短、原生規則測試與完整事件重算。未發生的控制／打斷記零／未覆蓋，由原生規則測試另補，不能當場景PASS。分析失敗／缺檔／未知不算PASS。

限制：同seed不保證不同配點的同一招拿到同roll（亂數依事件順序消耗）；交換出生位置不交換player優先排程；只有同配置重播可聲稱確定性。結果是匹配設定下的描述性差異，不能宣稱純素質因果效果、人類PvP勝率、v4／所有AI或裝備成長後的全域平衡。天堂式正式成長不在本片。

## 驗收與交付

1. 新worktree、原生未改基線、任務入口及獨立規格預審；共用main／AGENTS.md／交接.html／依賴保留。
2. 確定性：合法同成本不同向量、同總素質不同成本、135vs137拒絕同成本標籤、同snapshot、來源不相容、A不可變與清除規則、矩陣完整唯一清單與護欄。
3. Node MCP啟動真正UE、GPU RenderOffScreen、windowsHide、task-local filesystem DDC；透過UE InputKey及產品HUD handler完成雙職業Pin／比較／拒絕／Apply及實際攻擊、資源／施法／傷害事件核對，兩解析度、暫停／局中／演練鎖定及既有CustomStats回歸。無前景，不宣稱自然OS輸入、人耳或FPS。
4. 全360矩陣與重播、獨立重算分析／壞資料拒絕測試、相關原生／Web／tools／build。完整來源、DLL、case及產物SHA256綁定；原始失敗保留。
5. 獨立來源／runtime／報告／精確候選審查，同head三CI，續用既有明確核准獨立clone完整Git／LFS還原並獨立核對；正常PR squash merge後核對main tree／可達性與三CI。
6. 外部證據 `D:\agyGame\.local\equal-cost-balance-delivery-20261027`，還原 `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0` 先核對乾淨、自有.git／LFS cache。保全後盤點本輪 `D:\agyGame\.worktrees\equal-cost-balance-20261027`，無程序／連結／未知檔才非force移除；不刪其他worktree或分支。

Authorization Envelope：Destination=private monkey1sai/runehaven-ro、本輪新worktree及外部證據、已核准還原clone；Purpose=本片唯一PR交付；Allowed=本片分支push／LFS、建PR、正常merge main、還原續驗及本片worktree清理；Data=已檢查程式／規格／QA，不含秘密；Forbidden=force/admin／遠端刪除／公開部署／付費／秘密讀取／正式獎勵保存／改其他工作；Stop=阻斷審查、CI／還原失敗、版本漂移、必要遠端保護未滿足。
