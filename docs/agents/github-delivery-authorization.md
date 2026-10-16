# 本次 GitHub 交付授權 — 2026-10-16

來源：使用者明確要求「依照你的建議並給這個 repo 建立一個名稱，然後用我的帳號初始化並交付上github」。採納的建議包含分支/PR/CI、單人審查、LFS保存與可用的主分支保護。

## Authorization Envelope

- Destination：`github.com/monkey1sai/runehaven-ro` 及對應 GitHub API/Git/LFS/Actions；全新 private repository。來源下載僅為公開 `monkey1sai/rathena` 固定完整 SHA。
- Purpose：保存現有底座、建立 Git 規範與 CI，透過 PR 正常合併完成本次初始化交付。
- Allowed operations：新 repo create；明確白名單的 source/docs/assets commit/push；建立與更新本次 PR、處理本次CI/審查問題、正常 exact-head merge；設定新 repo default branch、squash merge、關閉 auto-merge、主分支保護及讀回；Actions驗證；只讀 clone/LFS下載驗證。
- Data transmitted：經盤點的106檔初始快照與本次治理/CI/source-fetch變更，包含3個LFS美術物件、QA截圖、企劃及資料來源/授權；npm ci下載 lockfile依賴；固定來源匿名GET。不發送環境變數、認證值或本機cache。
- Forbidden operations：其他 repo 寫入；公開切換；付費升級/購買；部署/發布遊戲；secret/credential檔讀出、輸出或複製；force/admin/auto-merge；削弱/繞過保護、ACL/ownership/sandbox/TLS；破壞性或遠端刪除；變更其他帳號/組織權限。
- Stop conditions：帳號不是已核對的 monkey1sai；同名既有repo不明；秘密或範圍外內容出現；必要審查未滿足；來源checksum不符；checks未通過；base/head漂移；必須新增human/paid/public/permission授權才能前進。若方案不支援保護，保留private及既有規則、回報enforcement缺口，不自行換方案或公開。

本授權限本次新repo初始化與治理交付，結束後不構成未來所有push/merge的持續授權。不將 advisory review 宣稱為 GitHub counted approval。
