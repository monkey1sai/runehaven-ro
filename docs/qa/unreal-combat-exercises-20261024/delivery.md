# 片1交付紀錄

目的地 private `monkey1sai/runehaven-ro`，branch `feat/combat-exercises-20261024`，base main。使用者要求逐片實機驗收、合併main後才下一片；本輪只交付GDD23片1，片2／3待本片合併。

## 本機證據

- build06成功。新判定器的5項測試加既有23項，共28成功；Web build成功。
- 最終DLL `0D6617EE2CB7A6EB07701649CE7F6687DE7F72ADB9E4B59AE604F206786ED222`：visible07 MageStatus、visible08 V2、visible09 Exercises各1成功0失敗。
- visible05 EscapeValue獨立1成功0失敗，DLL `3D42712AE701790B75F7472885AACA14468176964471F857AF7F48E239B130E7`；其後只有同檔MageStatus harness的截圖暫停流程調整，EscapeValue與產品邏輯未再修改。
- visible02 MouseControls自身成功，後續共用場景模式污染使整組FAIL。此限制與截圖停頓、所有失敗收據保留，見README。不宣稱combined suite、自然OS輸入、人耳或FPS通過。
- 封存校驗：55 source/data、136原始產物hash全符；三個目標實際事件與成功摘要一致。完整log的引擎環境警告不等同本次遊戲功能錯誤。
- 獨立source／harness與最終本機交付ACCEPT：reviewer獨立重算55來源／136原始產物、10變更檔及164 staged檔（28LFS／38,829,580bytes），並核對事件與畫面；沒有阻斷問題。精確commit及遠端gate另核對。

## Git與還原

此提交為內容與本機證據候選。PR完整head、CI、遠端保護讀回、空LFS cache完整clone、最終獨立核對與MERGED／main可達性均需另讀回，未完成前不得以本機PASS替代。後續封存文件及PR為最終狀態入口。

### 2026-10-25 內容版本遠端核對

- PR：[11](https://github.com/monkey1sai/runehaven-ro/pull/11)，內容head `0f80bc07ad8188c436cb5126b0d0d0dd934e113b`，base `cda8a040e3e31da5ab16fdd0524f018e3f57eb74`；同head三項CI SUCCESS，run `40086842738`。完整讀回見 `remote-pr-content.json`。
- 精確內容獨立ACCEPT：164檔／28 LFS／38,830,188bytes，source／runtime binding無漂移；沒有新增阻斷問題。此數字與前次stage差異只有三份Markdown的審查紀錄。
- 使用者於2026-10-25明確核准 `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0` 完整clone／LFS後才執行；之前的自動審批拒絕沒有繞過。
- 全新完整clone內容head：3313 tracked、729 LFS／2126 raw、682117370bytes逐檔雜湊全符；獨立LFS cache、沒有reference dirs／Git alternates、checkout乾淨、`Git LFS fsck OK`。完整清單見 `remote-restore-content.json`。
- 還原獨立ACCEPT：reviewer重新計算每筆工作樹與729個自有cache物件SHA256，並跑Git fsck；數量／bytes／commit與收據一致。完整審查界線見 `review.md`。
- private repo與base未變、CLEAN／MERGEABLE、0 review threads。main實際 `protected=false`，保護明細API先前403，沒有改公開狀態、方案或保護；不宣稱強制保護已啟用。本repo單人維護例外仍以獨立技術審查與CI交付，不偽造GitHub counted approval。
- GitHub現有兩個moderate開發依賴告警（@vitest/mocker，#10／#11）未由本片引入。來源未使用受影響的public mockerPlugin／interceptorPlugin，Vite綁localhost、Vitest為Node run；本片未修改依賴或server配置。獨立複核未發現本片新增阻斷；沒有宣稱告警已修復或完成全面安全審計。

此文件提交僅封存遠端還原與交付狀態，不改產品／測試邏輯或原始runtime證據。文件提交後須再確認最終完整head的CI、同一獨立clone還原與最終sign-off，正常合併後讀回MERGED／main可達性；最終結果以PR與後續任務入口為準。

## Authorization Envelope

- Destination：private `monkey1sai/runehaven-ro`，本片短期分支，PR base main；本機本session專屬worktree及新獨立還原資料夾。
- Purpose：交付可重玩演練，驗證遠端可恢復，再依序進行下片。
- Allowed operations：必要本機編輯／build／可見UE、明確stage／commit、push本片分支與LFS、建立／更新PR、讀CI／review／protection、完整clone／LFS核對、條件齊全後正常squash merge。
- Data transmitted：本片程式、測試、規格、QA文字與截圖；既有private來源及資產在完整還原時下載。憑證僅由既有provider使用，不讀出或提交。
- Forbidden：force/admin bypass、刪分支／worktree、公開切換、付費、deploy、全域設定／ACL／trust／secret變更，或開始未納入的成長／發獎／保存。
- Stop conditions：未知base/head漂移、阻斷缺陷、未通過驗收／CI、restore不符、實際遠端限制、平台要求新增具體授權。

## 保留

shared main的AGENTS.md／交接.html、共享依賴及其他QA保持原狀。本session工作樹仍承載後續已授權片2／3及未追蹤交接證據，暫不清理；不以合併即刪除。配置內容讀取被自動核准拒絕，沒有繞過；本輪配置一致性未重新核實。
