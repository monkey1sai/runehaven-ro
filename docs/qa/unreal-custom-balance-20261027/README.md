# 自訂六素質同成本比較與有限情境平衡驗證

本片依GDD28，基線PR16／main `6236b38db436a7b201382179088d60928ace1827`。玩家在C編輯器Pin draft as A，編輯B即可看精確核發差異；只在同RuleBook／職業／實際非線性花費相同時標示SAME COST。正式獎勵、保存、XP、升級、裝備卡片及AI策略變更排除。

## 已驗與待完成

- 原生未改基線42項成功；最終DLL build03成功，SHA256 `8118A2478273C61AC7C92AB9BE0F5738D518EE090C340339B2735ABEB9DDB8F5`。
- regression03：44／44原生測試成功。Web：242／242；tools-final03：61／61；Web build成功。這些是各自對應的檢查，不能互相替代。
- background03：真實Unreal 5.8.4／RTX4060Ti／D3D11_SM5，RenderOffScreen，Node MCP啟動，無前景啟動要求。雙職業Pin／Clear／不等成本／Apply／Cancel／重開／preset／換職業／演練／暫停／局中鎖定、兩解析度及四次實際攻擊成功；10張原始PNG。background02另驗既有CustomStats場景成功。
- matrix03：360／360 unique bouts成功，另360次137ms分段重播相同；完整事件重算PASS、72 contexts／288配對差、30組終局統計。63項原生來源／DLL／規則bytes綁定通過。完整報表見[matrix](matrix/README.md)，原始header／summary／360個case gzip與manifest一併保存。

| 實際配置 | 花費 | 施法ms | 實付資源 | 本次傷害 |
| --- | ---: | ---: | ---: | ---: |
| 劍士A：24,15,1,1,18,1 | 135 | 0 | 200 | 213 |
| 劍士B：1,24,15,1,1,18 | 135 | 0 | 200 | 202 |
| 法師A：1,1,15,24,18,1 | 135 | 1951 | 150 | 210 |
| 法師B：1,1,24,18,15,1 | 135 | 1957 | 150 | 204 |

順序STR／AGI／VIT／INT／DEX／LUK。以上四次用於核對配點→核發→實際技能事件與消耗，不能作流派強弱或勝率結論。原始binding／core／trace／comparison／history相互對照見background03；scene-audit.json另做索引與數值核對。

## 背景畫面與證據限制

![法師同成本比較1024](background03/mage-equal-1024.png)

原圖實際存放background03，不另做影像編輯。equal比較圖底部「Reference unavailable - issued source mismatch」來自測試刻意清空ProfileRules並呼叫失敗Pin，再恢復同一pointer後的Status殘留；上方SAME COST、snapshot、reference、後續Apply與實戰皆正確。這是來源失效fixture留下的訊息，不是正常配點操作流程；保留原圖供審查。截圖期間測試暫停時鐘，故可見PAUSED。

場景僅固定攻擊位置及注入來源失效，未改HP、資源、CD或RNG。InputKey等待引擎tick，再由產品action／HUD handler處理；不是自然OS鍵鼠證據。一般OS背景視窗、人耳音效、FPS及Unreal專用MCP bridge連線均未驗。engine啟動log含既有widget等warnings；automation test warnings為0，不宣稱整份log無warning。

## 失敗與修復歷程

- build-baseline：sandbox UBT Trace.uba備份存取拒絕，分類環境失敗；窄範圍host build成功，未改ACL／全域設定。
- build01：TSharedRef呼叫ToSharedRef編譯失敗，直接傳入serializer後build02成功。
- background01：新驗收腳本在同tick送C後立即讀草稿，解析null導致assert。獨立debugger核對引擎事件佇列及舊場景，修正所有C／Esc／Enter／F12依賴為後續latent phase，加入安全guard；build03／background03通過。未改產品輸入或焦點保護。
- 初期分析：Node MCP跨realm原型造成strict比較失敗，改用同realm Node CLI；actor-only施法追蹤錯誤覆蓋瞬發與持續讀條，改actor+skill並處理cancel／cast-failed，保留精確時間／普攻間隔檢查及反例測試。
- matrix01完整跑完，但其後修改測試來源，僅保留歷史診斷。matrix02發現新JSON的CRLF與Git LF契約不一致而中止；原始partial不拼接、不重寫header。正規化JSON至LF，parsed內容完全相同；matrix03用相同最終DLL重新綁定最終bytes。停止本任務舊PID時sandbox CIM拒絕及host Stop-Process null錯誤均保留，核對程序仍存活後以CIM停止exact PID58916，未操作其他程序。

## 平衡判讀邊界

實測結果未支持「所有流派已平衡」：法師對aggressive的12個固定情境，INT40基準為敵死亡6／玩家死亡6；custom-a及custom-b皆敵死亡0／玩家死亡6／超時6；AGI40及DEX40皆玩家死亡12。劍士custom-a三種風格的終局數與STR40基準相同，但aggressive平均有效承傷少115.17，並非所有指標相同。這些是固定策略與配對設定的觀察，極端副屬配置也作為護欄／負對照，不要求它們與主屬配置等強。本片驗證規則、比較工具與差異，不據此盲調公式。

後續若要調平衡，優先把法師相同敵職的擊殺窗口、回復／打斷時機與資源受限時間分開追蹤，再比較混合配點的生存換輸出代價；需要另行設計目標與驗證，而不是把不同敵職或控制事件混成單一勝率。

固定Base20／Job10、所有玩家與固定敵實際spent135／budget139，Classic tactics-v1、玩家aggressive及三種敵風格、三seed、兩出生位置。360 unique bouts另360次137ms分段重播，只有360樣本；72 contexts共288配對差，共享基準不重複計n。

同seed不保證不同配點的相同招式取得相同roll；交換出生位置不交換player優先排程。有效傷害排除overkill，原始傷害另存；paid增減不等於強弱。lowResourceMs只表示存活期間資源低於最便宜非普攻傷害技能成本，不代表當時其餘施法資格成立。迴避／招架／控制／打斷事件覆蓋包含雙方，零事件不能作規則PASS。結果只支持固定設定的描述性比較，不支持純素質因果、人類PvP勝率、v4／裝備成長或全域平衡。

## 封存與遠端交付

delivery-binding.json綁定來源／DLL／全部QA產物；matrix內header／summary／case gzip／manifest支援解壓後原始SHA256核對。原始Saved與native binaries另保全於 `D:\agyGame\.local\equal-cost-balance-delivery-20261027`。

此提交的QA為本機候選；同head三CI、既有核准clone完整Git／LFS還原、獨立還原審查、正常PR合併、main tree／可達性／三CI及非force worktree清理，以本輪外部最終receipt和PR讀回為準。共用main／AGENTS.md／交接.html／依賴及其餘worktree保留。
