# 五職正式入口與第一區重開驗收

**PASS。** ForestEdge 以五個新角色槽開始。野蠻人與死靈法師各擊倒荊背獸、領取首勝 100 探索 XP、升到區域等級 2 並在營地穿戴指環。第一個遊戲程序完全結束後，另一個程序從同一存檔恢復五個角色。兩個主測角色保有首勝、等級與已穿戴的指環，再各自對同種敵人贏得第二場。聖騎士另測進場撤退，維持零經驗、零勝場及無裝備。

| 角色 | 第一場進場 HP → 重開後第二場 | 同技能對荊背獸的實際傷害 | 結束後 |
|---|---|---|---|
| 野蠻人 | 2257 → 2259 | 劈砍 134 → 136 | 2 勝、200 XP、區域等級 2、指環階級 1 已穿戴 |
| 死靈法師 | 2181 → 2183 | 骨矛 208 → 212 | 2 勝、200 XP、區域等級 2、指環階級 1 已穿戴 |

第一程序 PID `39968`，第二程序 PID `20296`，皆正常退出。測試透過遊戲控制器的按鍵綁定操作；正式戰鬥時鐘、碰撞、敵人技能與存檔均參與。HP 由核發角色與當場實際生命核對，傷害取對荊背獸的同招正傷害事件。不同 PID 與數值增加均是測試的必要斷言。

- [新角程序](create.json)、[重開程序與實傷](restart.json)、[野蠻人第一場](barbarian-combat-proof.json)、[死靈法師第一場](necromancer-combat-proof.json)、[最終測試存檔](Progress.json)。
- [重開後的野蠻人營地](barbarian-reopened.png)、[重開後的死靈法師營地](necromancer-reopened.png)。
- [原生存檔測試](rules.json)兩項通過，涵蓋五槽保存、獎勵重送、錯版存檔保全、跨 writer 衝突，以及 Win64 實際阻擋檔案替換後釋放並重試。
- 舊訓練場的 `Runehaven.Growth.PauseOwnership` 在相同 DLL 的獨立遊戲程序通過，涵蓋舊快捷鍵切入配點、暫停與恢復操作；完整結果在同一測試目錄的 `legacy/index.json`。
- Web 回歸 19 檔、315 項通過；TypeScript／Vite 與 Unreal 5.8 RunehavenEditor 建置通過。首次整合建置曾因 UHT 產生的建構式看不到完整存檔型別而失敗，修正標頭後完成建置及上述驗收。
- 原生遊戲 DLL SHA-256 為 `d5c6d9c3787dc7e03dd2120bd86befe73cb0bc8d2ca21158d7b0af89521575a1`。來源基準為 `addef2d76fdfd7f60a1763b43c02633829a8702d`，修改保存在本報告所屬提交。
- 獨立唯讀 QA 已核對三階段報告、五槽最終存檔、兩個遊戲 PID、引擎實際傷害事件與 DLL 綁定，接受本次里程碑的離屏 runtime 證據。

## 重現

在完整還原此版的 worktree 依序執行，editor 引數可改為自己的 Windows UE 5.8 安裝路徑。

```powershell
node tools/unreal-mcp/build.mjs --editor 'D:/Epic Games/UE_5.8/UE_5.8/Engine/Binaries/Win64/UnrealEditor.exe'
node tools/unreal/first-region-journey.mjs --editor 'D:/Epic Games/UE_5.8/UE_5.8/Engine/Binaries/Win64/UnrealEditor.exe'
```

本次完整引擎日誌及自動化報告保存在工作樹的 `.local/first-region/f4e991f7-bb3b-494a-a009-3f92059fbe98/`，原始場景截圖保存在 `unreal/Runehaven/Saved/Automation/FirstRegion/F4E991F7BB3B494AA0093F92059FBE98/`。每次重現都會建立新的 GUID。

本次以 Unreal 實際遊戲程序離屏渲染及自動鍵盤輸入驗收。人工滑鼠操作、主觀手感、人耳音效、FPS 與獨立封裝發行檔均為 NOT_RUN。另三職的完整成長戰鬥留待首版後續階段。
