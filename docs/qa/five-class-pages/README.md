# 五職磨坊 Pages 發布

以 `npm run build -- --mode pages` 建置 `dist/`。產物包含首版遊戲入口、前端程式、港口與磨坊共用的正式資產，以及標示 Git 提交的 `version.json`。建置檢查資產是否已從 Git LFS 還原，並對輸出套用每檔 25 MiB 上限。

## 帳號與專案設定

Cloudflare Pages 專案名稱為 `runehaven-ro`，使用 Direct Upload，正式分支設為 `main`。第一次部署時，工作流收到 Cloudflare 明確的專案不存在回應才會建立專案。在 Cloudflare 建立限於該帳戶的 API 權杖，權限選擇 **Account → Cloudflare Pages → Edit**，將值直接存進 GitHub repository Actions secret `CLOUDFLARE_API_TOKEN`。[Cloudflare Direct Upload 設定](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

在 GitHub repository 的 **Settings → Secrets and variables → Actions → Variables** 加入以下兩個變數。

| 變數 | 值 |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 帳戶 ID |
| `CLOUDFLARE_PAGES_PROJECT` | `runehaven-ro` |

## 檢查與部署

1. 開 PR，檢查 Linux、Windows 的建置和測試以及 `data-repro`。PR 的 Pages 部署工作應顯示跳過。
2. 合併後，在 `main` 的 CI 執行確認三項檢查通過，以及 `Deploy Cloudflare Pages` 使用同一次執行的 `pages-<SHA>` 產物。已有較新 `main` 時，舊版在部署前停止。
3. 在 Cloudflare 部署資訊核對 production 分支與 Git 提交。以 `/version.json` 確認網站版本，再從首頁建角、進磨坊戰鬥、領獎，關閉頁面重開確認裝備與進度。
