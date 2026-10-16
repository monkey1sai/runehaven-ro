# Pre-Renewal 校準驗收 — 2026-10-16

本次指定的資料、狀態公式與五技能校準已落地。25/25 Vitest、TypeScript/Vite build 與 ETL 生成檔案比對 PASS。這是 rAthena fork 的 stock Pre-RE source/database 對照，不是 REA 逆向，也不把 rAthena 等同 Gravity 官方伺服器。

## 可重現方式與版本

```powershell
npm run import:rathena -- --source D:/rathena-ref
npm run check:rathena -- --source D:/rathena-ref
npm test -- --maxWorkers=2 --minWorkers=1
npm run build
```

`D:/agyGame` 不是 Git repository，沒有 commit 或 dirty 宣稱。參考倉庫 Git 查詢遇到 dubious ownership，未放寬保護；`e985006` 僅保留為使用者提供標籤。實際輸入 SHA256 位於 `src/data/generated/rathena-source-manifest.json`；本次交付檔案雜湊另見 `pre_re_file_hashes.json`。最終驗證使用窄範圍 host fallback，原因是 sandbox launcher 在命令啟動前發生 `orchestrator_helper_incomplete`；沒有改全域設定或系統保護。

## 已校準

- `tools/rathena/import-pre-re.mjs` 沿用 js-yaml，依共用與 Pre-RE footer 順序合併，排除 db/import 自訂覆寫。輸出四級共 400 格屬性、8 類武器體型修正、11 隻既有魔物與七職業 HP/SP/ASPD/Job bonus。生成檔保留 GPL v3-or-later 來源與授權。
- 魔物戰鬥數值覆蓋現有 Canvas 呈現資料。巴風特 HP 668000、ATK 3220–4040、DEF35/MDEF45；小巴風特對應 BAPHOMET_／1101。經驗值亦取原表，原有掉落是明示單機設定。
- HIT=BaseLv+DEX、FLEE=BaseLv+AGI；基礎 Def2=VIT，結算另依玩家/魔物各自的 VIT 隨機區間。Mdef2=INT+floor(VIT/2)。
- CRI 依此快照實際 source 千分率 `10+trunc(LUK*10/3)`，Flee2=`10+LUK`，保留小數；玩家對魔物扣除 target LUK×0.2% 抗暴。移除 Renewal 的暴擊 1.4 倍。
- Bash 命中修正套在命中率上，SP5→6有8→15跳階；Mammonite 每級100z；Double Strafe二段；Shower80→125%；Cart按空車150→滿載250%，且先武器屬性再 Neutral 修正。
- 負屬性表項以 stock attribute recovery 回血，應用層限制至怪物 MaxHP。物理技能明示沿用武器屬性。普通魔物攻擊依 stock attack_attr_none 不套魔物防禦屬性。
- Job bonus按實際 Job level事件累加；HP/SP取職業等級表；基礎 ASPD 改用來源武器delay公式。資料與五技能消耗由應用與測試共用。

## 驗證結果與界線

| 證據 | 結果 |
|---|---|
| ETL `--check` | PASS，3個輸出位元組一致 |
| Vitest | PASS，2檔25項 |
| TypeScript/Vite | PASS，JS `index-CPUP3xbX.js`、CSS `index-DZBoPbpf.css` |
| 獨立 QA | 初次直接讀 source/code 找出 Cart第二次屬性修正；修正後片段覆核通過。後續環境阻礙使 reviewer 全檔重讀與獨立重跑 NOT_RUN |
| 可見 Chrome | PASS：Canvas、面板、手推車slider、商人施法與狂擊升級 |
| Console | 本次捕捉 error0/warning0 |
| 音訊引擎 | WebAudio realtime context=running、48000Hz；人耳聽感 NOT_RUN |
| 60fps | UNVERIFIED：兩次有界 Runtime.evaluate採樣逾時，沒有量測結果 |
| MVP通關與長時間平衡 | NOT_RUN；保留原表強度，不能以低等角色沙盒測試宣稱全遊戲平衡 |

可見操作使用 Chrome 553×645，頁面 visibility=visible/focused=true。商人Lv5快捷列顯示5sp/500z，鍵盤1施放後 SP46→41、戰鬥訊息254傷害；Zeny12500→12022含擊殺獎勵，不能把淨減478當作技能費用。狂擊從Lv5的8sp經真實UI升級到Lv6的15sp，技能點41→40。窄視窗面板原本超出左側，已加入850px以下位置限制。

![狂擊Lv6與15SP](pre_re_bash_lv6.jpg)

完整機器可讀觀察與環境失敗保存在 `pre_re_validation.json`。Vite為本次啟動，交付時保留 `http://127.0.0.1:5173/` 供使用者操作。

本次不宣稱整套 battle pipeline 100% 相容。既有魔法/治癒/精煉/卡片/buff與伺服器AI尚有近似；車重為明示沙盒 adapter，未建立完整手推車庫存/State:Cart。來源快照缺少 aggressive bit宣告header，0x4相容性假設已記錄於匯入器README。以上限制不以測試/建置成功掩蓋。
