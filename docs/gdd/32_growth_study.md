# GDD32 — 合法等級與六素質成長研究

本次使用者授權本機實作與背景 MCP 驗收；不含 push/PR/merge。基準 688f6c138335b81eac884e051a58bc7fa9beb0e9；專屬 Codex worktree。

兩職業裸裝、Base10/15/20、Job10；all1 + 48 初始點，逐級 floor(L/5)+3，預算82/108/139。固定原始 YAML 與 manifest 的 SHA256；來源 base HP/SP 分別為劍士123/30、194/40、282/50與法師102/70、147/100、199/130。完整候選0.3.1仍是draft；本片只採已獨審的成長研究計畫，不啟用正式產品policy。

沿用現行RuleBook、六素質映射、技能、戰鬥核心與復盤，新增獨立版本成長catalog與TS參考核發；舊20/10與固定法師練習維持。新輸入先嚴格驗整數白名單、職業、欄位、資料版本與列，不能把getter clamp/trunc當驗證。

戰前成長編輯：G進入；1–6選素質、Q/E減增、R循環階段、X明確選all1種子、B切換職業、T套用、G取消。所有編輯只作用draft；切換超預算整份拒絕，draft/applied/stage不變。不靜默裁點或送點。Apply後以同份immutable profile開局。戰中/暫停/固定演練/法師模式鎖定，摘要不可變且身份含階段與來源。

驗收：來源重現；嚴格非法/邊界輸入；帳本；切換/Apply/Cancel/StartRound；預覽=核發=事件；同階同成本、同路線成長、不等階段三層對照；既有時序護欄與舊模式回歸。原生與TS各自計算，expected不作產品計算來源。

開發與驗收沿用MCP流程；使用者後續明確授權的正式host例外涵蓋Git身分/status唯讀核對、本工作樹背景UBT及正常日誌、背景MCP launcher與本工作樹Unreal驗收子程序（包含引擎正常初始化缺少的HKCU MachineId）。不手動修改登錄值、ACL、擁有者或safe.directory。Unreal實際操作以安全MCP bridge背景PIE驗收，另以專屬offscreen原生場景測試補驗產品暫停/模式鎖定；不搶焦點、不碰現有視窗，不改HP/CD/資源偽造成功。橋接不可用記HELD。工具測試、引擎行為、自然OS輸入、人耳與FPS分列。XP/升級發獎/轉職/技能解鎖/裝備/卡片/保存/AI策略均不接。

規劃獨立architecture reviewer ACCEPT；產品變更後須獨立source/runtime審查。

2026-10-28 範圍確認：Pixel Streaming 是後續獨立切片，不是本片完成條件。本片不為串流修改插件、建置或 MCP 設定，不啟動串流程序。交付附基準 commit、變更檔案 SHA256 清單、背景啟動入口與分層驗收結果。

成長編輯器內 Tab 循環敵方 Base10/15/20；只改 draft，Apply 才生效、Cancel 還原。敵方沿職業主素質25、其餘1（spent66），同樣 Job10，介面及復盤揭露雙方等級與花費。開局啟用現有戰術 AI（預設 Classic/Aggressive；保留既有已選策略），不新增 AI 策略。戰中 Tab 維持選敵。

後續串流切片（僅記錄目標、未實作未驗證）：Codex App 內部瀏覽器 → 試玩網頁 → Pixel Streaming → Unreal 主機。驗收應分開記錄網頁開啟與實際遊玩，實測 WebRTC、鍵盤滑鼠、滑鼠鎖定、聲音，以及配點→開始對練→基本操作；不以此增加本片門檻。
