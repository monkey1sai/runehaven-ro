# Git 工作流與交付契約

## 分支與隔離

- `main` 是可建置、可啟動、可回復的整合分支。
- 任務分支：`feat/`、`fix/`、`data/`、`art/`、`docs/`、`chore/`；一支對應一個可觀察目標。
- 開工先確認 cwd、HEAD、branch、status、適用 AGENTS 與現行遠端規則。不 reset/clean/stash 未知工作。
- governed/spec、dirty checkout、PR 修復或平行 writer 用 worktree。多 Agent 明確 ownership，主控整合；`docs/current_task.md` 保留 Objective/Plan/Context/Handoff。

## Worktree 專案配置同步

使用者於 2026-10-22 明確要求：開發時建立 worktree，應自動具備與主工作區相同的專案配置，不必再提醒。此項屬建立／接手開發環境的必要步驟，主控與寫入 subagent 都要執行。

1. 在自己的專屬 worktree 開發前，以 Git worktree 清單確認主工作區與目標 worktree，盤點主工作區的適用 AGENTS／CLAUDE 指引及專案設定；不能假設被 Git 忽略的 `.codex/config.toml` 會自動繼承。
2. 比對來源、目標與既有差異，在已授權範圍內同步非秘密的專案設定及 MCP／插件啟用狀態。設定內的專案相對路徑依目標 worktree 調整；已驗證的共享工具安裝路徑可以沿用。不覆寫未知或他人工作，不把主工作區的未提交程式變更混入任務分支。
3. 不複製整個 `.codex`／`.claude` 目錄、登入狀態、`.env`、金鑰、token、log 或 cache；秘密沿用既有支援的 provider。相同配置不代表共享可寫資料庫、Editor／dev-server 程序或監聽 port；這些依任務隔離，避免不同 worktree 互相控制或寫入。
4. 同步後在目標 worktree 用宿主支援的原生讀回驗證設定有效，與主工作區比較 MCP 啟用、必要工具路徑及相關插件設定。保留確有需要的 worktree 專屬差異與理由；檔案相同不直接等於舊對話已重新載入工具。
5. 全域設定、trust、ACL、安全限制及其他 session 的 worktree 不在此同步範圍；不能為了對齊而自行擴權、啟動服務或復原工具。已有明確操作硬上限仍適用；啟用設定不等於取得工具操作授權。

發現主工作區與 worktree 不一致時，先完成可安全同步的設定與驗證；只有具體授權／信任衝突或無法判定的既有修改才回報阻礙，不能把例行配置同步留給使用者逐項要求。

## Bootstrap 例外

使用者 2026-10-16 授權初始化 `monkey1sai/runehaven-ro`。唯一初始 `main` 快照直接提交並推送，保存既有底座/資產；Git 規範與 CI 在 `chore/github-bootstrap` 隔離 worktree 經 PR、獨立審查與 checks 後合入。此例外在本次交付結束即失效，不成為未來直接 push main 的授權。

## 提交

1. 核對 status、diff、明確 scope，先跑相關測試。
2. 以明確路徑 stage，讀 staged diff 與清單，不混入未授權檔案。
3. `type(scope): 說明`；程式與回歸測試、匯入器與生成檔保持一起。避免把原始美術、暫存與新功能混成單一提交。
4. 共享歷史採新增修正或 revert。不得 force push、reset --hard、clean -fd 或以變更安全設定繞過失敗。

初始快照保留既有 Markdown 兩空白硬換行及三個來源檔尾空行，初始全樹 whitespace check 有已知告警；後續 PR 不藉此掩蓋新增格式問題。

## 審查與合併

- 本 repo 明文採單人維護流程，取代全域預設的逐 PR 外部人類核准 handoff：required approving reviews=0。不得偽造自我核准、其他帳號或 bot approval。
- 公式、ETL、儲存契約與安全/權限/Actions 變更，需獨立唯讀 review；其餘由主控審完整 diff。修正者不能自證獨立 review。
- 合併仍須有效的使用者授權、同一完整 head 的必要 CI、零未解阻斷問題與可合併狀態。審查不是 merge 或 deploy 授權。
- 預定遠端保護：PR required、strict status checks、conversation resolution、linear history、套用管理員、禁止 force push/刪除 main、required approving reviews=0。必要 checks：`build-test (ubuntu-latest)`、`build-test (windows-latest)`、`data-repro`。
- 實際保護以 API/介面讀回為準；方案或 API 拒絕須記 `HELD/UNVERIFIED`，文件不得宣稱保護已生效。不能藉公開切換、付費升級或 bypass 自行解除限制。
- 已授權且條件齊全時，重新讀取 base/head/checks/threads/protection，以 `gh pr merge --squash --match-head-commit <完整head>` 正常合併；不使用 admin/force/auto-merge。
- 完成需確認 PR=MERGED、base=main、merge commit 可由 fetched origin/main 到達；核對本機與遠端版本。一次綠燈不替代後續改動的驗證。

## CI 與證據

- Build/test 採 Node22，npm ci 與提交的 lockfile；Actions 固定完整 SHA、token僅 contents:read、checkout不留認證、不用 pull_request_target 執行PR程式。
- rAthena 下載依 `tools/rathena/source-lock.json` 固定 commit，對照生成 manifest 的每個 SHA256，使用 `.cache/`；不可把某台電腦的 D 槽當 CI 來源。
- 原始資料和單機設定分層。保存來源、授權、生成命令與數值前後差異。
- CI/雜湊/Git成功只能支持其對應主張；runtime、視覺、音訊、FPS、通關與發布分開驗收。

## 資產與清理

- `.gitattributes` 管理LF/CRLF與LFS；不要全域改autocrlf。新增大型二進位先定義LFS。
- Git/LFS推送後以獨立、空LFS cache的完整clone驗證檔案雜湊；指標或commit存在不等於美術可還原。
- worktree移除前核對絕對路徑、HEAD、tracked/untracked/ignored檔案、任務程序與保全證據；有變動就保留。
- 不以 merge ancestry 作為可刪證明。遠端刪除與本地破壞性清理不包含在一般開發授權中。
- Codex-managed worktree 沿用支援的 attachment/archive 流程；不手動代刪或猜測身分。

## 交付

交付列 repo/PR/full SHA/checks/review/實際保護、還原證據、已驗/未驗與剩餘程序。CI 設定與 runner 實際執行結果分開。不因里程碑等待無必要的「繼續」，也不越過新授權邊界。
