# Runehaven RO 開發指南

本專案採 `main`、短期任務分支、PR 與必要 CI。先讀 [AGENTS.md](AGENTS.md) 與 [Git 開發細則](docs/agents/git-workflow.md)。

## 開始開發

```powershell
git lfs install --local
git lfs pull
npm ci
npm run dev
```

Node.js 22、npm 與 Git LFS 為目前基準。普通遊戲開發不需要安裝或啟動 rAthena 伺服器。

從最新 `origin/main` 建立 `feat/`、`fix/`、`data/`、`art/`、`docs/` 或 `chore/` 任務分支。跨模組、資料匯入、governed 或平行 Agent 工作使用獨立 worktree，各檔案只有一位 writer；保留原 checkout 的變更。

## 提交與 PR

- Commit 採 `type(scope): 說明`，例如 `fix(combat): 修正狂擊命中補正`。
- 一個 commit 處理一件可理解且可回退的事。公式與回歸測試一起提交；匯入器與生成檔一起提交；大量美術與玩法變更分開。
- 明確 stage 路徑，檢查 staged diff，保留其他任務的變更。
- PR 說明問題、行為變更、驗證結果、來源與剩餘限制；使用模板。
- `main` 只合入 checks 通過、討論已處理且完成適用獨立審查的 PR。預設 squash merge。

本專案為單一維護者流程：GitHub required approving reviews 為 0；AI 獨立審查是 advisory evidence，不冒充 GitHub counted/human approval。公式、ETL、儲存格式、GitHub Actions 或安全/權限修改仍必須有獨立唯讀 review。未來若有更嚴遠端規則，遵守現行規則。

## 驗證

```powershell
npm test -- --maxWorkers=2 --minWorkers=1
npm run test:tools
npm run build
npm run fetch:rathena
npm run check:rathena -- --source .cache/rathena-ref
```

CI 執行 Linux/Windows 的測試與建置，另檢查固定來源的 ETL 重現性。純文件採相關檢查；UI/操作/音效/美術修改補可見瀏覽器或實際播放驗證。測試與 build 不證明視覺、60fps、人耳音效或完整通關。紀錄 `PASS / FAIL / NOT_RUN / UNVERIFIED / HELD`。

## 資料、資產與來源

- `src/data/generated/` 納入 Git，只能以匯入器重生，禁止手改。
- rAthena 原始基準與單機倍率/沙盒規則分開；來源變更保留 URL、完整 commit、逐檔 SHA256 與授權。
- 執行期圖像/音訊與原始美術依 `.gitattributes` 使用 Git LFS。10 MiB 以上二進位先檢查 LFS 規則再 stage；新型別須補規則。
- 小型 QA 截圖與報告納入 Git；錄影、trace、機器暫存存於 `.local/` 等忽略位置，有保全需求時另存持久位置並附清單。被 ignore 不代表已備份。
- `node_modules/`、`dist/`、`.venv/`、本機 worktrees/cache 不納入版本；lockfile 必須與 manifest 一起維護。
- 不提交秘密、私人金鑰或實際 `.env`。 `.env.example` 僅可放佔位值。

## 操作授權

規範本身不授予外部操作。Agent 沿用本次已明確授權的 commit/push/PR/merge 範圍，不因 CI 綠燈擴大；部署、公開切換、購買、刪除遠端資料與權限變更需具體授權。禁止 force/admin bypass、未授權歷史改寫或破壞性清理。
