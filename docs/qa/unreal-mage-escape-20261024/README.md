# 法師逃生距離與資源 — 第二切片

本片在 PR9 已正常合併 main `03fcc685c657ee09d6dca43704954d7eaa668e50` 後開始，分支 `feat/mage-escape-20261024`。規格見 GDD22 B。新增 tactics v4，沿用 v3 掩體；只限制 AI 逃生，手動技能、六素質、技能成本與時序未改。Classic仍預設；F11為Escape v4 EXP。正式升級、裝備卡片、獎勵保存未接入。

## 證據狀態

- build01 FAIL：新增測試缺friend宣告及receipt變數同名，修復後build02/03/04 PASS。原紀錄保留。
- automation01/02各25項Success，0 failed/notRun/test warnings；02包含成功、敵人隱藏、距離變差、預覽消失、合法支出及控制導致到期拒絕，確認零shift command／扣費／RNG。
- report-tools03：45/45 PASS；Web build PASS。工具稽核涵蓋完整版本庫存、唯一pending／反應deadline、提交前拒絕、command結果／實際落點／資源帳及合法終局截尾。
- visible01 FAIL：柱邊碰撞後落點無法留在NavMesh，原測試誤以為存在合法短預覽；提早結束污染後續policy前提。保全25產物至failed-visible01。未改遊戲導航；改為分驗柱邊阻擋、開闊合法側移但不足200cm、真正逃生成功。這是TEST_FAILURE，不能宣稱導航或玩法缺陷已成立。
- visible02 FAIL：(-600,-300)向+Y路線穿過實際樹幹（UE座標-593.852,34.772），獨立review確認場景前提錯誤；具體NavMesh拒絕guard未定位。保全27產物至failed-visible02。改用已驗中央路線(0,-300)向+Y，敵人(350,-300)，合法側向位移距離收益預期181.507cm；不放寬斷言或更改導航，並補早退時回合／policy清理。build05 PASS。
- visible03：4 Success，0 failed/notRun/test warnings；MouseControls、EscapeValue、MageStatus、TacticalAI（六場）。實際側移preview(0,-300)→(0,100)、敵(350,-300)，距離收益181.507cm被AI政策拒絕但玩家HUD仍Ready；成功逃生at6300，(0,-500)→(0,-900)、敵(0,-100)，距離增益400cm、資源830→680。真實掩體LOS及恢復回歸通過。原生scripted，不是自然OS驗收。
- matrix01以同DLL `955AF01DA51B5E5EB1CE630B504A8F60EE2C47D377E8020E8A97BFDFA4E72CAC` 執行，12項Success（11 AI＋144局比較），0 failed/notRun/test warnings。144完整重播、72歷史v3的core/RNG/training/attack/eligibility/finalPositions完全一致。
- `comparison-144/analysis.json`：2009個掩體計畫公開敵位稽核，82個v4逃生plan／execute／command／result／launch唯一配對與反應deadline、實際增益／保留資源全通過；固定矩陣沒有到期拒絕，該分支由adapter六種情境驗證，不能冒稱矩陣涵蓋。
- `delivery-binding.json`：46來源／33新鮮可見產物hash；矩陣和可見執行的來源／DLL相同。內容head的獨立交付審查、同head三項CI及完整遠端還原均PASS；最終交付版本與merge讀回見 [delivery.md](delivery.md) 與 PR10。

## 固定樣本結果

每版72局；六法師流派×三劍士風格×兩角色位置×seed1/7。完整分析見 `comparison-144/report.md`。

| 指標 | v3 | v4 |
| --- | ---: | ---: |
| 法師勝／敗 | 10／62 | 8／64 |
| 資源不足時間比例 | 42.65% | 41.31% |
| 實際逃生次數 | 102 | 82 |
| 逃生總成本 | 15,300 | 12,300 |
| 回復完成／開始 | 128／202 | 127／203 |
| 回復遭打斷 | 45 | 48 |

v4符合門檻並減少支出，但勝場下降，沒有平衡改善結論；因此保留EXP與Classic預設，不修改價格、反應窗口、素質公式或挑選有利樣本。本輪只交付可檢驗的機制與結果，不能把較少消耗等同更強策略。

## 範圍與限制

可見驗收使用真正Unreal renderer、NavMesh、碰撞、規則及原生InputKey的scripted操作；不是自然OS鍵鼠驗收。人耳音效、使用者新的舒適度及FPS本片未重測。固定AI勝負是診斷，不能證明真人平衡或養成公平性。

測試harness限制：Failure(D)會嘗試結束回合／還原Classic，但若timeout時控制器已paused，HandleKey會拒絕處理；不宣稱所有失敗路徑已能自行清理。正常成功路徑會先Resume再收尾；失敗執行與後續污染不可用作PASS證據。

Authorization Envelope：Destination=private monkey1sai/runehaven-ro、feat/mage-escape-20261024、base main。Purpose=依序交付第二切片。Allowed=必要commit/push/PR/CI、全新clone與LFS還原、精確head正常squash merge及fetch讀回。Data=本作程式、原創資產與驗收證據。Forbidden=force/admin bypass、遠端刪除、公開切換、部署、付費、讀出憑證／全域權限變更。Stop=阻斷缺陷、必要驗收失敗、base/head漂移或實際遠端保護門檻。
