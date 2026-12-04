# 第三方來源與授權

## rAthena

生成資料及部分規則改寫參考 [monkey1sai/rathena](https://github.com/monkey1sai/rathena)，固定來源 commit 為 `e985006171d2eb320ee512a653f4c83aea3d81b6`。原始逐檔 SHA256 見 `src/data/generated/rathena-source-manifest.json`；下載鎖定見 `tools/rathena/source-lock.json`。

rAthena 來源包含 Copyright (C) rAthena Development Team 與 GNU GPL version 3 or (at your option) any later version 聲明；原始完整授權保存於 [LICENSE.rathena](tools/rathena/LICENSE.rathena)。本次命名與 GitHub 初始化不重新授權這些來源或衍生內容。

## AzerothCore／封存PvP研究候選

A0採用既有封存候選的PvpCombat、SourceDuel、DR分類、catalog、frame clock及其回歸；本輪未下載新來源。研究pin為 `monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`，原lock與license保存在 `tools/azerothcore/`；完整文字見 [LICENSE.azerothcore](tools/azerothcore/LICENSE.azerothcore)。逐檔採用SHA見 `docs/qa/early-validation-20261021/input-manifest.json`。新RO→研究量值映射、幾何與S0保存不是原WoW技能／官方伺服器證據；公開散布／衍生相容性仍未核定。

本次補齊 PvP 研究場及資料匯入工具。所選技能的數值與 enUS 名稱／階級來自 [wowgaming/client-data 的 dbc_sql_v1 release](https://github.com/wowgaming/client-data/releases/tag/dbc_sql_v1)，來源類型 `AC_SQL_EXPORT`，不是已認證的原始 12340 client DBC。原 ZIP、完整來源 C++／SQL 留本機快取；產品不含技能長描述或其他語系文本。資料鎖見 `tools/azerothcore/data-lock.json`，程式／設定與來源集合見 `effective-source-lock.json`。本輪未核實資料 asset 的散布／商用授權，不由 AzerothCore 程式 GPL 推導遊戲資料授權；相關名稱與資料保留原權利人權利。

## L1J Classic 掉落研究

獨立研究模組依據 [monkey1sai/classic](https://github.com/monkey1sai/classic/tree/103e6f6c9dd83545959d8e87d3f59f8de1f40ef0) 的伺服器程式與 M10 數值。參考程式使用 GPL-2.0-or-later，衍生模組保留同一授權標記及 [授權全文](tools/lineage/LICENSE.classic)。[來源鎖](tools/lineage/source-lock.json) 記錄逐檔雜湊。生成檔保留數值樣本，原始 Java、SQL、角色名稱與遊戲素材留在來源端。此研究的資料公開散布權利另待查證。

## 圖像、名稱與既有工作室文件

本 repo 保存現有原型的 PNG 與工作室文件。現有圖像的完整生成/取得紀錄尚未核實；private 保存不代表其已通過公開散布或商用授權審核。新增素材須記錄來源、工具、版本與可用授權。

Ragnarok Online、RO 與遊戲名稱/角色引用保留原權利人權利；Runehaven RO 是個人非官方原型。本次未替專案自有內容另設公開開源授權，也未購買或變更第三方授權。
