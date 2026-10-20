# Runehaven 三系複合基底 SPEC v0.2.1

**版本 RH-FOUNDATION-SPEC/0.2.1；覆核後修訂候選／未核定、未實作。**

v0.2.0的兩職能退修原文與精確輸入digest保留於reviews/2026-10-20-round-02/；本版另修mode禁獎、持久死亡、戰外rebind及F1 DR，不沿用舊digest的批准。

**最終針對性覆核仍CHANGES_REQUESTED：研發接受四缺口修正，總監留下GD-T1（P2：換裝參考模型漏pendingDurableBatch）。** 詳見 [REVIEW-STATUS.md](REVIEW-STATUS.md)。本輪停止有界修審，不自證CLOSED，不開始M1。

> WoW定義怎麼打；RO定義怎麼養；天堂定義為什麼長期回來。AI豐富開發、世界與夥伴，但不替代明確規則。

此目錄是 v0.1.0 七項 finding 的新版本回應，不覆寫 [舊稿及原始退修報告](../three-foundation-v1/README.md)。修稿不是 owner 批准或產品測試。

## 閱讀順序
1. [CHANGES.md](CHANGES.md)：finding→修訂位置→證據→剩餘閘門。
2. [SPEC.md](SPEC.md)：24節產品規格與D01–D06決策。
3. [CONTRACTS.md](CONTRACTS.md)：receipt-first、durable recovery carry、完整同刻phase、正確RNG域。
4. [candidate-config.json](candidate-config.json)：未核定係數、F1案例概要、loot池與尾部模型；不是完整可執行content pack。
5. [F1-ACCEPTANCE.md](F1-ACCEPTANCE.md)：獨立於Q1/PvE的完整kit對抗驗收。
6. [ECONOMY-TAIL.md](ECONOMY-TAIL.md)／[design-report.json](design-report.json)：指定物尾部與0/10/40/100h常規淨進度，含後段cap揭露。
7. [ACCEPTANCE.md](ACCEPTANCE.md)：56需求／44組AT，產品案例NOT_RUN。
8. [ROADMAP.md](ROADMAP.md)／[M0-INVENTORY.md](M0-INVENTORY.md)／[m0-evidence.json](m0-evidence.json)：階段、已驗基線與缺口。
9. [SOURCES.md](SOURCES.md)／[validation.json](validation.json)：來源邊界與作者文件自檢。

## 本輪執行

```powershell
node --test docs/specs/three-foundation-v2/validate-spec-checks.mjs
node docs/specs/three-foundation-v2/validate-spec.mjs --source-root C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame
```

可不給source-root，來源讀回就標NOT_RUN。文件模型位於design-checks.mjs，不能由src引用，也不等於IndexedDB、事件引擎或十萬玩家模擬。v0.1.0 validation與reviews不沿用成新版批准。

## 目前閘門
- 新版獨立審查已收到；整體仍CHANGES_REQUESTED，唯一未關閉GD-T1需新工作包處理。以REVIEW-STATUS與實際receipt為準，作者算例PASS不自證CLOSED。
- owner須核定SPEC版本及config digest，接受／修改D01–D06；D03含常規戰力cap，D06含放棄未完成遭遇及丟棄正面aura的代價。
- M0仍有天堂來源版本、原作artifact/runtime、持久異地保全及核定缺口；不是全部完成。
- 不開始M1／F1產品程式，不commit/push/PR/merge/deploy。

## 工作樹

`D:/agyGame/.worktrees/spec-revision-m0-20261020`，分支`docs/spec-revision-m0-20261020`，base `2e78892d8da58ee8dfb0caaf37cae4729045f335`。本輪只寫此工作樹docs；主checkout的AGENTS.md與交接.html、原候選工作樹均保留。
