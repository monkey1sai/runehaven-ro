# classic 固定來源獎勵切片

來源僅為使用者的 `monkey1sai/classic@103e6f6c9dd83545959d8e87d3f59f8de1f40ef0`。`source-lock.json`記錄14個原始檔SHA256／Git blob；`LICENSE.classic`為來源COPYING，代碼headers允許GPL-2.0-or-later。沒有匯入客戶端或原作素材，亦不據此保證發布權利。

## 重現

重用現有Node22／npm，不需Java／MySQL，也不安裝新套件。把該commit的來源放到新的獨立目錄（不可覆寫舊工作樹），例如先clone再checkout固定SHA；本輪實際使用匿名HTTPS逐檔取回，核對Git blob＋SHA256，raw檔留在任務.local。

```sh
npm run import:lineage -- --source <固定來源目錄>
npm run check:lineage -- --source <固定來源目錄>
npm run test:tools
npm test -- --maxWorkers=2
npm run build
```

來源目錄須有lock列的全部14檔，包含`db/l1jdb_m10.sql`及同commit code/config/COPYING。CLI全數SHA驗過才parse／原子發布；缺檔、壞hash、symlink、錯資料profile或額外SQL更新均拒絕。`--check`只比對，不寫生成檔／下載／補缺來源。`importClassicDirectory`的sourceLock參數是可信內部依賴，供profile loader與受控檔案測試；CLI不提供更換lock的入口。

研究DB profile固定 **M10 baseline、不套update_085／086或optional SQL**。不是「repo存在所以全部資料配置都已驗」；不把本研究profile說成使用者已核定產品版別。保留RO e985006…／WoW 1b4717c…鎖定基線，未改既有模組。

## 實際模組

`src/systems/progression/lineageClassicRewards.ts`提供`classicLevelForXp`、`classicXpGain`、`prepareClassicReward`、`resolveClassicSoloReward`。

- 數值目錄收錄 NPC 45006、45008、45009。未知 ID 會回報錯誤。
- level表100筆／penalty50筆；M10全部545個map rate與76個item modifier，未知map按source回0、缺item modifier按source回1。
- prepare是`setDrop`數值階段，每次呼叫都抽；source的普通怪`onNpcAI`呼叫方須以_storeDroped條件只做一次。本片不實作NPC AI或死亡時機權威。
- resolve沒有RNG，不重抽、不改prepared、不發錢／物／uid／receipt。不含party／hate／pet分配、lawful／karma、pc.addExp帳本與cap、ItemTable.createItem／inventory／dropShare。
- 回傳明示study-only數值候選，0-count仍是原數值結果，不代表可授予物品。source eligibility、mode與持久交易必須由未來真系統驗，不能拿此report當發獎證明。
- SQL dump reader限定4張表／單列INSERT，不是SQL引擎；只對消費的properties拒重複，source裡無關regen duplicate不阻XP/drop匯入。
- 使用dump列序固定entropy tape；原SQL `SELECT *`無ORDER，不宣稱實際JDBC跨DB有同一draw對應順序。資料中的SQL FLOAT字面值以Number讀入，未驗MySQL／JDBC非整數往返。

完整規則與來源呼叫鏈見`docs/gdd/06_lineage_classic_reward_study.md`。Vitest測真模組與真generated data；Node tests用明標合成dump及真暫存filesystem測parser/hash/write流程，不把合成fixture當原server資料。

## 未驗

本切片驗證 TypeScript 數值與固定來源匯入。Java／JDBC、原伺服器執行行為與 Runehaven 正式發獎流程仍待另驗。原始碼與資料匯出由使用者提供的來源目錄讀取。
