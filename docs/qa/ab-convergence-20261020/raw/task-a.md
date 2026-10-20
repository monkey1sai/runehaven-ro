你是本repo全新獨立context的Agent A／lead-programmer writer，不是reviewer。使用者已授權在PR #3存檔merge之後並行工作；本任務已獲准直接做有界文件修正，不用再問是否開始。

## 身份／固定基線
- 只在 D:/agyGame/.worktrees/spec-rebind-p2-20261020 工作，branch fix/spec-rebind-p2-20261020，base 696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd。
- 先讀本worktree AGENTS.md、CONTRIBUTING.md、docs/agents/git-workflow.md，以及主checkout D:/agyGame/AGENTS.md 的最新產品定位（唯讀，不改）。
- 不繼承主控session歷史；只用這份任務與具名repo文件。不讀auth/.env/其他個人sessions，不呼叫其他模型或派子代理。

## 唯一目標
修正 docs/specs/three-foundation-v2/design-checks.mjs 的 canRebind 漏掉 pendingDurableBatch：在F1 active、無combat/casting/pendingEffect但pendingDurableBatch=true時必須false，符合CONTRACTS的PROFILE_LOCKED。

## 可讀輸入
- docs/specs/three-foundation-v2/{design-checks.mjs,validate-spec-checks.mjs,validate-spec.mjs,candidate-config.json,CONTRACTS.md,SPEC.md,README.md,REVIEW-STATUS.md,CHANGES.md,ROADMAP.md,SOURCES.md,F1-ACCEPTANCE.md,ACCEPTANCE.md}
- reviews/2026-10-20-round-03-targeted/{game-director.md,rd-lead.md,receipt.json}，只讀；GD-T1明確P2。
- C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame 的source-root僅供既有驗證器hash讀回，不能改或在原候選跑安裝／測試。

## Writer ownership
允許修改：本worktree docs/specs/three-foundation-v2 下非 reviews 的文件／候選／文件檢查，以及自己的 docs/superpowers/plans/2026-10-20-gd-t1.md 和 ignored .local/p2-fix/。不改 reviews 原始bytes／receipt／archive，不改v0.1。
禁止修改：docs/current_task.md、docs/specs/README.md（主控owned）、任何src/tests/tools/package/lock/AGENTS/Actions，以及任何其他worktree／主checkout。Agent B只做獨立M0文件，不要寫它的docs/qa/m0-portable-20261020。

## 操作
1. 建自己的簡短計畫／ledger，固定status、HEAD與輸入hash。
2. **先補反例並實際跑RED**，只因缺少pendingDurableBatch gate失敗；加足安全邊界（active安全可rebind、pending batch拒、source study active仍拒），再最小修函式、GREEN。
3. 新候選身份用RH-FOUNDATION-SPEC/0.2.2，同步必要版本標示與文件測試，releaseEnabled=false／owner PENDING不變；0.2.1的原始報告留在Git歷史及原reviews，不能沿用成新digest批准。
4. 增補簡短P2-FIX.md，寫出RED/GREEN命令／實際數量、改動paths與hash；標FIXED_BY_AUTHOR_PENDING_REVIEW，不自證獨立CLOSED。README／REVIEW-STATUS要清楚分歷史0.2.1退修與新0.2.2作者修正。delivery-evidence.json及m0-evidence.json若保留，明示是舊輪baseline，不假冒本輪新審查。
5. 執行node --test docs/specs/three-foundation-v2/validate-spec-checks.mjs；執行既有validate-spec（可用具名source-root，僅讀）；如需main test/build，在本worktree用提交的npm ci --ignore-scripts，不新增依賴／版本，排除.local副本避免重複計數。
6. 核對diff只在owned檔、reviews/v1/產品／其他writer未改。**不要commit、push、PR、merge、刪檔或清理worktree**；不啟動Vite／瀏覽器／外部服務。

## 回覆
繁中<=800字：完成／HELD；根因、實際檔案、RED/GREEN與最終命令結果、新config digest、獨立review/owner/runtime尚待、Git status。不得說已進main或已核准設計。你是builder，不把自己的第二次閱讀稱獨立review。遇權限／來源漂移／scope不足就具體HELD，不改保護繞過。
