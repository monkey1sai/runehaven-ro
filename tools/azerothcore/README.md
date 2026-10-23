# 固定 AzerothCore PvP 來源工具

核心固定為 `monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`。資料為 `wowgaming/client-data@dbc_sql_v1` 的 `AzerothcoreDBCToSQL_INSERT_IGNORE.zip`，8,409,274 bytes，SHA256 `2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d`。來源類型為 `AC_SQL_EXPORT`，client 12340 原始 bytes 尚未認證。

## 離線匯入

先閱讀 `import_sql.py --help` 的參數；以既有 ZIP 與 `data-lock.json` 做串流資料解析，從不執行 SQL。測試使用 Python 3.12 標準函式庫，無新增套件。原始完整 ZIP 保留於 `.cache/azerothcore-data/dbc_sql_v1/source.zip`，不隨產品分發；本次額外下載授權兩次已用完，這些指令不下載資料。

```powershell
& 'C:\Program Files\Python312\python.exe' -B tools/azerothcore/import_sql.py --help
& 'C:\Program Files\Python312\python.exe' -B -m unittest discover -s tools/azerothcore -p test_import_sql.py
```

匯入結果 `src/data/pvp/generated/ac-sql.json` 保存 10 筆所選技能、必要依賴、來源表／schema digest、匯入器版本與 canonical digest。保留 zero、缺值、負值 sentinel、unsupported 的區別。未引用的 difficulty dependency 不擴張為全表語意驗證；選定依賴缺失會失敗。

## 有效技能生成

```powershell
npm run generate:pvp-data
npm run check:pvp-data
npm run check:pvp-data -- --verify-sources
```

生成器使用 UI 與測試的同一個 `getCatalog()`；Node 22.22.0 已驗證。正常生成先核對 `.cache/azerothcore-effective/<source-path>` 中全部 607 檔（54,891,939 bytes）的長度、SHA256 和 Git blob，之後才原子替換 `effective-catalog.json`。`--check` 不寫檔，預設驗 data／code／lock／audit artifact／digest；加 `--verify-sources` 才主張已核對離線來源。獨立必要來源清單及949份更新的相關 receipt 集合也必須完整。快取缺失、內容漂移、危險路徑、未知參數或必要技能未能啟用時拒絕生成，不覆寫舊產物。

`effective-source-lock.json` 記錄固定 configuration、每個所選列及必要 join 的人工稽核基準、來源操作次序與檔案雜湊；`db-update-audit.json` 記錄 pinned tree 下全部 949 份 db_world update 的唯讀掃描。全數曾核對 Git blob，但僅相關 source body 留快取；SQL 未執行，未宣稱完整資料庫 runtime 或 migration marker。所選技能的 DB／程式修正為 identity；此結論只適用鎖定來源與下列情境。

施法資格另固定 `conditions`／`spell_area` base、ConditionMgr 與 CheckLocation 路徑：所選10技能在base和949updates沒有Source17施法條件或spell_area限制；原始RequiredAreasID=0，only-flying／not-in-raid／not-in-arena旗標均未設。這是選定資料的靜態來源證據，不是所有技能／地圖或運行中資料庫保證。DB overlay loader 的數值覆寫及空字串保留語意也有來源鎖；因所選IDs沒有覆寫，投影為identity。

情境為 SCRIPTS=none、個別 override 關閉、MODULES=none、無外加 CMake hook／動態載入，GlobalScript **實例集合**為空。空 loader 加上 SmartTrigger／LFG 的非 GlobalScript 類型構成此範圍的來源證據，不是把「空 enabledHooks 清單」當成停用，也未建置原生伺服器。active spellbook 是固定資格 fixture，不以 SpellClassSet 或未解析的學習表冒稱原生可學性。補充 SkillLineAbility 匯出 13 值與固定 schema 14 欄不合，故不匯入、不補零、不參與資格推論。

啟用技能為 HoJ `853/5588/5589/10308`、Kick `1766`、Pummel `6552`；Polymorph `118/12824/12825/12826` 缺必要效果而停用。未支援的原始列／join 改動會使該技能失去可執行資格。原始 DR 規則與完整來源／測試限制見設計及 QA 報告。
