# Jev 圖片驗收操作範圍

- 使用者：明確指定 Jev AI 驗收、允許 image，指定圖片 header，要求建立 `.env` 並於 2026-10-21 告知已填 key。
- Destination: `https://api.typesafe.ai/v1/systemone`。
- Purpose: 本任務 Runehaven 遊戲沙盒圖片辨識與驗收輔助。
- Allowed operations: 最多 3 次單次 POST；固定 `jev-1.14.0`、`TypeSafe-Danger-Zone-Images: true`；沒有自動重試，不跟隨 redirect。
- Data being transmitted: 已檢視的本任務遊戲畫面 PNG／JPEG（每張最多 2 MiB）、固定英文視覺問題；key 僅放 Authorization header，不記錄。
- Forbidden operations: 其他專案資料或畫面、聊天內容、私人 source、全域 Jev 恢復、模型產生的程式執行、部署、正式獎勵／保存。
- Stop conditions: 20 秒 timeout、HTTP 錯誤、無效 schema、回應大於 64 KiB、來源圖片漂移或超過 3 次即停止相應操作。費用依 API usage 記錄，不聲稱零費用。
- 独立安全審查 `jev_image_security`: ACCEPT；限定 image-acceptance.mjs SHA256 `071C0DBCDAFC971DECBFC43579C53C0044F4F8428912A642DDBE152517B9FF09`，5 個離線 tests 及 4 個補充檢查通過。
- 第 1 次：`historical_ready`（既有 `01-ready.png`，已在對話中檢視），僅 API 圖片／Box 能力，不算新候選或即時實玩。
- 剩餘次數依執行結果續記；失敗亦計數，不因工具或模型更換重設。
- 本機 preflight 發現歷史 `.png` 副檔名實際為 JPEG（FFD8FF）；在讀 key／送出前拒絕，API 呼叫數仍為 0。保留歷史 bytes/hash，修正 adapter 依 magic 選擇正確 MIME，離線新增測試。
- 修後程式SHA256 `601FDD303C2C27A0C8E7BB65250DA6329B35C90E61CF770CD5FAA8CE50751292`，獨立安全複審ACCEPT。測試後改名`test-image-acceptance.mjs`以避免Vitest誤發現Node test，納入`npm run test:tools`。
- API第1次成功：historical_ready，435ms，input3384/output86，ready0.97，存在0.95，Box0.78。
- API第2次成功：sandbox_ready，383ms，input3386/output86，ready0.99，存在0.92，Box0.82。之後重新讀可見UI確認仍ready，再用真實輸入開始；框沒有直接授權任意點擊。
- 最終已用2/3次，剩1次未使用。共6770 input/172 output tokens；當日官方input $0.042/Mtok算術約USD0.00028434，非帳單或結算證明。
