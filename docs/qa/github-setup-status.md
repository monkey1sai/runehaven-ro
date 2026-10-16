# Runehaven RO GitHub 初始化驗證 checkpoint

日期：2026-10-16。Repo：[monkey1sai/runehaven-ro](https://github.com/monkey1sai/runehaven-ro)，private；治理交付：[PR #1](https://github.com/monkey1sai/runehaven-ro/pull/1)。最終完整 head、CI/merge 狀態以此 PR 與 GitHub Actions 事件讀回為準，本文件不預填未發生的合併。

## 已驗證

- bootstrap快照：`afb1786a1b454d605b5452384f6d73b47ad49889`，106檔與3個LFS物件已推送。資產完整OID/大小記錄於 `git-assets-baseline.json`。
- 已建立開發/Agent/Git規範、PR模板、Linux/Windows build-test、固定來源data-repro。
- 24個rAthena source檔符合固定完整commit內容；12個LICENSE/C++檔的Windows CRLF差異以明示雙雜湊處理。3個生成檔可重現。
- Vite6.4.3、Vitest4.1.11精確固定；具體既有告警促成更新，不使用audit fix --force。tinypool、vite-node已移除，預設dev server改loopback。
- 更新後本地25 Vitest、3工具測試、TypeScript/Vite build PASS；npm ci audit回報0 vulnerabilities。這是查核時間的已知告警結果，不是永久零漏洞保證。
- 正式build由Vite6 preview在loopback4173啟動，以可見Chrome確認Canvas/面板、商人切換、滿載車重250%及Lv5金錢攻擊5sp/500z；console捕捉error0/warning0，截圖 `github-build-smoke.jpg`。不宣稱完整通關、音效或FPS驗收。
- 獨立security/governance審查與漏洞修補補審均accept/MERGE；advisory，不冒稱counted/human approval。
- Repository設定讀回：private=true、squash=true、merge/rebase/auto-merge=false、自動刪branch=false。
- 修補head `ad011968b954e975dfb0f0cb842eb540ae698b54` 的遠端三項CI均SUCCESS：[run 38875733647](https://github.com/monkey1sai/runehaven-ro/actions/runs/38875733647)。後續文件checkpoint與合併head仍需本次交付末段收齊其各自CI。
- 獨立完整GitHub clone（起初不存在的專用LFS storage）已還原3個物件，總5,147,205 bytes，與 `git-assets-baseline.json` 的逐檔長度/SHA256一致；Git/LFS fsck、clean npm ci/build PASS。此驗證不共享原repo LFS cache。

## 主分支保護：HELD_PLAN_LIMIT（未啟用）

嘗試設定main的PR required、strict3checks、review0、conversation/linear/admin enforcement、禁止force/delete。GitHub PUT protection回覆HTTP403：

> Upgrade to GitHub Pro or make this repository public to enable this feature.

保留private，未付費升級、未公開、未繞過。CI執行與人工/Agent遵守PR流程仍有效，但不能稱遠端已強制阻止直接push或force。將來使用者自行提供適用方案後，可依現行check names重新啟用並讀回，不能僅改此文件勾選。

## 界線

GitHub交付不是遊戲部署。先前FPS、人耳音效與完整MVP平衡仍未驗；未擴大宣稱產品完成。忽略檔案不是備份；最終main一致性需在交付末段完成並記錄。本機任務證據位於被忽略的 `.local/`，GitHub遠端CI/PR結果是可分享的交付證據。

![Vite6正式建置smoke](github-build-smoke.jpg)

修補依據：[Vitest advisory](https://github.com/vitest-dev/vitest/security/advisories/GHSA-82fw-gwwq-j7x9)、[Vite advisory](https://github.com/vitejs/vite/security/advisories/GHSA-fx2h-pf6j-xcff)，以及當次npm audit/Dependabot套件修補metadata。
