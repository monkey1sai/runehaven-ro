# CHANGES_REQUESTED

bundleDigest=`38be60c41e35d7c0970c1256ab3dcc921e4a7de6173522a5575b59a289729e4f`

僅審所附逐行文字，未用工具或修改檔案。

## Finding處置表

| Finding | 處置（僅設計層） |
|---|---|
| GD-N1／RD-N3 | 已回應：凍結mode，訓練拒獎、同profile的合法PvE可獎；AT-43涵蓋對照。 |
| GD-N2 | 已回應：玩家／怪物policy、倍率、重套、解控及嚴格reset邊界已固定。 |
| GD-N3／RD-N1 | 已回應：死亡強制持久提交後才發布；提交前回上一carry是明示保證邊界。 |
| RD-N2 | 規範已回應；新增參考判準仍有T1。 |

## T1｜P2：rebind參考判準漏掉待提交batch

**位置：** `design-checks.mjs:11–14`；對照 `CONTRACTS.md:133,241`。

**反例：** F1 session為active，非戰鬥、無casting／pending effect，但durable batch仍待提交；`canRebind`仍回true，契約卻要求`PROFILE_LOCKED`。這是參考模型與規範不一致，不是宣稱runtime已出錯。

**最小修正：** 增加`pendingDurableBatch`拒絕條件，於`validate-spec-checks.mjs:89–96`補此反例；不需本輪實作產品。

## 未驗與閘門

- **設計：** 修正T1及參考測例；現有PASS僅支持已涵蓋分支。
- **Owner：** 仍須指定v0.2.1與配置digest核定。D03有限常規戰力、D06保守恢復取捨可條件接受。
- **Runtime：** AT-41～44、真DB故障／重載、DR重套及rebind狀態保留未驗；本輪不要求完成。M0封存、manifest及restore亦未獨立核實。

**Declined to judge：** 長期經濟重審、正式PvP／聯網、手感／FPS／人耳音訊；提交前硬關頁零窗口不屬需求。

本結論為AI advisory，非owner／GitHub approval。授權仍僅修稿＋M0盤點，不含產品實作、commit／push／merge或遠端操作。
