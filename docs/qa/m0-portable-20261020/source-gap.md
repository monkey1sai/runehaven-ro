# 精確來源／持久保全缺口

本清單保留原 Agent B 的固定來源推導與歷史範圍；本輪收斂沒有擴增raw輸入或核准來源／權利。新的完整工具23項與封存重跑以 [receipt.json](receipt.json) 為準，原程序timeout／HELD不變；source-gap.json的原B狀態欄不冒稱新收斂結果。

日期 2026-10-20；builder／Agent B 自測，不是 reviewer 核定。機器清單見 [source-gap.json](source-gap.json)，逐檔 payload 見 [manifest.json](manifest.json)，本輪結果見 [README](README.md)。清單僅由已授權且 hash 相符的 snapshot／source-lock／已封存 metadata 推導；**「未納入」不等於到其他 cache 掃描確認不存在**。未猜測重建、未擴讀 ignored／個人資料、未下載來源或原作。

## 1. 已鎖定的研究來源，不等於原作驗收

| 系統 | 固定身份／本輪事實 | 仍缺 |
|---|---|---|
| WoW | WotLK **3.3.5a (12340)**；`monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`。AC lock SHA256 `334b75c3eeee7df885ce7d99fad343fc8829cbc89bfb375fe549a887d99b8580`；6 完整 blobs／8 excerpts 已逐 SHA／Git blob／行段核對，restore source-check PASS | 合法原 client／選定 native binary 身份、完整 DB/DBC/config bundle、原生 REA 與原作 runtime 對照均未做。模擬器原始碼／synthetic tests 不替代原作 PvP 節奏 |
| RO | `monkey1sai/rathena@e985006171d2eb320ee512a653f4c83aea3d81b6`；lock SHA256 `841438a761412998dbef41a34adad0b746c8a390cfb26bfc98edd44aca93b218`、generated manifest／資料與授權副本已封存 | 24 個 upstream YAML/C++/LICENSE 輸入樹未納入；本輪未讀 `D:/rathena-ref`、未重跑 ETL。前輪 3 生成檔／4 屬性級／11 魔物／7 job PASS 只保留為歷史輸入，不冒充本輪已驗；非 Gravity 官方行為證據 |
| 天堂 | 只有「長期常規累積／稀有掉落期待」產品方向 | 完整版本、地區、DB/config、合法 artifact／研究範圍、授權與 owner 決策 **PENDING**；不自行選版、不把原創經濟標成原掉率 |

snapshot 是 detached dirty 候選的列名 bytes，不是 main 已合入的 PvP 產品；候選 base `82b1644f081dd23d993139a12084dfb1487d86f7`，本 writer HEAD `696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd`。本輪未核定 D01–D06、Q1、F1、source policy 或新版 SPEC findings；凍結 REVIEW-STATUS 僅作歷史輸入，不替 Agent A 判定新狀態。

## 2. Archive 可還原／不可還原邊界

1. **列名 raw bytes PASS**：185 nonignored 檔／4,357,138 bytes，加 source-lock 指定的 6 blobs／8 excerpts，共 199 payload／6,407,408 bytes。另 9 metadata；208 regular members 可由 archive 單獨還原與核對。授權／出處包含 `THIRD_PARTY_NOTICES.md`、`tools/azerothcore/LICENSE.azerothcore`、`tools/rathena/LICENSE.rathena`、`.cache/azerothcore-ref/LICENSE`、`.local/source-evidence/license.txt`；保存授權文字不是另行取得散布核准。
2. **3 個 LFS pointer，不是圖像本體**：每個 pointer 132 bytes；引用物件共 **5,147,205 bytes** 未納入，未 fetch／hydrate／驗 LFS object。名稱雖為 PNG，build 成功也不證明可顯示。

   | Path（`public/assets/illustrations/` 下） | 未納入 object bytes | Pointer 指向 SHA256 |
   |---|---:|---|
   | `key_art/ro_prontera_keyart.png` | 1,916,970 | `2c8d7a9f3fbf4a6c5e847d06b0e186887b6789d83baff6eacf1d49153d020bf4` |
   | `portraits/baphomet_mvp.png` | 1,915,242 | `c254f7fcb6c6ad92a375611c57b0a2d4b9d437f4362e43ca386f73fd7a71bac7` |
   | `portraits/kafra_portrait.png` | 1,314,993 | `e448131a9835a6e2a4931ca396801075ef52c00928d96646ab740c4b6eca3b44` |

3. **AC effective 完整來源未保全**：`tools/azerothcore/effective-source-lock.json` SHA256 `8cd9ab83e25b389084c4687d1be01fdff8f261105e2595d5496a02765a6c173b` 已納入。其 **607 個預期 cache paths／54,891,939 bytes** 未按 `.cache/azerothcore-effective/` 路徑納入。當中 5 個 C++ 的相同 bytes 已另存於授權的 `.cache/azerothcore-ref/`，仍有 **602 個檔案／52,879,010 bytes 的 raw 缺口**。607 個精確 path／bytes／SHA256／Git SHA1 與 5 個 alternate 對照都在 source-gap.json；本輪未自行重排或擴充 cache。`build` 只驗 generated data/code/lock/digest，不能宣稱完整 cached sources verified。
4. **SQL export ZIP 未保全**：期望 `.cache/azerothcore-data/dbc_sql_v1/source.zip`，`wowgaming/client-data@dbc_sql_v1`／`AzerothcoreDBCToSQL_INSERT_IGNORE.zip`，**8,409,274 bytes**、SHA256 `2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d`。鎖宣告 102 members／308,329,460 expanded bytes；7 個選用 member 的精確 bytes/hash 已列 source-gap.json。`data-lock.json` 與 generated `ac-sql.json` 有保存，但不等於 ZIP bytes 或 authenticated client DBC。
5. **949 update receipt 不是 949 source bodies**：`db-update-audit.json` SHA256 `3e2fa7ffb08e4d187cb2da24c9ba2a2d7fe593370aec94c21814a9edac7b282f` 已納入，含歷史 949 verified／534 saved-relevant 宣告；本輪只保全這份 audit metadata，未重讀 949 原 SQL。不沿用為新 runtime／DB migration 證據。
6. **RO 24 upstream inputs**：`src/data/generated/rathena-source-manifest.json` SHA256 `b0458fe2bc2d64465d0695359c99ec5c9a44f406b5ac7e8c418f8108e7144bb9` 列名路徑與上游 SHA256，以及 source-lock 所列 historical CRLF hashes，皆在 source-gap.json；不猜測 LF/CRLF 重建。授權副本不等於完整 ETL source tree。
7. **不包含 Git／其他 raw**：缺 `.git`（history／index／reflog／原 dirty/untracked 狀態不可由本包重建）、node_modules、其餘 ignored cache／trace／依賴／runtime evidence、原作產物。未納入整個 v2 SPEC，只保留指定 4 份歷史輸入。`protected-files.json` 的 16 筆 hash 是 metadata，**不是**主 checkout dirty AGENTS／交接.html／v0.1 14 檔的 raw backup；候選內 AGENTS 是另一份較舊 bytes。這些外部保護項目不得因「有 archive」就清理或移除。

## 3. 持久性與操作缺口（不由文件授權）

| 閘門 | 狀態／下一個需要的具體安排 |
|---|---|
| 同磁碟可攜 archive／兩個新目錄 restore | PASS，hash 已固定；只支持列名 bytes |
| 持久保存位置、存取權限、保存期限、custodian、容量／成本 | **PENDING owner**；本輪沒有設定 ACL／購買儲存／更改全域設定 |
| 異地備份／容災 | **HELD**；archive、staging、restore 均在同 D 槽 ignored scratch；沒有 upload／offsite transfer，不能抗整碟損失／誤刪 |
| 異地或新機器 restore／定期再驗 | **NOT_RUN**；需有效目的地與外部操作授權後，另固定 archive SHA、空白目的地、工具版本與逐檔 readback |
| 3 個 LFS objects／602 個 effective raw 缺口／SQL ZIP／RO upstream inputs | **NOT_INCLUDED**；未掃原 cache，不推定還在、不下載重建。需 owner 指定合法來源與另行保全範圍 |
| 原作 artifact／素材、SQL/DBC 資料散布、衍生程式授權 | **PENDING**；保留 GPL／notices，公開可讀不推導商用／素材散布權；private archive 不是法律核定 |
| 原B完整工具23項 | 歷史 **HELD／NOT_RUN**：原任務禁刪，當時只跑16／0 skipped。新收斂在自有新TEMP fixture重跑23／23 PASS，另記receipt，不覆寫原B狀態 |
| Python／browser／FPS／人耳／native REA／F1 或存檔產品 | **NOT_RUN**；不啟動 server／瀏覽器，不擴成 M1 |
| 獨立 review／owner 來源決策 | **PENDING**；本次 builder 自測不得代簽，外部操作授權不由文件產生 |

所有原 archive／restore／log 及預期失敗 probe 均保留，沒有清理來製造成功。Git 只交付 QA metadata／文字 logs／唯讀 verifier 與自身計畫；raw 產品包仍留 ignored `.local/m0-portable/`，未 commit/push/PR/merge。
