# Runehaven 三系複合基底 SPEC v0.2.2

**RH-FOUNDATION-SPEC/0.2.2：GD-T1／P2 作者修正候選，FIXED_BY_AUTHOR_PENDING_REVIEW。未核定、未實作，不開始 M1。**

## 歷史與本候選分開

- v0.2.1 round-03 總監為 **CHANGES_REQUESTED**（GD-T1：canRebind 漏 pendingDurableBatch）；研發僅接受四缺口的設計修訂。原始 [receipt](reviews/2026-10-20-round-03-targeted/receipt.json)／報告 bytes 保持不變，不能移作新 digest 的批准。
- v0.2.2 補反例實跑 RED（14 PASS／1 FAIL），最小補 gate 後 GREEN（15 PASS）；安全 F1 active 仍可 rebind，source/Q1 active 仍鎖。新配置身份、命令及 SHA256 見 [P2-FIX.md](P2-FIX.md)。這是文件算例修正，不是產品 runtime bug 已驗證修復。
- **新版獨立 review PENDING；owner D01–D06／config digest 核定 PENDING；releaseEnabled=false。** 作者自測不是獨立 CLOSED。詳見 [REVIEW-STATUS.md](REVIEW-STATUS.md)。

> WoW 定義怎麼打；RO 定義怎麼養；天堂定義為什麼長期回來。AI 豐富開發、世界與夥伴，但不替代明確規則。

此目錄回應 v0.1.0 七項 finding，不覆寫 [舊稿及原始退修報告](../three-foundation-v1/README.md)。修稿不是 owner 批准或產品測試。

## 閱讀順序

1. [P2-FIX.md](P2-FIX.md)／[CHANGES.md](CHANGES.md)：本次有界修正與歷史 finding 對照。
2. [SPEC.md](SPEC.md)／[CONTRACTS.md](CONTRACTS.md)：產品規格、D01–D06、交易及 PROFILE_LOCKED。
3. [candidate-config.json](candidate-config.json)：未核定配置，不是完整可執行 content pack。
4. [F1-ACCEPTANCE.md](F1-ACCEPTANCE.md)／[ACCEPTANCE.md](ACCEPTANCE.md)：56 需求／44 組 AT，產品案例 NOT_RUN。
5. [ECONOMY-TAIL.md](ECONOMY-TAIL.md)／[design-report.json](design-report.json)：指定物尾部與有限常規戰力 cap，僅解析算例。
6. [ROADMAP.md](ROADMAP.md)／[SOURCES.md](SOURCES.md)／[validation.json](validation.json)：階段、來源邊界與本候選作者自檢。
7. [M0-INVENTORY.md](M0-INVENTORY.md)／[m0-evidence.json](m0-evidence.json)／[delivery-evidence.json](delivery-evidence.json)：**v0.2.1 舊輪 baseline**，非本輪新保全、產品測試或審查；其中路徑／Git 狀態也是歷史。

## 本輪作者驗證

```powershell
node --test docs/specs/three-foundation-v2/validate-spec-checks.mjs
node docs/specs/three-foundation-v2/validate-spec.mjs --source-root C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame
```

可不給 source-root，來源讀回就標 NOT_RUN。具名 source-root 只由既有驗證器唯讀核對 bytes/hash，不在原候選安裝或測試。design-checks.mjs 不能由 src 引用，也不是 IndexedDB、事件引擎或十萬玩家模擬；舊輪 PASS 不沿用成本輪產品證據。

## 尚待閘門

- 新固定版本／digest 的獨立覆核，不能沿用 v0.2.1 的有限接受。
- owner 核定版本、config digest 及 D01–D06；尤其 D03 常規戰力 cap、D06 放棄未完成遭遇／丟棄正面 aura。
- M0 天堂來源版本、原作 artifact/runtime、持久保全等缺口仍在；本修正不宣稱 M0 完成。
- F1／IndexedDB／rebind 狀態保留、瀏覽器／FPS／人耳尚未驗證；不開始 M1，不執行 commit／push／PR／merge／deploy。

## Writer 固定點

`D:/agyGame/.worktrees/spec-rebind-p2-20261020`；branch `fix/spec-rebind-p2-20261020`；HEAD／base `696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd`，開始 status CLEAN。僅本樹指定 docs 與 ignored scratch；不更動主控文件、reviews、v0.1、產品或其他 writer。
