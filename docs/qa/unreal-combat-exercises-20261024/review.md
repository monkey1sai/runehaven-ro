# 獨立技術審查紀錄

Reviewer：本對話 `/root/unreal_delivery_review`，唯讀 architecture_reviewer，未參與實作。Diagnostic reviewer：`/root/exercise_runtime_diagnosis`，唯讀 debugger。此為本機獨立技術判定，不是GitHub counted approval或新增操作授權。

## 設計與程式

- GDD23預審原有P2：同次advance中成功／死亡／timeout的優先權不夠明確。規格改為核心事件順序first-terminal-wins、advance截至45000ms、期限當刻事件先於timeout、observer不重入Execute／End，獨立複核ACCEPT。
- 初次source審查ACCEPT：shift於launch保留起點／可見敵位，command回傳後檢查真實落點，暫存只消費一次；重開清狀態。保留原EventVisibility observer；沒有直接寫HP／CD／資源。Free路徑保留，固定演練拒絕配置／AI變更。
- Tab／暫停修正與Fixed setup文案增量ACCEPT：先Resume後Tab，Interrupt前另確認Selected=enemy，不放寬成功條件。
- fixture／截圖修正增量ACCEPT：Exercises透過正常F8/F12還原Free、失敗延遲截圖後清理；EscapeValue在明確階段Pause／凍結clock斷言／Resume，重開確認clock0。沒有每tick無條件Resume，成本150與至少200cm收益斷言保留。

## 失敗診斷

- visible02：debugger核對報表、trace與ControlsMoving圖，確認前測留下mode1；Exercises期待mode1卻實際mode2，phase9等不到Recover。新程序隔離合理；不能宣稱combined suite已修好。
- visible04：debugger找到frame stall直接log，確認保護暫停後harness未Resume的拒絕鏈。不能歸因使用者或特定工具；保留FAIL與效能未驗界線。

## 尚待交付收據

最終本機交付ACCEPT：reviewer獨立重算55 source/data、136原始產物、10個本片變更檔hash，全符；逐blob／LFS比對164 staged檔、28LFS、38,829,580bytes。核對visible09三個結果與核心事件、位移trace、四張畫面及各report；build06僅調整MageStatus一次性截圖恢復，沒有放寬斷言。未發現阻斷問題。

此判定綁定候選來源與stage，尚未替代精確commit、遠端CI、完整獨立cache還原或merge。後續以delivery及PR讀回為準。

## 2026-10-25 精確內容與完整還原

- 內容head `0f80bc07ad8188c436cb5126b0d0d0dd934e113b` 獨立ACCEPT：164檔、28LFS、38,830,188bytes。55來源／136產物／10本片來源及DLL綁定全符；與前次stage差異只為三份Markdown補審查結果。
- 指定clone `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0` 的還原獨立ACCEPT：3313 tracked／729LFS／2126raw／682117370bytes全部重算，包含每筆工作樹及自有LFS cache物件SHA256；沒有reference dirs／alternates，checkout乾淨，`git fsck --full --no-reflogs`通過。
- `remote-restore-content.json` SHA256 `ad4e74b4a603dab7cd13ea36ffbfc48cd98f3e171e10955224b372adb52930c6`。reviewer只讀核對、沒有重跑遊戲或修改clone；無阻斷問題。遠端CI／PR／保護採主控fresh讀回，未冒稱reviewer自行查詢遠端。
- 本次ACCEPT只簽署精確內容head。最後文件提交產生後，另核對僅文件差異、final-head還原及同headCI；不能以內容head審查直接簽署未產生的未來版本。
