# 來源、原創與證據邊界（v0.2.2）

日期2026-10-20。v0.2.2 只做 GD-T1 文件修正；本頁以下 main SHA、M0 盤點、restore／tests／ETL 均為 v0.2.1 舊輪歷史，非本輪重跑。當前 writer 固定點及具名 source-root hash 讀回見 [P2-FIX.md](P2-FIX.md)，不是新原作 artifact REA。實際檔案／基線見 [M0-INVENTORY.md](M0-INVENTORY.md) 及 [m0-evidence.json](m0-evidence.json)。

## 使用者方向／產品基線
- WoW限定WotLK3.3.5a／AzerothCore，優先PvP的操作、反制與攻防交換；RO負責六素質／職業／配裝；天堂負責長期常規累積與稀有期待。
- AI同時涵蓋開發創新與遊戲內角色／事件；模型不直接結算、不阻塞玩家輸入。
- 主checkout最新dirty AGENTS是本輪已讀方向；隔離worktree舊AGENTS缺該節，不代表方向撤回。本輪不修改或順便提交AGENTS。
- main與read-only遠端main為`2e78892d8da58ee8dfb0caaf37cae4729045f335`。PvP候選仍在另一detached dirty worktree，base`82b1644f081dd23d993139a12084dfb1487d86f7`，不是main已有功能。
- [現行校準GDD](../../gdd/02_pre_re_calibration.md)優先於早期01的Renewal／Pre-RE混用近似，並以固定程式與回歸定位。

## WoW來源／候選
- `monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`，不是官方伺服器binary。
- `C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame`唯讀：52檔manifest SHA256=`e09c7c567fb4b33044a52a4b4c036352ba16c7f6026b6429e756507a361f98da`，逐檔hash相符。
- 本輪實際重新核對6個完整Git blob及8個摘錄，於還原副本重跑136 Vitest／23 Node tools／build；cached SQL／DBC原始輸入不因generated檔一致而假稱全部已重驗。Python10、browser、FPS、人耳NOT_RUN。
- 候選可執行HoJ四階、Kick、Pummel；四個Polymorph停用。Damage probe是synthetic；SourceDuel只研究固定qualification與3yd條件，不是完整空間／職業引擎。

## RO／Q1
- `monkey1sai/rathena@e985006171d2eb320ee512a653f4c83aea3d81b6`固定source-lock；本輪以D:/rathena-ref重跑ETL --check，3生成檔／4屬性級／11魔物／7job相符。這是source/database對照，不是官方原作REA。
- Q1設計`docs/gdd/05_ro_stats_pvp_mapping_design.md` SHA256=`81e07c838e198f84d8fa989aaf09f4c740f70784555abd5d35563a47112d0b71`讀回相符，歷史審查不適用新F1；owner仍PENDING。
- Q1僅有界量值／固定時序研究，AGI／命中／暴擊等仍deferred；F1 haste／hit／crit／防禦／資源生成／cancel／phase／recovery是新原創policy。

## 天堂／原創經濟

天堂完整版本與合法目標尚未固定。候選XP、6..10貨幣、1/50／1/500／1/5000類別率、24/12/1池、常規商店與upgrade、無保底／交易／掉裝都是本作提案。指定物尾部是獨立同率假設的解析報告，不冒稱實際PRNG獨立、十萬玩家模擬或長期實玩已完成。

## REA／授權／可攜性

舊本機REA6.4.0／Ghidra12.1.4自製1024-byte PE的歷史工具鏈測試，不沿用為三原遊戲逆向證據；本輪沒有新native分析或新外部來源下載。固定來源閱讀、ETL、artifact、runtime、原創mapping與acceptance逐欄分開。

絕對路徑只供本機定位，不能成為CI／產品依賴。185檔raw backup與restore在本輪ignored scratch已驗，未異地備份；任何對外封存／付費／上傳／發布需另授權。公開source可讀不代表可自由商用美術／音樂／地圖或忽略GPL；v0.2不授予上游素材／資料散布權。
