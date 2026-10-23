# Unreal 規則移植 2A — Profile／技能資料

本切片接在已通過審查的滑鼠操作之後，依 [GDD 15](../../gdd/15_unreal_rules_port_2a.md) 完成純資料與公式移植。它不代表可玩對練或完整規則時序已完成。

## 候選與來源

- 同一主控專屬 worktree：`codex/combat-greybox-20261021`，基底 HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`；未提交來源由 manifest 固定。
- `tools/unreal/export-rule-baseline.mjs` 直接執行既有 `freezeProfile`、`sixTraits`、`duelKit`，產生 TypeScript 預期。12 份完整來源與傳遞依賴保全在本目錄 `source/`，hash 位於 `unreal/Runehaven/SourceData/sources.json`。
- `SourceData/catalog.json` 是唯一輸入目錄；`/Game/Rules/DA_DuelRules2A` 由它生成。expected fixtures 只由測試載入，C++ 正式工廠不讀 expected。
- C++ `FDuelRuleBook` 驗證版本／schema／值域後核發私有建構、只讀 snapshot 的 `FDuelProfile`；不暴露可寫的來源或已核發結果。使用 double 並保留原始乘算順序與 floor／trunc 位置。
- Profile 涵蓋完整裸裝 derived、ledger、quantities、traits、資源上限，以及兩職含普攻9／10技能的 metadata／effects。裝備、卡片、buff、v2招架及時序核心未移植。

## 實際驗證

- `node tools/unreal/export-rule-baseline.mjs`：229 cases，187 接受、42 拒絕；兩職六種135點模板、139合法邊界、140最小超額、成本階梯、混合配點及schema/actor負例。
- `node tools/unreal/export-rule-baseline.mjs --check`：PASS；catalog、fixtures、來源hash及匯出器hash重現一致。
- `npm test -- tests/unit/pvpProfiles.test.ts tests/unit/pvpMapping.test.ts tests/unit/sixStatPvp.test.ts tests/unit/duel.test.ts`：4個檔案、103 tests PASS，6.07秒（19:01:19啟動；執行輸出由本次工具回傳）。沒有改既有TS公式來迎合C++結果。
- `build-04.txt`：UE5.8.4、MSVC14.44.35222，修正獨立審查發現後 C++ build PASS。
- `import-02.log`：生成 Data Asset PASS。C++ 測試重新載入該資產，完整字串與來源 catalog 相同。
- `automation-01/index.json`、`rules-01.log`：初次 CatalogReject、ProfileParity **2/2 PASS**，0 error、0 warning、0 notRun，0.29秒。187組接受輸入逐欄精確數值相等（沒有epsilon容差），42組非法輸入均拒絕且有錯誤原因；完整技能表與已核發值不被後續呼叫改寫亦檢查。
- `automation-02/index.json`、`rules-02.log`：加入審查要求的衍生量值上限回歸後再次 **2/2 PASS**，0 error、0 warning、0 notRun。目錄結構合法但 `sp=1000000` 的法師最低配點會被工廠以 `Invalid profile quantity` 拒絕，不因目前固定資料較小而遺漏來源防線。

## 修復紀錄

`build-01.txt` 保留初次 UE5.8 API 適配失敗：測試旗標已改為全域 `_ApplicationContextMask` 常數，JSON key 為 SharedString，須明確轉 FString。02建置通過。`import-01.log` 保留 Data Asset 尚未帶 BlueprintType，未輸出至 Python 的失敗；核對本機 PyGenUtil::ShouldExportClass 後修正，03建置及02匯入通過。

獨立審查指出初版漏掉 TS 對 derived quantity 的 min/max/safe integer 檢查。已在核發前補回 HP、SP、物理量值、MATK sum／mean 範圍，04建置及02 automation驗證上述變異資料拒絕。沒有放寬fixture或修改TS來源來通過。

## 限制與續接

2B 尚待移植精確ms時鐘、資源扣除與CD起點、GCD token、DR／解控、打斷／學派鎖、倍率與完整事件／快照重播。它們不能由2A資料一致性推定正確。之後才接場景選敵、v2攻防與三AI。

本次純規則測試採 nullrhi，不宣稱UI／玩家操作驗收；控制切片已有獨立的可見原生引擎證據。正式獎勵與保存沒有接入。現有worktree仍承載未合併成果，保留待後續交付，不刪除或回退。
