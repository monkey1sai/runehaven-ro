# 法師戰術對練入口與戰後復盤

範圍依[GDD31](../../gdd/31_mage_practice_and_recap.md)：既有混合A/B、五策略對手、玩家手動對練、被動關鍵交換紀錄與同設定重開。單一worktree／PR；背景Unreal，不啟動前景。未修改戰鬥公式／策略算法；不接正式獎勵、XP、裝備卡片或保存。

## 操作

- 戰前按M或點左上對練面板進入；點Mixed A/B或按B切換配點，點策略或按G循環control／reserve／recovery／followup／combined。
- 配點皆花費135／139，剩餘4；只換玩家配點，對手固定INT40法師。敵人開局自動啟用選定策略，玩家保留WASD／滑鼠移動、選敵及技能操作。
- F3開始／同設定重開，F8結束。戰後F1開既有資源摘要，再按G或點Key exchanges顯示最近兩局的被動復盤。
- 對練中不能改配點／職業／策略／AI／drill／固定練習；戰前按M離開後可繼續Free與自訂素質。

## 證據狀態

最終source／DLL／run／artifact雜湊記錄於`delivery-binding.json`；外部原始紀錄在`D:\agyGame\.local\mage-training-delivery-20261027`。PR／CI／完整還原／合併／清理為後續獨立門檻，最終結果記錄於該目錄的delivery-final.json。

已完成未改DLL的47項原生基線，以及Web242／tools71／Web build。最終build06 DLL `F5D136B02C436E1CA25F50B0E5CFA5D7182E995A93EB384A54DA1AF8FABC260B`：regression06原生50/50；background02 MagePractice與StatComparison 2/2、background03 Feedback 1/1。全部failed／notRun=0且程序exit0。背景GPU為D3D11、RTX4060Ti、1280×720。

background02覆蓋A/B×五策略10設定，人工命令語義的InputKey／產品HUD操作、敵方自動策略、兩局凍結復盤與同設定重開。config9 combined/B實玩有回復與成功打斷，但burst窗內主法術launch=0、未填滿窗口=1；不隱藏失敗或據此判定勝敗原因。practice-audit.json由raw core／trace重算上下文、索引與統計，10設定通過。原生Training另驗manual取消、敵方打斷及observer有無兩份core／RNG／trace相同。

摘要開啟時戰前面板與hitbox隱藏，中央guard鎖定設定；G切復盤頁。摘要階段的M/B排程與capture暫停可能相鄰，故不額外宣稱獨立的非暫停OS鍵盤摘要驗收。初始戰前InputKey與直接selector guard已核對。

## 已保留失敗與限制

- build01：SharedRef API用法錯誤；build02：場景測試同名變數被UE檢查拒絕；修正不降低compiler設定。
- build03第一次申請遭auto-review以一次重試預算拒絕，未執行；讀回適用規則與獨立診斷後，將同一完整命令交回原審批入口獲允許。沒有改工具、設定或權限繞過拒絕。
- regression03：新增重複資料fixture對TArray自容器引用Add觸發assert；改為先複製shared pointer。
- regression04：49/50；第二次回復在滿資源被正確拒絕。fixture先合法guard消耗再測回復取消，不改產品規則。原失敗不算PASS。
- source review的manual取消原因／可見敵方打斷timeline缺口已修；真實Training事件測試與core／RNG／trace有無observer對照核驗。

背景驗收使用Node MCP直接啟動Unreal `-RenderOffScreen`，輸入為真實UE InputKey與產品HUD handler。測試只允許明示的arena positioning fixture，不寫HP、資源、冷卻、RNG或勝負。這支持背景遊戲邏輯與GPU畫面；自然OS輸入、喇叭可聽聲及FPS分列NOT_RUN，不宣稱人類PvP平衡或原作完整行為。

復盤是可見事件順序，隱藏敵方事件與skillId／學派／資源不進玩家畫面。invalid／gap／malformed會顯示UNKNOWN；burst只計核發半開效果窗內的主法術launch，不能當成因果勝敗或流派排行。
