# Runehaven Unreal MCP 安全橋接

沿用 `unreal-engine-mcp-server 0.5.30`、SDK `1.32.1`、ws `8.22.0`，透過真正的 stdio MCP client/server 操作 Editor PIE。相依 body-parser 固定修補至 2.4.0，消除 GHSA-27r3-jxmh-p828；舊安裝須使用本 lockfile 的 runtime。CLI 是受限的本機會話啟動器，不是通用 Editor 管理介面；安全邊界由原生插件再次執行。正式獎勵與保存未接入。

## 使用

Windows、Node 22 或更高版本、已安裝 UE 5.8 Editor 與 C++ toolchain。每個開發 session 在自己的 worktree 執行。已安裝的相同 runtime 可共用唯讀；未安裝時在本工具的 `runtime` 目錄執行 `npm ci --ignore-scripts`，lockfile 固定依賴來源與 integrity。此命令會下載 npm 套件，需有相應網路授權。

PowerShell 中只設定非秘密路徑，不使用 `.env`：

```powershell
$env:RUNEHAVEN_UNREAL_EDITOR = '<UE 安裝目錄>\Engine\Binaries\Win64\UnrealEditor.exe'
$env:RUNEHAVEN_UNREAL_MCP_HOME = '<包含 node_modules 的 runtime 目錄>'
npm run unreal:mcp:build
npm run unreal:mcp
```

也可以使用 `--editor <完整 exe 路徑>`、`--mcp-home <完整 runtime 路徑>`。build 僅接受 `--editor`。建置使用一般 RunehavenEditor project target，包含遊戲本體與專案已啟用的橋接插件，不使用只裁留插件輸出的 `-Plugin` 模式。建置成功才寫入來源與兩個 DLL 的雜湊綁定；來源／DLL 變動後須重新 build。所有輸出在本 worktree 的 `.local/unreal-mcp/`，不提交二進位編譯輸出。依賴 tree digest 在 import 前驗證，變更依賴不得直接更新 hash 假裝是原版本，須重新審查／驗收。

CLI 每行一個 JSON，依序執行並只回報固定摘要：

```json
{"op":"start"}
{"op":"policy"}
{"op":"play"}
{"op":"screenshot","filename":"capture-start.png"}
{"op":"key","key":"M"}
{"op":"screenshot","filename":"capture-mage.png"}
{"op":"stop"}
{"op":"audit"}
{"op":"close"}
```

測試未提供授權時的關閉狀態：另一個新的 CLI 會話只輸入 `{"op":"missing"}`，會自行退出。`close` 也自行退出，EOF／SIGINT／SIGTERM 會清理本會話程序。每個會話只能啟動一次，重開請重新執行 CLI。`policy` 必須在 PIE 尚未開始時執行。允許 key 名稱詳見 `policy.mjs` 的 `KEYS`；其他按鍵、滑鼠／桌面輸入、路徑及額外欄位均拒絕。

## 背景與安全界線

- 固定 `RenderOffScreen`、`unattended`、隱藏程序啟動，不設定前景視窗、不改動其他現有遊戲視窗。畫面由 PIE 的 MCP screenshot 保存在本次證據目錄。這個離屏 Editor 不會取代使用者原有的可見遊戲視窗。
- 只在自己的 `127.0.0.1:18943` 與直接啟動的 Editor PID 連線；埠或會話 lock 已存在便停止，絕不接管、終止其他程序或另找遠端端點。所有 worktree 共用固定埠，故同時只能有一個測試會話。
- 原生插件僅允許 PIE play／stop／pause／resume、遊戲 PlayerController 按鍵與 game_viewport screenshot。拒絕 Python、反射、console、資產／檔案管理、通用滑鼠與 Slate 桌面輸入。原生 HTTP MCP 與向外主動連線皆關閉。
- 每次生成臨時隨機 capability，只有子程序環境取得；Editor 消費後清除，不寫 config／argv／JSON。SDK 與原始回應不向呼叫端公開；MCP server 以空 cwd 啟動，子程序採環境白名單，避免繼承 `.env`、proxy、Node preload 或其他 MCP 設定。
- 每次使用新的隔離目錄；關閉後核對所屬兩程序與 listener，掃描本次證據及專案 Config、Saved/Config、Saved/Logs、Saved/Temp 的 UTF8／UTF16 token。audit 有跳過檔案會明示；不代表整機秘密掃描。
- 使用者選定的 Editor／runtime 本機程式碼與相同 Windows 使用者屬信任邊界；這不是阻擋同帳號惡意程序的隔離沙盒。不修改防火牆、權限、全域 config 或信任。
- SIGKILL、斷電或 launcher crash 無法保證 finally 執行。殘留 lock 要先讀取其中 launcherPID／證據，確認該 session 及其程序已退出後才由擁有者處理；不自動刪 lock 或按任意 PID 殺程序。
- 背景 GPU 畫面／規則操作、自然 OS 鍵盤／滑鼠、喇叭音訊與 FPS 是分開的驗收；MCP screenshot 不能代替後三者。

## 來源與維護

插件原始碼源於已安裝 npm release 0.5.30 的 `plugins/McpAutomationBridge`，附 MIT LICENSE，保留上游 README／CHANGELOG／AGENTS。`source-manifest.json` 保存 LF 正規化的上游與本地逐檔雜湊；僅五個來源檔修改：transient capability、loopback／無 token 關閉、完整 action/payload 白名單、PIE-only 按鍵，以及 UE5.8 PCG 改用既有 optional conditional linkage（避免 data symbol delay-load LNK1194）。未改遊戲公式、獎勵或保存。

`npm run test:tools` 在 Linux／Windows CI 驗證命令、環境、原生結果、port 解析、內容綁定與插件來源。UE 編譯、實際認證／負向測試、兩次新會話與法師對練須在安裝 Editor 的 Windows 背景完成；CI 綠燈不等於 UE runtime 通過。
