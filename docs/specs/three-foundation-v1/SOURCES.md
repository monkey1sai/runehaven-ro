# 來源、現況與主張邊界

核對日期2026-10-20。本次以本機程式／固定文件／manifest為證據，沒有對三個原遊戲執行新的artifact REA或原作runtime。

## 1. 使用者方向與倉庫基線

- 本次user明定：WoW負責每場戰鬥操作與決策；RO負責六素質、職業、技能、卡片及裝備的成長效果；天堂負責長期練功、常規收益、裝備與稀有期待。
- 最新主工作區AGENTS補充：WoW參考限定WotLK3.3.5a／AzerothCore，PvP反制優先；AI同時涵蓋開發創新與遊戲內NPC／夥伴／事件。
- 已用`git ls-remote origin refs/heads/main`唯讀確認遠端與本機origin/main均為`82b1644f081dd23d993139a12084dfb1487d86f7`。
- 本次文件worktree以該commit建立。主工作區原有AGENTS.md修改保留；新worktree的舊AGENTS不代表使用者最新方向被撤回。
- [目前rAthena校準GDD](../../gdd/02_pre_re_calibration.md)及`src/systems/combat/roFormula.ts`比早期[01 GDD](../../gdd/01_ro_core_foundation.md)更接近實際校準行為。早期01含Renewal式HIT/FLEE、LUK額外HIT/FLEE、1.4暴擊、屬性內插及點數升級差異等歷史錯誤／近似，不能因標「定稿」當現行規範。

## 2. WoW來源與PvP候選

- 候選來源：`monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`，WotLK3.3.5a研究。
- 候選產品與報告位於另一個detached且有未提交內容的worktree：`C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame`。本次只讀，不修改、不另寫其current_task。
- 現行52檔manifest：`docs/qa/wotlk-dbc-product-manifest.json`，SHA256 `e09c7c567fb4b33044a52a4b4c036352ba16c7f6026b6429e756507a361f98da`。
- 舊19檔`pvp-product-manifest.json`的SHA為`13bfe4dd2c18cb37ba797a0aa770a3f9487bff06fbbf84c2c5657b21b99b29be`；不能用舊manifest替代52檔。
- 候選P1b以AC兼容SQL export及有效覆寫資料研究10筆技能；6個可執行為HoJ四階、Kick、Pummel，4個Polymorph停用。傷害probe仍為明標synthetic，這不是完整WoW職業。
- 歷史報告記136正式Vitest／23 Node tools／10 Python／build與19個有界可見操作；這些是該候選當時的結果，**本次沒有重跑產品測試**。本次manifest檔與52個檔案是否未漂移由`validation.json`的sourceReadback記錄。

## 3. RO來源與Q1

- 候選來源：`monkey1sai/rathena@e985006171d2eb320ee512a653f4c83aea3d81b6`；固定manifest／source-lock與生成資料在既有底座。
- 目前7個job是novice與六一轉，沒有既有Knight資料；不同武器／技能／卡片有各自未涵蓋區域，不能宣稱完整RO引擎相容。
- Q1設計固定文件：另一worktree的`docs/gdd/05_ro_stats_pvp_mapping_design.md`，SHA256 `81e07c838e198f84d8fa989aaf09f4c740f70784555abd5d35563a47112d0b71`。
- 歷史雙獨立review結論與三finding CLOSED保存於協調看板的`p2-owner-approval-brief.md`及相關reports；owner核定仍PENDING、產品實作NOT_RUN。原review僅適用Q1，**不適用本次新增F1、經濟或存檔設計**。
- Q1定義有界量值、私有actor probe、封閉role/book、signed deferred及有限W1反制情境；本SPEC保留其地位，不冒稱既有SourceDuel已有growth注入。
- 本SPEC F1的新haste、命中／暴擊壓縮、有界防禦、資源生成與cancel policy全標為original-design，須另審查／核定。

## 4. 天堂與長期收益

目前方向與較早程式來源研究不足以固定完整天堂版本、地區、DB／配置、掉落／XP／死亡／交易行為。曾定位的source repo或commit不等於原作行為已驗證。

因此本SPEC的XP曲線、怪物收益、p=1/50／1/500／1/5000、商店價格、重複品用途及無保底是本作候選設計；不貼「天堂原值」標籤。正式要聲稱天堂規則復刻時，先由owner指定版本／合法產物，固定source與artifact／runtime比較證據。

## 5. REA工具與原作證據分離

本機REA6.4.0／Ghidra12.1.4／Temurin JDK21已完成自製1024-byte x64 PE的真實MCP反編譯，輸出`return 0x2a;`、完整Evidence並正常close。測試Evidence為`ev_b217ac53762ba2637ca41e675e8981a4a337292993fe2f80334eebc0b4f2d2a0`；本地setup證據在`D:/agyGame/.local/rea-setup/native/`。

它只支持「本機原生分析工具鏈已實測可用」，不支持「WoW／RO／天堂原作已逆向」。本SPEC既不把自製測試檔當成遊戲目標，也不要求以REA取代普通完整source repo分析。

## 6. 可攜性與授權

上列絕對路徑只是本機來源定位，不應變成CI或正式遊戲依賴。新工程M0應把核定證據按權限做持久封存／可還原驗證，再以repo相對路徑／受控artifact store引用；本輪不拷貝整個dirty產品或取得新來源。

本SPEC是原創設計交付，不自動授予上游程式、資料或素材的再散布權。使用GPL來源的程式／衍生資料時記錄精確license與使用方式，發行前做適用的獨立法律／授權確認；不要把source公開可讀誤當任意商業素材授權。
