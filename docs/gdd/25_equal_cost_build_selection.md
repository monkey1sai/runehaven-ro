# 片3：九種同成本流派的遊戲內入口

來源為GDD23片3與2026-10-26使用者要求「執行此切片，同時並規劃下個切片」。基線PR13已合併main `13eb5a93a9d61c811bef5953f5220919f1e6d0f1`。本片實作並依既有流程驗收／PR合併；下一片僅規劃，不在本輪實作。

## 玩家操作與範圍

Free戰前／回合結束畫面顯示九個可點擊流派格，F7仍向後循環；保留六集中STR、AGI、VIT、INT、DEX、LUK的0–5索引，再接三混合STR/AGI/DEX、VIT/INT/DEX、AGI/VIT/LUK。F4切換自己的劍士／法師，F5仍選對手職業，F9策略、F11 Classic／v4 EXP、F3開始、F8結束不變。Free預設仍是法師INT集中、Classic。

九配置直接讀既有`SourceData/comparison-v1.json`的concentrated／mixed，順序與數值不另建副本；顯示名稱與簡短取捨另置`builds-v1.json`。六集中40／其他1，混合依現有三向量，各實際spent=135、Base20／Job10的budget=139、remaining=4；兩職業各自job bonus與kit由RuleBook核發。不能把139當已花成本，也不把RO mana映射量當遊戲實際Resource上限。

局中F4／F5／F7／F9不改配置；流派格與預覽只在非running時開放，其他被HUD覆蓋的點擊不得穿透成移動或攻擊。暫停／旋轉時沿用原輸入保護。固定三演練仍強制INT集中、明示固定setup，點格、F7、F4不能改，Free切回後的選擇與重玩均以畫面及已核發profile為準。

## 預覽與規則邊界

新建最小BuildBook adapter：驗證版本、六素質欄位順序、九唯一id、整數合法配點、顯示metadata完整性；以既有RuleBook核發九配置×兩職業，逐筆驗135實際花費。保存不可變核發profile，戰前預覽與Free開始時的player profile完全同一份snapshot；不新寫公式。metadata缺少／非法只停用新九流派功能及預覽，舊六集中Free與固定演練繼續可用，並明示不可用原因，不默默假稱新功能通過。

預覽顯示輸入六素質、職業／等級／成本帳、實際HP／Resource、物理／法術映射量、普攻間隔、物／魔減傷，以及該職業主攻／回能的核發傷害、castMs、cost。傷害為目標減傷與buff前的nominal值，顯示取整或小數一位明示；輸出snapshot保存原始精度。迴避／招架／命中取決於對手與朝向，不在戰前把自己的素質轉成保證機率；不把RO原始ASPD當實戰attackMs。文字取捨不保證強弱或勝率。

沿用Canvas HUD，戰前面板擴為900×340 reference pixels，底部狀態文字收進面板；九格與四操作按鈕用同一layout做繪製／hit-test，1280×720及1024×768各驗，避免與右上演練選擇區或技能列互相搶點。即時戰鬥HUD、相機、移動與音效不擴改。沒有新套件／服務／模型／素材付費或全域設定。

## 完成條件

1. 原始規則、attack、tactics、comparison與既有歷史QA不改。新loader針對缺檔／非法schema、重複id、越界／非整數、非135花費、metadata不對齊設反例；18核發profile與原comparison輸入直接RuleBook核發完全一致。
2. 可見新程序以原生InputKey與既有click handler驗九格、F7循環、兩職業、preview=actual、局中鎖定、結束／重玩、固定演練拒絕與縮放點擊；不得用直接寫Preset冒充九格選擇。截圖新測試明確Pause、驗時鐘不動、一次Resume。
3. 固定場景實際劍士STR集中／STR-AGI-DEX混合各合法主攻，法師INT集中／VIT-INT-DEX混合各合法Frost；保存實際傷害事件、資源扣除、開始／完成時間及核發profile。這是面板接合驗證，敵方減傷／隨機結果與名義傷害分列，不以實測傷害差直接歸因所有配點差異。
4. 跑受影響Rules／AI／Exercise／Comparison契約及既有三演練回歸、工具測試與Web build。沒有改規則／AI，不重跑396或72完整矩陣冒充必要回歸；歷史比較資料逐hash保持。新原生及可見結果須綁定同DLL及來源；自然OS鍵鼠、人耳與本片FPS各列NOT_RUN，無對應證據不得PASS。
5. 獨立規格／程式／最終交付審查，同完整head必要三CI、既有核准clone的獨立Git／LFS還原、正常squash merge、main可達性及tree一致；共享main的既有修改與依賴保留，不以合併自動刪worktree。

## 三系與後續

RO負責配點成本、職業bonus及差異；WoW式GCD／冷卻／控制／反應護欄不因切流派變更；天堂長期成長不在此假造。正式XP、升級、裝備卡片、掉落、獎勵、保存均排除。下一片規劃見[GDD26](26_post_duel_feedback_plan.md)，本片完整交付後才可另行實作。
