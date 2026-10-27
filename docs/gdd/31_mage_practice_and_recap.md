# GDD31 — 法師戰術對練與戰後復盤

使用者接受2026-10-27建議後授權本片實作。基線PR19／origin/main `2bc245084bcc2ef8dde0560a49ac2f61f730d084`。單一writer／獨立worktree／單一PR；背景真實Unreal，不開前景；獨立審查、同head CI、完整還原後合併main並保全清理。正式獎勵、保存、XP、裝備卡片、戰鬥公式及AI策略算法不接。

## 採用與範圍

沿用RuleBook核發、`custom-comparison-v1.json`的magician custom-a／custom-b（spent135／budget139）、`mage-strategy-v1.json`與原SetAI、現有Scene／HUD／F1兩局摘要。原有六素質編輯器與Free／固定練習不改規則；不新增依賴。新增薄的法師練習設定與被動事件復盤，不能由UI寫入HP、資源、冷卻或結果。

## 玩家入口與生命週期

- 新增戰前法師對練入口（M與可點按鈕）。預設仍為原Free training；明確啟用後固定雙方法師、Classic aggressive敵人。玩家全程手動，敵人開局自動啟用已選AI。策略五組：control／reserve／recovery／followup／combined；control傳null，候選沿用前片實作，不調係數。
- 戰前可點混合A／B與策略循環，鍵盤B／G提供相同路徑；即時顯示配點、成本、策略名稱及行為提示。兩配點由既有資料核發，不能以硬編碼免費點數代替RuleBook。進入／切換會明示選定混合配置；離開對練保留目前合法配點供Free使用。
- 對練中不允許改配點、策略、職業、風格、v4、固定練習或切換AI／drill；F8正常結束、暫停與恢復仍依原契約。對練戰前切換固定練習須先離開M；其他Free路徑不受影響。新選單不能造成世界點擊移動。
- F3或現有Start按鈕開始／同設定重開，重建正常戰鬥狀態及原seed1。設定與最近兩局只存記憶體；不寫檔保存。自動開AI必須走既有SetAI正常資格與事件路徑，失敗即fault，不降為靜止對手冒稱成功。

## 被動復盤

- 保留既有`RH-FEEDBACK-v1`與兩局summary不變，新增獨立版本`RH-MAGE-NOTES-v1`。F1開摘要後G／按鈕切換關鍵事件頁；新一局不清除前兩局完成紀錄。紀錄為不可變序列化副本，後續選單變動不能重標舊局。
- 摘要期間隱藏對練選單及hitbox，M／B及直接Select入口一起鎖定；G只切復盤頁。F1關閉復盤後才可修改下一局配置，F3仍可同設定重開。
- 僅讀權威事件、自己核發技能metadata及事件當刻可見性。新observer不讀敵方資源／CD／隱藏位置／AI pending，不向玩家暴露raw snapshot。敵方隱藏事件刪除；自身施法、取消及資源實回可知；隱藏敵人造成的自身取消可記原因，但不能補出隱藏施法者資訊。
- 依stable core index去重並檢查連續與單調時間，unknown／gap／malformed不補零。復盤列自己的成功／空打斷、回復完成／取消及取消原因、burst後frost／fire launch與未接主法術窗口；效果窗從自己burst launch至核發duration、死亡／終局截尾，半開期限，拒絕計同毫秒到期launch。
- 顯示最後五個已觀察關鍵事件（時間、自己／可見對手、自己的技能key與安全結果／取消原因），包括可見承傷、打斷、回復與死亡。敵方skillId、學派與資源不進復盤；敵方列只顯示可見交換類型。這是發生順序，不能宣稱某次決策導致勝敗、推測可避免死亡或評定流派強弱。沒有觀察到的敵方事件顯示觀察限制。
- 復盤只納入正常完成的Free／對練局（victory／defeated／timeout／stopped），fault不加入。F1與G不推進時鐘、不支付資源。舊summary的setup equality納入對練mode／strategy／mixed選擇，避免不同策略被標Same setup。

## 完成條件

1. 規格獨立預審；原生47項基線成功，修改後相關原生單元／場景、Web與tools及build通過。
2. 純設定測試：來源版本／缺項拒絕、兩配點合法成本、五策略control-null、所有不合法job／style／policy被拒絕；不改舊SetAI算法。
3. 純復盤測試：真實issued metadata、半開burst／同ms順序／死亡截尾、成功與空斷、恢復與取消、hidden redaction、duplicate／gap／時間漂移／malformed UNKNOWN、完成一次與不可變紀錄。另以正常Training合法行動生成事件，核對被動observer不改core／RNG。
4. 背景GPU透過實際HUD點擊／InputKey完成進入M、A/B、五策略、啟動、選敵／移動／施法、鎖定設定、結束→F1→G復盤、同設定重開、暫停恢復與離開M。保留可定位source／DLL、core／training／notes、輸入紀錄及截圖，獨立核對復盤與原始事件，回歸既有Feedback／StatComparison場景。背景不冒稱自然OS輸入、人耳或FPS。
5. 最終候選獨立source／runtime review；PR三CI／完整Git與LFS獨立還原與審查；合併後tree／main CI確認；完整備份QA、Binaries、Saved及非秘密config並核對雜湊後非force移除本片worktree。共享main修改／依賴／其他worktrees／refs保留。

## 授權與交接

worktree `D:\agyGame\.worktrees\mage-training-20261027`；branch `codex/mage-training-20261027`；外部證據 `D:\agyGame\.local\mage-training-delivery-20261027`。Authorization Envelope：Destination=private monkey1sai/runehaven-ro、本片worktree／本機證據、既有明確允許獨立restore目錄；Purpose=本片唯一PR；Allowed=本片實作／背景驗收／branch push及LFS／PR／通過審查CI還原後正常squash merge／main核對／保全後本片非force清理；Data=已檢查來源測試QA、不含秘密；Forbidden=前景、force/admin、遠端刪除、保護權限憑證變更、部署付費及正式獎勵保存；Stop=版本漂移、阻斷review、CI/restore失敗或清理gates未通過。主控唯一writer；獨立唯讀reviewer作技術批准。
