# 120 秒長局診斷證據

規格：[GDD20](../../gdd/20_unreal_long_duel.md)。本片先保持玩法與AI政策不變，延長相同396局至死亡或120秒，重算資源／HP帳與反制後5秒追擊。沒有正式升級、裝備卡片、獎勵或保存；沒有外部Git操作。

## 已完成

- `build-01.log`：長局比較確實編譯並運行；此時新可見測試TU尚未納入舊建置清單，詳見execution-notes。未修改傷害／控制／AI。
- `node-tests-01.log`：6項人工事件fixture通過，覆蓋資源邊界、同刻順序、過量傷害、死亡截尾及非法帳務；另已重算舊396局的全數資源／HP帳。
- `baseline72-check.log`：新長局前72基線完整帳務與30秒四種trace前綴一致；只是中途檢查，不代替完整396局。
- `source-baseline-manifest.json`／`source-baseline/`：本候選49檔來源／資料／DLL保全；獨立讀回hash一致。
- `review.md`：規格、候選來源、離線396局及可見六局最終獨立技術sign-off ACCEPT，無本片剩餘阻斷。
- `comparison-396/verification.json`：396局完整回放、原30秒四trace前綴、資源／HP帳與來源核對PASS。132玩家死亡、245對手死亡、19超時；詳見 [平衡觀察與決策](balance-findings.md)。
- `build-03.log`：新可見測試實際編譯成功；`automation-03/index.json`：LongDuels Success，0errors／0warnings，453.94秒wall-time（包括截圖暫停／準備）。
- `visible-six/`：六局原始事件、20張PNG及重新核對的profile／雙方AI／資源HP帳；[驗證摘要](visible-six/verification.json)。
- `interactive-restored.json`：互動UE已恢復PID65952，Runehaven視窗Responding=true，使用本worktree專案且無automation參數。worktree含未提交成果而保留，未執行push／PR／merge。

## 可見原生驗收

玩家固定進攻型，法師INT40、劍士STR40，對手法師INT40，seed1；六局合法AI在既有森林與導航執行。開始、到達30／60秒及結果截圖均有明示暫停，核心時鐘凍結斷言通過；非截圖階段遇pause／fault即失敗，沒有自動豁免stall。

| 玩家→法師對手 | 對手風格 | 實際戰鬥時間 | 結果 |
|---|---|---:|---|
| 法師 | 進攻 | 116.493秒 | 對手死亡 |
| 法師 | 保守 | 120.000秒 | 正常時限結束 |
| 法師 | 誘騙 | 92.191秒 | 對手死亡 |
| 劍士 | 進攻 | 31.602秒 | 對手死亡 |
| 劍士 | 保守 | 41.002秒 | 對手死亡 |
| 劍士 | 誘騙 | 27.008秒 | 對手死亡 |

截圖：[法師60秒](visible-six/bout-0-60000ms.png)、[保守法師120秒結果](visible-six/bout-1-result.png)、[劍士對誘騙法師結果](visible-six/bout-5-result.png)。完整六局均列於visible-six/manifest.json；manifest SHA256為 `AFCC9C56FEA90068DA5305DA93B3120BF44B8F0EB093171EB58E62AF594195F6`。

## 來源、失敗及未驗界線

`automation-01`／`engine-01.log`：Contracts及LongMatrix396均Success，0errors，但33個UE背景連線timeout warnings。比較場地為固定2D柱體幾何，不當成UE森林導航。相同實作分段回放只證明確定性，不是獨立公式oracle或真人勝率。

離線使用build01及49檔source-baseline，manifest為 `7D3361AA6D4E743B0EB73E4653DB18BAAF5B5B1AFB714DBB6C5511D0EC7B147A`。可見使用build03及50檔source-visible，manifest為 `8A43DE4F739BCFAEA9C340149C71061094F68277434543E7E1437144C6E7627A`、DLL為 `24BE59816CB581918E3D3F182C8714C741A343E8317D767275C757F3DFE165E6`。二者不是同一binary；差異為測試補強與新測試連結，玩法來源保持原樣。

automation02零執行及build02編譯錯誤均保留，[原因與恢復](execution-notes.md)有完整紀錄。自然OS鍵鼠、人耳音效與本輪FPS重測未執行。前片已通過的效能值與歷史FAIL保持原樣，不用這輪離線計算速度替代FPS。戰鬥平衡仍有法師策略及資源提示缺口，不把本片技術PASS說成產品已平衡。

## 可重現命令

```powershell
node --test tools/unreal/duel-diagnostics.test.mjs
# UE automation: Runehaven.Comparison.Contracts+Runehaven.Comparison.LongMatrix396
# 可見 UE automation: Runehaven.Scene.LongDuels
node tools/unreal/analyze-long-duels.mjs <Saved/LongComparisons/run> docs/qa/unreal-duel-v2-20261023/comparison-396 <new-QA-output> docs/qa/unreal-long-duel-20261023/source-baseline-manifest.json
node tools/unreal/verify-long-visible.mjs <Saved/LongDuels/run> <new-visible-QA-output>
```

分析工具只做本機讀取、核對及寫入新的證據目錄；若目錄已存在或來源漂移會拒絕，不覆寫既有結果。
