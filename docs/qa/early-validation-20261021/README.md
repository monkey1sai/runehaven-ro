# A0／S0 第一輪實作與本機驗證

**實作及作者技術證據已形成；整體交付 HELD_INDEPENDENT_REVIEW。** 本輪依「依照spec 開工」新增隔離研究模組，不啟用正式保存或C0，不核定D01–D06。base `248031de62c35cafa3611e9de612903ae9e2b3be`，branch `feat/early-validation-20261021`，未commit/stage/push。

## 結果

| SPEC出口 | 已執行證據 | 判定／界線 |
|---|---|---|
| A0-01 | 真rAthena job表→`calculateDerivedStats`→凍結profile→私有book；139/112/27帳本、非法輸入及重配量值 | 作者測試PASS；不是全六素質／卡裝／Q1產品採納 |
| A0-02 | 同core霜矢造成214；guard變107；100ms interrupt成本100、鎖frost至4100；空斷不鎖／可轉fire | 作者測試PASS；沿用source core取消owned GCD，不偽裝F1 retain-GCD |
| A0-03 | 一張80×60m圖／真柱矩形、radius350mm、20ms axis movement、start及launch LOS/range、swept碰撞 | 作者測試PASS；不是全導航／任意形狀或完整可玩畫面 |
| A0-04 | 同seed1／固定命令／10秒，direct與30/60/144Hz全snapshot/events比較；另驗19→20ms移動取消反例 | 作者測試PASS；combat RNG counter0，不冒稱hit/crit；是時鐘分割，不是GPU實測FPS |
| A0-05 | 真perception→InterruptPriority arbiter/BT→同core，offline／timeout／invalid回覆；三actor owned companion | 作者測試PASS；未接外部模型，不聲稱其餘五指令／完整TTL protocol已驗 |
| S0-01..04 | 真repository與coordinator；memory底層故障注入、kill/consume/lost reply/retry/recover/death/舊session | DOMAIN_PASS，非真戰鬥掉落融合 |
| S0-05 | 真IndexedDB：revision0→1→2、關閉abort死亡、重開保持carry900/450/CD、receipt replay、death3 | PLATFORM_PASS，本機Chrome限定；不宣稱所有crash/磁碟/quota情境 |
| S0-06 | 同origin兩分頁真Web Locks：第二只讀、釋放交接、舊token拒、無locks仍只讀 | PLATFORM_PASS；無BroadcastChannel假鎖 |
| 完整A0／正式保存採用 | 適用獨立審查未啟動，native管理工具仍未暴露且新review禁止 | **HELD**；作者不能自證獨審 |
| C0／完整F1／經濟／素材／正式遊戲視聽 | 未執行 | NOT_RUN，沒有由技術實驗推定完成 |

現有25＋採用109＋新增30＝**164 Vitest PASS**；3 tools PASS；TypeScript/Vite build PASS。study未接main入口，build主要證明型別與既有app建置；A0另由Vite SSR執行、S0由真browser匯入。LSP明細見receipt，不把hint叫error。實際執行綁定在[validation.json](validation.json)。

## 可讀證據

- [A0 runtime](a0-runtime.json)：四反制對照／四種時間驅動／三模型失效的實際snapshot與事件。
- [S0 platform](platform.json)：browser155.0.8059.80、loopback origin、兩頁取得鎖／唯讀／交易及恢復結果。
- [S0 可見Chrome截圖](platform-summary.png)：本機隔離測試頁，不是正式遊戲或部署驗收。
- [原始採用與SPEC固定清單](input-manifest.json)：15個候選source/test/lock與25份v0.3.1文件。`inputs/v031`只是固定閱讀證據，其原相對links不宣稱可從snapshot導航。
- [作者回看與取捨](author-readback.md)：不是independent review。

## 主要changed paths

- `src/config/archStudy.ts`、`src/systems/archStudy/{profile,space,world,companion}.ts`。
- 採用`src/systems/pvp/`、`src/data/pvp/`、`src/ui/pvp-clock.ts`；只修改core增加optional eligibility／movement cancellation，原SourceDuel資格與回歸不變。
- `src/systems/saveStudy/{types,repository,coordinator,indexedDb,lease}.ts`。
- `tests/unit/{archProfile,archWorld,saveStudy}.test.ts`、`tests/fixtures/`、`tests/browser/saveStudy.{html,ts}`；memory故障注入器只在tests，非產品假repository。
- 本地實驗DB只用`rh:save-study/v1/browser-*`；不讀寫玩家正式保存。

## 執行命令

在本worktree使用既有Node22及node_modules：

```text
npm test -- --maxWorkers=2
npm run test:tools
npm run build
```

本機S0：Vite只listen `127.0.0.1:5191`；以既有隔離Playwright開`/tests/browser/saveStudy.html`，執行[實際browser腳本](browser-run.js)。該腳本包含本次機器輸出位置，重跑需換成自己task的截圖路徑與新study DB，不把本機路徑當可攜身份。沒有安裝／production／外部模型操作。

## 原始失敗不抹除

1. profile9／world11／save7 placeholder RED與browser NOT_IMPLEMENTED已保留，之後實作GREEN。
2. TS tuple narrowing與test find未排undefined造成build失敗，依原型別修正；沒有改tsconfig降低strict。
3. 移動取消依advance分段錯記0或19ms，新增反例後固定20ms，保留RED。
4. 舊commit回覆遇到新revision誤清pending，新增反例後維持paused直到recover，保留RED。
5. 真launch-LOS移除mutant與receipt-before-revision反轉mutant各造成預期assertion FAIL；原code SHA不變。總測試曾誤掃入mutation副本（含缺lock的副本catalog）；只將本task的20份測試副本改成`.evidence`副檔名保留bytes，未改Vitest設定。正本完整164重新PASS；原總測失敗不算PASS。

## 未解除門檻

下一必要交付步驟是適用獨立唯讀審查，仍受既有no-new-review與native tool exposure阻礙；未偷偷啟動其他CLI/model、不重設review預算或將NOT_STARTED改成失敗。舊classic writer與SPEC writer保持原狀。未做遠端CI、commit/push/PR、正式產品採用或release。
