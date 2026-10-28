# GDD32 合法等級與六素質成長驗收

## 最終本機驗收（2026-10-28）

功能、編譯、確定性測試與背景實機驗收已完成；最終獨立唯讀source/runtime審查ACCEPT，無阻擋性問題。reviewer逐一核對239個build inputs與兩DLL、86筆runtime receipts及原始測試報告；授權段已同步後續有效範圍。未push/PR/merge。版本為基準commit加delivery-manifest.json逐檔SHA256，不能把未提交候選當作main。

- Web 277/277、橋接policy/source 6/6、原生規則20項與新增成長暫停場景1項成功。新場景以獨立offscreen -game進產品控制器，逐幀驗證pause時stage/job/enemy/draft/applied/reference與Apply/Cancel/StartRound均鎖定、Enter恢復後可編輯。沒有改橋接Escape路由。
- 最終場景v3亦透過M/G/F12跨幀輸入證實法師模式及固定演練拒絕成長編輯；原始報告.local/growth/pause-scene-v3/index.json，result.json為Success/exit0。戰中G拒絕的實際收據位於session-oLuI4X及runtime-duel-paused.json，不借用五場自然結算代驗。
- mWLB8x五場使用v2場景測試版本；最終v3建置只追加DuelGrowthPauseTests.cpp模式鎖定測試，沒有更動產品程式或橋接。兩次執行證據分列，不宣稱是同一DLL。
- source/DLL正常UBT綁定；host背景session-mWLB8x認證/政策拒絕/PIE/key/screenshot成功，五場自然death結算；完整收據在.local/growth/runtime-acceptance.json。
- 所有場次Apply預覽=開局核發=不可變摘要；後續編輯沒有改寫前局摘要。實際技能成本合計與paid一致，成功施法時距與核發castMs一致。INT路線火焰1493ms、DEX25為1453ms。
- 四次實際火焰命中在無額外攻擊/防禦modifier及critical的觀測下，核發量173.6/177.6/177.6/160經敵方230bp減傷與取整，等於事件170/174/174/156；其餘兩場零命中仍保留。
- 三層對照：同階同成本Base15 INT25/DEX25均spent66；同路線Base10/15/20 INT20/25/30 spent47/66/86；跨階Base20對Base10明示雙方等級並標Different setup，不作直接平衡比較。
- 先前session-iKHH35已證草稿取消、超預算降級整份拒絕、取消職業/敵階變更、modal中拒絕開局；原生333案例覆蓋兩職業合法/非法核發。
- 舊M法師模式回復Base20/Job10且F3可開局，capture-legacy-mage-ready.png/live.png。舊規則與攻擊回歸由原生測試及Web測試支持。
- 最新安全close：ownedProcessesGone=true、listenerGone=true；audit36 files/matches0/skipped0。專屬工作樹保留未提交交付，不刪來源或證據。

| 玩家 / 敵方Base | 配點（其餘1） | spent | 自然終局ms | 玩家傷害 | 結果 |
|---|---|---:|---:|---:|---|
| 10 / 10 | INT20 | 47 | 46191 | 0 | defeated |
| 15 / 15 | INT25 | 66 | 47693 | 170 | defeated |
| 20 / 20 | INT30 | 86 | 49591 | 348 | defeated |
| 20 / 10 | INT30 | 86 | 46591 | 0 | defeated |
| 15 / 15 | DEX25 | 66 | 46591 | 156 | defeated |

這些是合法操作、成長差異及資料一致性證據；操作時機不完全相同且樣本少，不宣稱全域PvP平衡、勝率改善或玩家技巧驗收。零傷害/被打斷如實保留。自然OS鍵鼠、人耳聲音、FPS與Pixel Streaming仍NOT_RUN且非本片完成條件。

啟動入口：unreal/Runehaven/Runehaven.uproject，地圖/Game/Forest/Maps/ForestEdge；背景入口tools/unreal-mcp/cli.mjs --editor "D:/Epic Games/UE_5.8/UE_5.8/Engine/Binaries/Win64/UnrealEditor.exe" --mcp-home "C:/Users/IOT/.codex/worktrees/growth-study-20261028/agyGame/tools/unreal-mcp/runtime"。必須在本工作樹且build binding有效；依序start/policy/play，再G編輯/T套用/F3開局。Bridge Escape會結束PIE、F8可能被Editor攔截，背景驗收採自然結算及stop/close清理。

## 過程紀錄（下列待驗/HELD為當時狀態，以上述最終結果為準）

範圍：兩職業裸裝 Base10/15/20、Job10、六素質草稿/核發/對練與三層對照。XP、獎勵、保存與 Pixel Streaming 排除。

版本基準：688f6c138335b81eac884e051a58bc7fa9beb0e9；本機未提交的專屬 worktree。最終來源檔案 SHA256 見 delivery-manifest.json。原生 source/DLL 綁定見 .local/unreal-mcp/build.json。

## 確定性結果

- TypeScript 277/277（17 files），含成長35項；.local/growth/final-web-tests.log。
- 安全橋接 policy/source 6/6；.local/growth/final-bridge-tests.log。
- Web build 與原生 project UBT 成功；最後建置為資料展開後的正常 up-to-date build，重新產生綁定。
- 原生 Growth3、Rules12、Stats5，共20項成功。Growth ProfileParity逐欄比對333案例（217核發、116拒絕）。Rules CombatParity涵蓋65情境/1578步/39非法配置。
- 原始報告 .local/growth/automation-v2-Runehaven.{Growth,Rules,Stats}/index.json；Rules最初2項失敗由 automation-v3-Runehaven.Rules.Combat/index.json 補驗閉合，並非改寫舊報告。Stats一項引擎HTTP重試warning，沒有測試失敗。
- 原生摘要 .local/growth/native-summary.json；來源追溯見 preflight.md。

## 保留的失敗與修復

初次原生啟動因預設DDC不可寫失敗；採引擎支援的 InstalledNoZenLocalFallback 與本工作樹 .local/unreal-mcp/ddc，日誌確認 Writable。沒有改ACL/owner/safe.directory。

Combat測試最初載入的是133-byte LFS pointer。依既有物件 SHA256 74ff6ed84f3af77216a35bc19cc3d1d6e46aa0977e763ac6a8cb2bed03e2665f、28343983 bytes 還原，沒有重生oracle。資料變動後安全入口以 BUILD_BINDING_MISMATCH 拒絕；經正常已授權host UBT更新綁定。錯誤selector Runehaven.Attack 沒有命中，不能當PASS；三項AttackV2已在Rules內通過。

新鮮worktree的 -Plugin foreign build曾只建插件；現改正常project target，保全並移除本任務單一失效makefile快取後完整建置成功。一次 SharedRef 編譯錯誤已修。詳細既有收據留於 .local/growth。

## 實機與入口

背景 MCP 實機驗收部分通過，整片尚未完成。session-iKHH35已證草稿取消、超預算降級原子拒絕、職業/對手取消與編輯中F3拒絕。session-oLuI4X已證Base10套用開局、戰中G拒絕、AI攻擊及停頓保護後Enter恢復。自然終局、15/20與跨階/同成本對照尚待完成。

Escape先被UE Editor StopPlaySession攔截，不是產品暫停；F8亦有Possess/Eject衝突，未把工具成功算作Finish。保留來源/原生驗證與實機缺口。兩舊會話均正常清理，使用者重開機前明確暫停，後於2026-10-28要求恢復。

恢復後source/DLL binding PASS、無lock/listener，基準未變。session-vTLJbm未到bridge退出，新增不含秘密的process-exit/startup-failure收據後，session-F7U756為EDITOR_EXITED code0/signalnull；實際crash bundle在unreal/Runehaven/Saved/Crashes/_0000，SecondsSinceStart0、EXCEPTION_ACCESS_VIOLATION null。不能以退出碼0當成功。獨立review以Core.dll exports/.pdata對應GetMachineId/GetLoginId/SetStoredValue/LogfImpl與CSV metadata初始化來源，定位正常識別資料寫入失敗後的早期logging crash；未證實特定Win32錯誤碼或宿主身分，不把UTS警告當因果。

狀態ENVIRONMENT_FAILURE，runtime HELD。未讀registry值、未改權限/registry/safe.directory、未繞過MCP安全面。最新清理ownedProcessesGone/listenerGone=true，audit16 files/matches0/skipped0（此掃描不涵蓋crash dump，不是整機秘密掃描）。下一步需使用者擴正式host例外至同一背景MCP launcher與其Unreal子程序；原host授權只有Git唯讀及UBT。後續仍使用原MCP policy/input/screenshot，不做前景或串流。

獨立review接受最小診斷變更，runtime不因此通過。引擎正常初始化可能寫入的精確位置為 HKEY_CURRENT_USER\Software\Epic Games\Unreal Engine\Identifiers 的 MachineId 值（只在沒有有效值時生成）；不手動讀寫該值。待授權命令為 node tools/unreal-mcp/cli.mjs --editor D:/Epic Games/UE_5.8/UE_5.8/Engine/Binaries/Win64/UnrealEditor.exe --mcp-home <本工作樹>/tools/unreal-mcp/runtime，由正式host以隱藏背景程序執行，同一安全MCP生命週期。

專案入口 unreal/Runehaven/Runehaven.uproject；地圖 /Game/Forest/Maps/ForestEdge。安全入口 tools/unreal-mcp/cli.mjs，啟動參數見工具README。先核對建置綁定，再 start/policy/play，所有輸入經現有白名單送PIE，RenderOffScreen，不操作前景。

G開啟成長；1–6選素質、Q/E調整、R循環玩家階段、Tab循環對手階段、B切職業、X明確重設all1、T套用、G取消；F3開始、Tab選敵、F8結束、F1關閉摘要後可重新G編輯。輸入與規則細節見GDD32。

自然OS輸入、人耳聲音與FPS不以背景MCP代驗。未push/PR/merge。後續Pixel Streaming切片自行驗證Codex App內部瀏覽器網頁/WebRTC/鍵鼠/滑鼠鎖定/聲音與配點→對練→基本操作。
