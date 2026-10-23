# 技能資格 HUD 與法師壓力實驗切片

本片以基底 PR7 合併的 main `b29b437beb64ddb62d2973141ddece4ffe15f0bd` 開始，分支 `feat/mage-pressure-20261023`。正式啟用唯讀技能資格提示；法師壓力策略完成實作與對照，但表現退步，僅保留開局前 F11 選用的 Pressure EXP。預設保持 Classic，不能把本片稱為平衡改善。

## 操作與範圍

開啟 `tools/terrain/launch_unreal_forest.ps1`。F4／F5 選雙方職業、F7 切流派、F9 選 AI 風格，F11 在開局前切 Classic／Pressure EXP；F3 開始，Tab 選敵，F10 啟動對手 AI，F8 結束。WASD、左鍵移動、右鍵旋轉、滾輪縮放沿用。技能列顯示目標、視線、射程、資源、移動、讀條等實際受阻原因，查詢不消耗資源、RNG或記錄假操作。

WoW 式反應與反制窗口、RO 六素質 Base20／Job10 同成本模板保持原規則；天堂長期收益、正式升級、裝備卡片、獎勵保存未接入。

## 驗證與固定對照

- `build05.txt`：最終 Unreal Development Editor 建置成功。
- `automation02/index.json`：21 項原生規則／AI／時序回歸 Success，0 failed、notRun、test warnings；後續只改場景接線與可見測試，純規則／AI來源未改。
- `matrix01/index.json`、`comparison-144/`：144 局完整回放一致；36 個 v1 案例與歷史 core／RNG／動作／攻防／資格／位置完全一致。每版72局，六法師流派、三劍士風格、兩角色／出生位置、兩seed，120秒或死亡。
- `tools-tests02.txt`：39 項工具測試 PASS；包含原始bytes hash、case身分及UTF-16LE拒絕錯配測試。
- `visible03/index.json`：最終可見 Unreal MouseControls、MageStatus、TacticalAI 三項Success，0 failed、notRun、test warnings。六場實際導航／合法技能對練全部記錄Pressure EXP，結束後原生F11切回Classic；HUD受阻→回復→讀條流程通過。原生InputKey及同一AI adapter，並非自然OS鍵鼠。21份新鮮產物封存；主控檢視Resource、Recovered及法師保守對練三張實際截圖。
- `delivery-binding.json`：最終來源、DLL及新鮮可見證據hash；矩陣後僅Scene／HUD／可見harness改動，明列差異，不冒稱矩陣使用最終DLL。

|固定指標|Classic v1|Pressure v2|
|---|---:|---:|
|法師勝／敗／超時|30／42／0|8／64／0|
|資源不足存活時間比例|28.28%|47.07%|
|回復開始／完成|255／208|233／146|
|回復被打斷|10|67|
|成功主傷害施放|413|263|
|成功逃生位移／資源成本|0／0|97／14,550|

完整定義與各流派見 `comparison-144/report.md`、`analysis.json`。獨立reviewer重新統計全部144份原始事件：目前掩體點的「柱體相反側」判斷不等於射線被遮蔽，增加移動時間卻經常沒有安全回復窗口；額外位移消耗也壓縮主傷害。因果比例未做隔離實驗，不以這批固定樣本宣稱真人勝率或所有法師風格平衡。後續須先處理可見敵位下的實際掩體安全與位移收益，再決定是否晉升。

## 失敗保留

`visible01` 因Tab輸入未派送即斷言而失敗；`visible02` 已成功選敵，但支出harness要求再施放已付不起的第7技能而timeout。修正為合法消耗後出現resource即可驗HUD，再等待recover當下合法才按Six；未改資源或刪斷言。原log、報告及截圖保留。

首次報表解析以UTF-8讀取UE UTF-16LE header，拋出 `SyntaxError: Unexpected token`，尚未建立輸出目錄；修正沿用既有BOM解碼，同時仍以原始bytes驗hash，新增拒絕轉碼後hash不符測試。144原始結果沒有重跑或覆寫。

三個早期P2（移動期限額外等待反應、低比例但足額資源錯過控制追擊、報表case身分綁定）修正後獨立ACCEPT。後來的策略品質退步保留為實驗限制；獨立reviewer ACCEPT Classic預設／EXP選用的有界交付決策。最終接線與證據審查、CI及遠端還原另記交付收據。

最終本機技術sign-off **ACCEPT**，詳見 `review.md`。PR：[8](https://github.com/monkey1sai/runehaven-ro/pull/8)。`remote-restore.json` 記錄2fc3777全新clone的365 LFS／1874 raw，共538110350 bytes全符；2673 tracked clean、獨立cache、無reference/alternates、fsck PASS。後續僅封存審查與還原收據，程式及驗收產物未再改。CI及最終合併狀態以PR實際讀回為準，不能用本機PASS代替。

## 授權與交付

Destination：既有private `monkey1sai/runehaven-ro`，base main；Purpose：依使用者逐片真實驗收後合併。Allowed：本機範圍編輯／測試／可見UE、commit／push任務分支、建立更新PR、必要CI、空cache完整clone/LFS還原、精確head正常squash merge及fetch讀回。Data：本作程式、原創資產與測試證據，不含.env、憑證、工具安裝或cache。Forbidden：force/admin bypass、公開切換、全域權限變更、部署、付費與未授權刪除。Stop：必要驗證失敗、未解阻斷問題、base/head漂移或實際平台限制。

遠端保護API在PR7讀回403，未宣稱已強制保護；本repo單人維護例外不要求第二位人類review。自然OS鍵鼠、人耳音效、新舒適度及本片FPS未驗，不能由scripted PASS代替。自己的worktree有本機周邊檔及可玩建置，保留；未刪共享配置、依賴或主工作區既有修改。
