# 原創林緣小樣驗收

日期：2026-10-22。目標依使用者「採用建議」及 GDD12；主控使用專屬 `codex/combat-greybox-20261021` worktree。成果是原創離線地形資產及 Unreal 匯入候選，沒有宣稱原版天堂圖像還原或 Unreal 可玩版本已完成。

## 產物與檢查

- 原創 32m×32m 地表、約4m土路、3種橡樹、2種岩石、草叢、1m立方尺度測試；共9個 FBX 模組、173個場景實例、46,472個三角形（未含 QA 標尺／碰撞），低於100,000預算。
- 原創四象限 atlas，實際1254×1254，SHA256見資產 README；原始與修正 prompt 已保存。它不是2048或經過無縫驗證的材質；Unreal streaming／mip仍需實測。
- 建置程序檢查有限座標、UV0範圍、UCX封閉凸性、三角形預算與通路寬度。另開獨立 Blender 程序讀實際母檔並重新匯入9個 FBX，對照bounds、物件名稱、三角形數與材質圖像連接。
- 原創1m網格採整格＋0.4m角色半徑的保守測試，南北端4鄰接連通；對障礙物外接圓重新密集採樣後，中心線最小淨空半徑2.871620682m，高於1.5m要求。這證明樣本內通道沒有指定碰撞侵入，不是完整角色控制器／世界邊界驗證。
- 母檔內固定正交鏡頭，俯角55°、位置方位45°；實際 Cycles 1920×1080 預覽已由主控與獨立 reviewer 檢視。沒有鏡頭動態、角色WASD或真實FPS證據。

## 獨立審查

`/root/unreal_duel_preplan` 未參與候選實作，以唯讀角色完成設計與候選審查。設計 ACCEPT；第一份候選 ACCEPT，沒有阻斷。Reviewer 親自重新核算173實例／46,472三角形、導航格違反數0、淨空半徑2.871620682m，核對貼圖hash，並看過實際渲染。FBX round-trip 部分是程式／執行紀錄查核，reviewer 沒有親跑 Blender 或 Unreal。

第一候選被審的 build script SHA256 `91AE1BBD2AFE5C871CCB7A614E9C4824D995DFE24F782424A8E4E1E31053BFC1`，verify script `82164DED4696E71542C99DB52B014741BDC714B319CDB91D19D9E0D61FECDD2A`，validation JSON `DC3806414618BC6EF63542A129BF888844178EFB8302C423743926DA1628F6A6`。後續主控補正 QA 標尺底端並新增bounds斷言；最終有界複核與hash另記在本文件及 artifacts.sha256.json，不沿用舊hash冒稱最終版本。

最終有界複核 **ACCEPT，no blocking issues found**。同一獨立 reviewer 比較封存前版與最終script／JSON、讀回logs、再次查看實際預覽；標尺實測 Z=[0.0, 1.7999999523162842]m，其餘幾何／通路／9模組結果維持PASS。reviewer沒有執行建置或引擎；結論依來源差異、產物hash、紀錄與圖像。

| 最終產物 | SHA256 |
|---|---|
| build_forest_edge.py | 4A1C43FE096029C4E5E5CF5FF28C78A1BA595B48363BB15ACFC20D80DADBF3B3 |
| verify_forest_edge.py | AF9D6B93E625DF51B95572F734C7E94E63EAFA316BC4EF14AF694594F355830F |
| validation.json | 6C85DDD65A66F13107F0E78A7CC63D9223E0433D4FBF56602F0B01584EE416FD |
| ForestEdge_Original.blend | 67808D5AA5123D1C51FBD002F53BF22C39C71E991B94DB0F0A1D21CA0E10C868 |
| forest-edge-preview.png | 5892560139EA750AAF420DEBD69A53AF7AFB1E28B1BE754754F80B5BE9C595B1 |

另已封存23個資產／工具／規格／檢查收據的hash，生成後逐檔讀回比對PASS。任務入口已更新為離線小樣完成、Unreal實機HELD。

## 已知限制與下一步

這是第一版美術小樣。樹冠仍呈團塊輪廓，路肩交界偏硬；預覽邊角的灰區是方形地塊外部，沒有製作無限地形。後續藝術精修可處理樹冠邊緣、路肩過渡與材質重複，但不因此擴成本輪完整地圖。

**Unreal 匯入／實機驗收 HELD，尚未執行。** 本對話 Unreal MCP 工具已載入，但一次 runtime_report 於60秒逾時；常見引擎／專案位置未定位，已請使用者提供 UnrealEditor.exe 或 .uproject 路徑。沒有因工具載入就宣稱 Editor 已連線，也沒有在缺少前置時重試或更改 bridge。

接續順序：定位實際引擎／專案 → 依既有 loopback／token 安全條件接通 → 在獨立內容目錄驗100cm立方體、材質／UCX與非對稱地形軸向 → 接合固定鏡頭／WASD驗通道、樹冠遮擋、邊界與FPS。這些引擎結論不能由 Blender PASS 推定。

正式獎勵與保存未接；沒有新增遊戲玩法、push、PR、merge、部署或引擎安裝。Chrome恢復額度仍5／5／0，本次沒有瀏覽器恢復。所有先前候選保留；本 worktree 尚有未合併成果，不能清理。

## 執行收據

- `execution.md`：前置／baseline失敗與修正，未降低門檻。
- `build.log`、`validation.log`、`validation.json`：實際指令結果；詳細指令在資產README。
- `inputs/`：標尺補正前的來源與驗證收據。
- `artifacts.sha256.json`：23個最終產物、工具、規格與執行收據的可定位hash，已逐檔讀回比對。
