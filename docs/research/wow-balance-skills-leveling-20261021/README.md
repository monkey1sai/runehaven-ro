# WoW 戰鬥平衡、技能組合與升級研究

日期：2026-10-21。範圍來自使用者確認的「研究戰鬥平衡、技能組合與升級」。主控整合；兩位唯讀子代理分查戰鬥規則與技能互動。沒有修改遊戲數值、程式、正式獎勵或保存。

## 結論與證據邊界

WoW 式 PvP 值得重用的是「有條件的技能互動與攻防交換」：控制創造機會，但有遞減、解控、免疫與走位；讀條帶來威脅，但能取消、被打斷或換學派。**這是來源機制及設計推論，不能僅由程式碼證明職業勝率已平衡。**

固定來源為 WotLK 3.3.5a 研究用 AzerothCore commit `1b4717c9310a1e686064e63ebed1e80f1c61ced7`。既有 lock 指向 `monkey1sai/azerothcore-wotlk`；本輪補查同一 commit 在 `azerothcore/azerothcore-wotlk` 的公開來源。這是現代維護的模擬器原始碼，不是暴雪當年伺服器 binary 或其實際執行紀錄。

依使用者指定 REA 技能的 source 分流規則，本輪使用檔案讀取、Git blob 核對與 GitHub 唯讀 connector；沒有為完整 source 分析啟動反組譯器、做 readiness 或更改 MCP。沒有指定原生目標，因此 **REA Evidence ID：無；原生分析／官方原作 runtime：NOT_RUN**。下列 B／S／L 是本研究索引，不是 REA 工具回傳的 Evidence ID。

| 問題 | 本輪可回答 | 尚未回答／狀態 |
|---|---|---|
| 戰鬥平衡如何形成 | DR、GCD、打斷、韌性與免疫的來源條件；灰盒缺口 | 職業／隊伍勝率、真實反應窗口與配裝公平性仍未實測，PARTIAL |
| 技能如何形成組合 | 有來源支持的凍結收益、學派交換與隊伍防禦案例 | 非全職業最佳配點／完整技能冊，PARTIAL |
| 升級如何影響戰鬥 | XP 門檻、升級更新、天賦點與來源配置 | 完整技能學習資料、有效 DB updates／模組與原生流程未驗，PARTIAL |

## 戰鬥平衡：先分清楚六種限制

| ID | 已核對的來源行為（SOURCE VERIFIED） | 對平衡的意義（INFERRED） |
|---|---|---|
| B1 控制遞減 | 普通適用組別時長依序 100%／50%／25%／免疫。最後同組 aura 移除後，須 stack=0 且 elapsed **大於15000ms** 才恢復；恰好15000ms不恢復 | 接控制的時機、重疊與驅散會改變下一個窗口；不能從首次施放時間直接重置 |
| B2 分組與時長上限 | DR group、玩家控制時長 cap、mechanic 是不同欄位；部分 family／技能有例外，NPC taunt另有曲線 | 不能將所有定身／暈眩合併一組，也不能對所有效果套用10秒上限 |
| B3 公共冷卻 | haste 縮短需符合 category133、base1500ms、非melee/ranged且無相關ability flags等條件；適用區間內clamp至1000–1500ms | AGI／DEX不能直接令所有技能GCD無限縮短；哪些成長影響哪些時鐘須分別定義 |
| B4 打斷與假唱 | 合格讀條才產生學派鎖定；時長取技能資料及modifier。準備階段cancel有取消GCD路徑，但不是所有channel／延遲狀態皆相同 | 誘使對方空交打斷、鎖定後換學派，是需要測試的決策；4秒不是所有打斷的通用值 |
| B5 韌性 | 影響相應暴擊機率、暴擊傷害與一般傷害。暴傷減免後，再對剩餘傷害作一般減免；rating換算還依等級／職業DBC | 缺韌性的測試不能代表同裝備PvP爆發。不可把兩段減免直接相加，亦不提供未核DBC的rating百分比換算 |
| B6 免疫與解控 | spell／effect／mechanic／school免疫與DR造成的免疫分開；部分effect免疫不必然整個spell都免疫 | 防控、解控及防傷是不同資源，需觀察玩家是否仍有可用反制 |

來源：
- B1：[Unit.cpp:11353](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.cpp#L11353)，包含11472–11487的最後aura移除計時。
- B2：[SpellMgr.cpp:107](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Spells/SpellMgr.cpp#L107)；B3：[Spell.cpp:9207](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Spells/Spell.cpp#L9207)。
- B4：[SpellEffects.cpp:3921](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Spells/SpellEffects.cpp#L3921)、[Player.cpp:10726](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Player/Player.cpp#L10726)、[Spell.cpp:3809](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Spells/Spell.cpp#L3809)。
- B5：[Unit.cpp:14815](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.cpp#L14815)、[Unit.h:1270](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.h#L1270)、[Player.cpp:5357](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Player/Player.cpp#L5357)。B6：[Unit.cpp:9777](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.cpp#L9777)。

## 技能組合：來源條件先於按鍵順序

下列是待驗證的互動情境，不是保證命中的連招、最佳配點或職業強度排名。

| 情境 | 已知來源條件 | 需要保留的反制／缺口 |
|---|---|---|
| S1 凍結窗口 → 冰槍／碎冰收益 | Unit.cpp8381–8390：符合冰槍分支且目標有AURA_STATE_FROZEN時傷害modifier×3；有雕文56377且目標等級更高才×4。Shatter分支在frozen與適用spell條件下提供17／34／50暴擊百分點，不是傷害百分比 | 普通減速不等於frozen；須核對根效果、移除／破控、天賦、命中與韌性，不能把×3與暴擊收益無條件相乘 |
| S2 假唱 → 誘發打斷 → 換學派施法 | B4證實打斷有讀條條件，鎖定對應school mask；取消與空交打斷會產生不同結果 | 只有另一學派技能已學會、資源／GCD／其他限制仍合法時才能反擊；對手是否上當屬實玩問題 |
| S3 隊友受壓 → 保護／反射 → 反打 | 戰士Improved Spell Reflection腳本含party目標篩選、距離排序與共用移除路徑 | 必須有對應天賦／觸發與有效腳本繫結；不能將普通23920當作全隊反射。具體姿態、裝備與DB條件仍須完整資格驗證 |

S1來源：[Unit.cpp:8381](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.cpp#L8381)、[Unit.cpp:8986](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Unit/Unit.cpp#L8986)。S3來源：[spell_warrior.cpp:149](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/scripts/Spells/spell_warrior.cpp#L149)。

技能冊須另外記錄：spell ID／rank chain、職業、等級、天賦前置、學習資格、裝備／姿態、資源、GCD／CD、目標／距離／視線、DR group與script依賴。`spell_ranks`串接rank，不證明角色已學會或可施放。[AzerothCore spell_ranks文件](https://www.azerothcore.org/wiki/spell_ranks)。

本輪已解析相容SQL匯出中的選定技能列及cast／duration／range外鍵。下表是**raw資料候選**，尚未把每一技能的DB updates、corrections、天賦、雕文、scripts全部合成為最終有效值；不能直接啟用於產品。

| 技能／ID | raw rank／SpellLevel欄位 | raw施法／冷卻／資源 |
|---|---|---|
| Frostbolt 42842 | rank16／79 | 3000ms／0／11% base mana |
| Ice Lance 42914 | rank3／78 | instant／0／6% base mana |
| Frost Nova 42917 | rank6／75 | instant／category25000ms／7% base mana；基礎duration8000ms |
| Deep Freeze 44572 | SpellLevel60 | instant／category30000ms／9% base mana；duration5000ms、TargetAuraState4 |
| Counterspell 2139 | SpellLevel24 | instant／category24000ms／9% base mana；duration8000ms |
| Pummel 6552 | SpellLevel38 | instant／category10000ms／raw rage100；duration4000ms、stance mask262144 |
| Shield Bash 72 | SpellLevel12 | instant／category12000ms／raw rage100；duration6000ms、shield subclass mask64、trigger29703 |
| Spell Reflection 23920 | SpellLevel64 | instant／10000ms／raw rage150；duration5000ms、shield subclass mask64 |
| Shield Wall 871 | SpellLevel28 | instant／300000ms及category12000ms／0；duration12000ms、shield subclass mask64 |

`SpellLevel`不是自動學會等級；mana百分比不是最大mana百分比；rage使用內部單位，不能誤讀raw100為介面100怒氣。來源ZIP SHA256為 `2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d`，其中 `AzerothcoreDBCToSQL/spell_dbc.sql` SHA256為 `17c1d2f1e1f4aab5b75625bafede3f4d43683c5df812c474d2109c6f91e586bd`；cast／duration／range表亦由子代理核對既有lock。只解析資料，沒有執行SQL。此匯出不是原始client DBC位元組。

`SpellMgr.cpp:139–150`另區分：Frostbite／Shattered Barrier為ROOT，Nova／水元素Freeze為CONTROLLED_ROOT，Deep Freeze為CONTROLLED_STUN。因此Nova接水元素Freeze並非兩次獨立滿額控制；接Deep Freeze也仍受目標狀態、命中、DR與技能資格約束。

## 升級：經驗、能力與選擇是三層

**L1 經驗門檻是資料。** 本輪讀固定commit的base `player_xp_for_level.sql`，共有79筆升級門檻。以下是base SQL值；尚未審計本表所有後續updates／module／實際資料庫，不能宣稱某個運行伺服器一定採用這些值。

| 升級 | 所需XP |
|---|---:|
| 1→2 | 400 |
| 10→11 | 7,600 |
| 20→21 | 20,800 |
| 40→41 | 74,300 |
| 60→61 | 290,000 |
| 70→71 | 1,523,800 |
| 79→80 | 1,670,800 |

79筆加總為24,067,200 XP，僅是表格算術，不是升級時數或實玩效率。來源：[pinned XP表](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/data/sql/base/db_world/player_xp_for_level.sql#L36)；[欄位語義](https://www.azerothcore.org/wiki/player_xp_for_level)。

**L2 XP取得有情境。** `Formulas.cpp:27–66`依內容區域採45／235／580基底，等級差分支有上限與灰怪零基礎XP；`Gain`還包含精英、creature template、傷害貢獻及rate等因素。`Formulas.h:118–151`的隊伍rate需放回完整分配路徑，不能把1.4解讀成每位五人隊員直接獲得單人140%XP。`Player::GiveXP`另有停XP旗標、等級上限、招募好友／休息加成；連續達標會逐級扣門檻並保留餘額。來源：[Formulas.cpp](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Miscellaneous/Formulas.cpp#L27)、[Formulas.h](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Miscellaneous/Formulas.h#L118)、[Player.cpp:2401](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Player/Player.cpp#L2401)。未由這個函數推斷野外擊殺玩家的XP獎勵政策。

**L3 升級會重算角色。** `GiveLevel`讀種族／職業level資料，更新基礎屬性、生命／法力、skill上限、天賦與雕文等，再更新衍生能力；活著時補滿生命／法力／能量，但沒有把怒氣無條件補滿。因此若要接入Runehaven，戰鬥中升級是否補滿資源須另外設計，不能順手繼承。來源：[Player.cpp:2477](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Player/Player.cpp#L2477)。

**L4 天賦是受限制的選擇。** 非死亡騎士特殊起始情境、無額外bonus／hook修改且Rate.Talent=1時，10級前0點、之後level−9；80級為71點。`InitTalentForLevel`會依已使用點數更新剩餘點。這不等於取得全部技能，更不等於任意跨樹配置都合法。來源：[Player.cpp:13964](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Player/Player.cpp#L13964)。本commit範例配置為StartPlayerLevel=1、MaxPlayerLevel=80、Rate.Talent=1、主要XP rates=1；這是 `.conf.dist` 預設，不是live config。[worldserver.conf.dist](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/apps/worldserver/worldserver.conf.dist#L2062)。

`LearnTalent`的一般玩家路徑（command=false）檢查free points、rank上限、class mask，以active spec檢查既有rank／前置天賦與前置rank，並要求該樹已投點數不少於 `Row * MAX_TALENT_RANK`，最後檢查實際RankID／SpellInfo。部分檢查受command分支控制，不推廣為所有呼叫都執行相同限制。一般trainer技能取得是另外的路徑，尚未完成本輪完整驗證。[Player.cpp:14294](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/src/server/game/Entities/Player/Player.cpp#L14294)。

**L5 技能組合有成長門檻。** 本輪補查同一已驗ZIP內的Talent／TalentTab，並以DBCStructure.h1958–1985確認TierID對應Row、PrereqTalent對應DependsOn。下表是raw資料加上點數算術的下限，不是完整build合法性或實際學習已通過；都假定正常倍率、無額外點數，且不套用死亡騎士特殊情境。

| 天賦 | Talent／Tab／零起算TierID | 第一rank所需總點數 | 純點數對應最低等級 |
|---|---|---:|---:|
| Shatter | 67／61／3 | 同樹15＋購買1＝16 | 25 |
| Fingers of Frost | 1853／61／7 | 同樹35＋購買1＝36 | 45 |
| Deep Freeze | 1857／61／10 | 同樹50＋購買1＝51 | 60 |
| Improved Spell Reflection | 2247／163／3 | 同樹15＋購買1＝16 | 25 |

四列指定箭頭前置欄位均0，但階層點數限制仍存在。Tab61為Frost、ClassMask128；Tab163為Protection、ClassMask1。**按WoW常規天賦制度，20級的11點不足以取得這四項任一項。** 即使25級點數可達Improved Spell Reflection，仍不證明已取得Spell Reflection主動技；其raw SpellLevel為64，trainer資格另待驗。Runehaven的RO等級不因這項比較自動套用WoW解鎖制度。

此輪新記錄的ZIP member SHA256：talent_dbc=`05b6e0cdd3175de12484ba56bb7ba527571ac601ff492d0a522f59b8c7698148`、talenttab_dbc=`745f9e5fc1c3f0561141c39fbe823842323b53e489dcc356185acb0d4d95851f`；兩表不在舊data-lock已選七表內，不冒稱原catalog已納入。欄位與推導保存在 `inputs/talent-readout.json`。

base DB還找到 `(-59088, spell_warr_improved_spell_reflection)` 與 `(59725, spell_warr_improved_spell_reflection_trigger)` 的script繫結，Fingers of Frost 44543／44545在base `spell_proc`的Chance為7／15，另有74396的script aura。它們僅支持依賴關係與base配置；尚未稽核相關updates、負ID rank展開及charges消耗，故不宣告最終proc率。來源：[spell_script_names.sql:45](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/data/sql/base/db_world/spell_script_names.sql#L45)、[spell_proc.sql:556](https://github.com/azerothcore/azerothcore-wotlk/blob/1b4717c9310a1e686064e63ebed1e80f1c61ced7/data/sql/base/db_world/spell_proc.sql#L556)。本輪在這兩個base檔未找到Shatter／Deep Freeze直接列，不代表其他位置沒有行為。

補查的完整GitHub回應以blob identity綁定；重點摘錄保存在 `inputs/level-sources.json`。既有完整Player.cpp的Git blob核對相符，摘錄與SHA256保存在 `inputs/level-player-source.json`。查找舊配置路徑一次404後，依目錄清單定位至apps/worldserver；npc_trainer wiki頁404，未把缺頁視為技能學習不存在。

## Runehaven 對照與建議

| 項目 | 目前灰盒 | 建議研究方向，非本輪實作決策 |
|---|---|---|
| 角色成長 | `ARCH.baseLevel=20`、jobLevel=10；RO六素質映射至飽和HP／資源／傷害 | 保留RO配點主責；比較不同成長階段，不直接移植WoW種族／職業自動加點 |
| 技能組 | 劍士破擊／打斷／防禦，法師寒冰／火焰／防禦；原創固定參數 | 先研究一組有條件的進攻、控制、反制與防守，再決定每職業的最小可玩技能冊 |
| 寒冰 | 只有傷害效果，不施加frozen、減速或root；沒有Shatter／Ice Lance完整互動 | UI名稱不能當成真正WoW技能證據；若新增凍結，先定義控制組、破控、免疫與解控 |
| 對手 | 固定站位法師每4秒嘗試寒冰 | 適合操作驗證，不能用它量職業勝率或宣稱假唱決策已驗 |
| 防禦 | 原創3秒50%減傷 | 不等同韌性、反射、免疫、解控或正式職業防禦技能 |
| 升級／獎勵 | 灰盒無正式升級／獎勵／保存接合 | 升級影響能力的研究可先完成；正式發獎與存檔仍留下一階段 |

建議下一個驗證範圍是「來源規則與原創映射的平衡測試矩陣」，不是直接追加大量技能：

1. 同組／異組控制，包含重疊、驅散及14999／15000／15001ms邊界。
2. 假唱、空交打斷、讀條完成同刻競態、換學派與資源枯竭。
3. 有／無天賦與雕文的凍結收益、正常／被解控／免疫目標，連同傷害破控順序。
4. 固定level／裝備／DBC的非暴與暴擊、韌性、防禦交換，觀察傷害及擊殺窗口分布。
5. RO低／中／高養成與極端AGI／DEX／卡片疊加，量測可行動時間、最低反制窗口及資源效率。WoW來源與原創映射分開報告。
6. 隊友創造／化解擊殺窗口，保留指令、視線、合法感知與延遲；此測試不預先核定正式1v1／2v2／3v3模式。

上述測試與目標門檻尚未執行或核定；不以50%勝率作為唯一平衡標準，也未預先選裝備正規化。建議先記錄反應機會、控制覆蓋率、反制成功條件、資源交換及擊殺時間分布，再判斷養成是否破壞可玩性。

## 保存與續行

本輪只修改研究文件與任務入口。先前7個灰盒候選檔與審查hash須保持相符；主工作區既有修改與共享依賴保持不變。研究前 `docs/current_task.md` bytes另存 `inputs/current-task-before.md`，承接先前QA manifest對此文件的歷史hash；舊QA收據不重寫。

前輪可見Chrome操作證據保留；60FPS／音訊驗收仍HELD，Chrome/CDP恢復預算仍2輪已用、0輪剩餘。本輪未重新操作Chrome或用REA換通道繞過。正式獎勵、保存、所有職業還原、原作runtime parity、外部交付均未在本輪完成。
