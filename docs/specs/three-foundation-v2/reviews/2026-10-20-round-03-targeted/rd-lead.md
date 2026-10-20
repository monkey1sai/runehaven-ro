# ACCEPT_DESIGN_REVISION

SPEC v0.2.1  
bundleDigest：`38be60c41e35d7c0970c1256ab3dcc921e4a7de6173522a5575b59a289729e4f`

僅唯讀覆核所附逐行輸入，未用工具。以下處置限候選設計，不代表 runtime CLOSED。

| Finding | 處置 |
|---|---|
| RD-N1／GD-N3 死亡落盤 | 已回應：強制原子提交dead／HP0／carry，成功才發布死亡；提交前關頁回上一carry屬明示邊界。`CONTRACTS.md:233–237` |
| RD-N2 世界active／rebind | 已回應：F1依inCombat、cast、pending effect／durable batch鎖定，安全戰外可rebind；來源研究保留active鎖。`CONTRACTS.md:133,241` |
| RD-N3／GD-N1 訓練mode | 已回應：mode建立時凍結；training隔離store且禁獎，同profile的合資格PvE仍可發獎。`SPEC.md:114`、`CONTRACTS.md:229` |
| GD-N2 F1 stun DR | 已回應：玩家／怪物policy分離，倍率、嚴格reset、immune保留live控制與最後移除計時均已明示。`SPEC.md:157` |

**新增finding：無。** 四項修正未見阻擋性的直接回歸。

### 未驗與閘門
- **設計：** 本結論僅涵蓋四缺口及直接回歸，不重開完整舊案。
- **Owner：** D01–D06及配置digest仍待核定；D03有限戰力cap、D06保守恢復取捨可條件接受。
- **Runtime：** AT-41～44仍NOT_RUN。死亡提交故障／重載、持續世界rebind、mode隔離、live aura／DR仍須另獲授權驗證。scalar PASS僅支持其算例，不能替代IndexedDB／CombatCore證據。M0封存／restore及v0.1未改亦未獨立核實。

**Declined to judge：** 正式PvP／聯網、手感／FPS／人耳及未附來源證據；不以提交前硬關頁零窗口或D03／D06待核定另列bug。

本結論為AI advisory，非owner／GitHub approval；仍僅授權修稿＋M0盤點，不授權產品實作、commit、push、merge或遠端操作。
