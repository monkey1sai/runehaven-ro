# GD-T1／P2：v0.2.2 作者修正

**FIXED_BY_AUTHOR_PENDING_REVIEW**。作者：Agent A／spec-rebind-writer（builder）；獨立 review／owner PENDING，runtime NOT_RUN、M1 NOT_STARTED。歷史 v0.2.1 總監 CHANGES_REQUESTED 不被本文件覆蓋，也不沿用研發對舊 bundle 的有限接受。

## 固定點與根因

- Worktree：`D:/agyGame/.worktrees/spec-rebind-p2-20261020`；branch `fix/spec-rebind-p2-20261020`；HEAD／base `696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd`，開始 status CLEAN。
- 27 個輸入 bytes/hash 固定於 ignored `.local/p2-fix/baseline.json`，SHA256 `be3b7a64be79805f927b0c521ef1898900d3ba9b122936da27e7f127be2c682a`。舊 config SHA256 `8c2fdfade91857f2697baea926e6a258cf9fa0619d1c36d5841e93c8f59cf061`。
- CONTRACTS 的 PROFILE_LOCKED 已包含待提交 durable batch，但 canRebind 少此 gate：F1 active、無 combat／casting／pendingEffect、pendingDurableBatch=true 時錯回 true。這是文件模型不一致，不是已證明的產品 runtime bug。
- 唯一模型修正：拒絕條件加 `context.pendingDurableBatch`。配置明示同條件並改版 `RH-FOUNDATION-SPEC/0.2.2`；係數、releaseEnabled=false、owner PENDING 不變。

## 實跑 RED → GREEN

```powershell
node --test docs/specs/three-foundation-v2/validate-spec-checks.mjs
```

- **RED**：先只補測例，舊模型／舊版身份，exit 1；15 項＝14 PASS／1 FAIL。唯一失敗 `pending durable batch locks otherwise safe F1 rebind (GD-T1)`，active 的 actual=true／expected=false，無其他失敗。
- **GREEN**：只加該 gate，exit 0；15 PASS／0 FAIL。安全 active／created 可行，combat／casting／pending effect 拒絕；pending batch 的 active／created 拒絕，source/Q1 active 仍鎖，finished／closed 拒絕。
- 身份與文件同步後最終測試：exit 0，15 PASS／0 FAIL；新增版本、owner／review PENDING 與舊 evidence 身份斷言。
- 原始 log（ignored）：`.local/p2-fix/red.log` SHA256 `37833c28a6b76568270801fe45a2db61760ac1b0433a792f3d7d0f424ea497b4`；`green.log` SHA256 `52162bf7ac68e06a48cb7a569aee3f6d8bf123421edd09edeba8db925e0daa54`。這些 log 不是異地保全或獨立審查。

```powershell
node docs/specs/three-foundation-v2/validate-spec.mjs --source-root C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame
```

- 文件驗證 exit 0：21 組 PASS，56 需求／44 組 AT／53 個相對連結；內含同一套 15 項設計測試，非額外產品測試。具名 source-root manifest／52 產品檔及 Q1 設計 hash 讀回 PASS；只查 bytes，不在原候選安裝或測試，不是原作 REA／runtime。輸出為 design-report.json、validation.json；最終 log `.local/p2-fix/final-validation.log`。
- 本輪不需產品 npm 安裝／test/build；歷史 main／restore PASS 不沿用。本輪亦未跑瀏覽器、FPS、人耳、IndexedDB／CombatCore 或 AT runtime。

## 改動 paths 與 SHA256

以下路徑均相對 `docs/specs/three-foundation-v2/`：

| 核心檔 | 新 SHA256 |
|---|---|
| candidate-config.json | `b78b4f125e4dc3548aae860059a24de32368d8be4ccca7ec7c9e4628bb82b6d6` |
| design-checks.mjs | `eabb74540cec749c4df6135c80ba61af4cfefa92f29784cfb7d9e0eb0cd58027` |
| validate-spec-checks.mjs | `d8b478bc85bfb30e328c7063055e9cf11eabdfd0d2140fbb5020c5f4375d361d` |
| validate-spec.mjs | `5dfcf90c8cca6a0e4d88841d8122252b2f35a4f8401ee8e854828d568bd39f99` |

其餘改動：`README.md`、`REVIEW-STATUS.md`、`CHANGES.md`、`SPEC.md`、`CONTRACTS.md`、`F1-ACCEPTANCE.md`、`ROADMAP.md`、`SOURCES.md`、`ACCEPTANCE.md`（版本／狀態／證據界線）；`M0-INVENTORY.md`、`delivery-evidence.json`、`m0-evidence.json`（明標 v0.2.1 舊輪 baseline）；重生 `design-report.json`、`validation.json`；新增本文件與 `docs/superpowers/plans/2026-10-20-gd-t1.md` ledger。

文件／配置／模型 hash 另由 [validation.json](validation.json) 固定；為避免循環，本文件不記自身及 validation.json 的 hash。全改動含自身、ledger、輸出與 log 的最終 hash 放在 ignored `.local/p2-fix/final-manifest.json`，非獨立批准。

## 保護範圍／下一閘門

ownership／diff 核對 PASS：18 個 tracked 修改＋2 個新增，皆 owned；9 個未修改具名輸入 bytes/hash 無漂移（含主 checkout AGENTS、任務來源與 round-03 三檔）。git diff --check PASS、零刪除；reviews／receipt／archive、v0.1、產品／package／lock／AGENTS／Actions、主控文件與其他 writer 路徑無 diff。HEAD 不變、無 staged；不 commit／push／PR／merge／刪檔或清理。

須以新版本／config digest 安排獨立唯讀覆核，再由 owner 核定 D01–D06。M0 來源／持久保全與 F1／DB／rebind 狀態保留等 runtime 證據尚待，不因作者 GREEN 宣稱設計核准、進 main 或 M1 開工。
