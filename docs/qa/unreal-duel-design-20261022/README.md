# Unreal 對練設計審查收據 — 2026-10-22

結果：**設計一致性 review ACCEPT**，無剩餘阻斷。只交付書面設計與任務入口；未實作、安裝、啟動 Unreal 或進行實玩。

## 候選與範圍

- 文件：[固定斜俯視與六素質攻防設計](../../superpowers/specs/2026-10-22-unreal-duel-design.md)。
- Spec ID：`RH-UE-DUEL-DESIGN-1`；最終 SHA256 `E7B6C78E7C23AF3FFE9F86BB7CFC561867ED77F55DC6BFD168AC2493878C92D0`。
- 主控唯一 writer：`D:/agyGame/.worktrees/combat-greybox-20261021`，branch `codex/combat-greybox-20261021`，HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`。未提交候選不冒稱 HEAD 內容。
- 本次變更僅 `docs/current_task.md`、新 spec 與本收據；原 TS 候選／歷史研究／QA 保留。
- 使用者最新「符合」確認正面、具資格的被動招架完整抵消一次可招架近戰物理傷害。係數、職業資格與工程方案明示為原創設計預設，沒有冒稱原作或平衡已驗。

## 獨立 review

Reviewer：原生 `/root/unreal_duel_preplan`，`architecture_reviewer`，唯讀、未參與候選編寫；沒有啟動子代理、執行產品測試或引擎。先前方向與迴避／招架增量 checkpoint 已 ACCEPT，本次再審完整書面候選。

1. 全文審查候選 SHA256 `B66A49508D4EA6F117D8B5FED41F7A93CDFB477FE869FF4FCDDDB87671E0EF2A`：核對八個來源 hash 均相符；單一迴避對抗、招架資格／上限、互斥結果／固定 RNG、選敵／LOS、C++ 狀態權威與空間回放設計一致。發現一項 P2：資源／CD 時點文字可能把讀條取消或 LOS 結算失敗變成先扣資源，與既有 core／duel.test.ts 基線矛盾。判定 `needs-follow-up`。
2. 主控修正：明列 `cast-started` 開始 GCD／讀條；`cast-launched` 通過資格後才付資源與啟動獨立 CD；取消／資格失敗不扣資源，取消按原 token 規則處理 GCD；合法發動後 dodge／parry／空斷仍付費。另補普攻初次等待、20ms 重驗、關開不得清 CD。
3. Reviewer 對最新第 35–41、64–67 行有界讀回並重新取 hash，確認與現有 core 一致；其餘沿用全文審查。最終 hash 如上，**ACCEPT，沒有剩餘阻斷問題**。

非阻斷風險：DEX 多重收益、魔法／物理避免傷害不對稱、移動朝向手感、Unreal 空間查詢與鏡頭舒適度；均列入後續實作驗收，沒有改成已驗結果。

## 本輪檢查與界線

- 主控與 reviewer 分別枚舉候選公式：HIT–FLEE 差 -500…500、DEX 1…200，共 200,200 組；負機率／合計超過 3000bp 均為 0；DEX40 的 rawParry=428bp。只驗算指定範圍結構，不是遊戲測試或平衡驗證。
- 文件無 TODO／TBD／placeholder，未加入尾端空白；相關本地引用存在。來源與最終 spec SHA256 另以檔案讀回核對。
- 既有 source/tests 是讀取證據，本輪不重跑 236 tests／build，不把歷史結果換成新 Unreal PASS。
- 實作、Unreal runtime、玩家舒適度、可聽音效、實機效能：**NOT_RUN**。先前 Chrome 恢復總 5／已用 5／餘 0，未操作或恢復瀏覽器。
- 既有 worktree 含未提交遊戲候選與證據，保留由主控負責。沒有新 commit／push／PR／merge、引擎或 MCP 設定變更。

下一個開發方向已寫入設計第 8 節：先核對環境，做可見固定鏡頭／WASD 舒適度小樣，再移植規則及新攻防。這是後續順序，不是本輪已開始實作的宣告。
