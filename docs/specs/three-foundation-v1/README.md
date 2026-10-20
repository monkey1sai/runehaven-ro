# Runehaven 三系複合基底 SPEC

**版本：RH-FOUNDATION-SPEC/0.1.0　狀態：完整設計草案／未核定、未實作、未做本輪獨立review。**

> WoW定義怎麼打；RO定義怎麼養；天堂定義為什麼長期回來。AI讓開發更有創意、世界與夥伴更有反應，但不替代明確的遊戲規則。

## 閱讀順序

1. [SPEC.md](SPEC.md)：24節完整產品／規則規格；含戰鬥、六素質映射、職業技能、配裝卡片、練功打寶、AI、存檔、效能與設計決策。
2. [CONTRACTS.md](CONTRACTS.md)：資料／模組邊界、單位、Command／Event、RNG、原子RewardTransaction與Save契約。
3. [candidate-config.json](candidate-config.json)：可解析的候選係數、12個原創技能概要、長期收益與算例。它是**設計配置**，不是完整可執行SkillDef／正式content pack；還須依CONTRACTS補足資格、provenance與全部必填資料。
4. [ACCEPTANCE.md](ACCEPTANCE.md)：需求到34組Given/When/Then驗收，以及數值／失敗／實玩／性能門檻。
5. [ROADMAP.md](ROADMAP.md)：M0–M6工作包、依賴、分工、交付與後續擴充。
6. [SOURCES.md](SOURCES.md)：已知來源／候選現況、Q1與F1界線、REA與來源閱讀的差異。
7. [validation.json](validation.json)：本輪作者文件自檢實際結果；不是產品tests或獨立review。

## 使用方式

- 設計核定時指定本SPEC版本、候選配置digest與D01–D05接受／修改項目。
- 工程以ROADMAP的一個slice為範圍，將ACCEPTANCE適用列轉為Vitest／故障注入／實玩操作。
- 每新增來源技能、卡片或經濟機制保留source→mapping→acceptance，不改凍結來源原值。
- Q1是有限研究；F1是本次新增產品提案；現有P1b候選尚未進main。不可把這份完整規格說成現有遊戲已具備全部能力。

## 本次自檢

在此worktree根目錄執行（只讀產品與來源，寫入本SPEC驗證報告）：

```powershell
node docs/specs/three-foundation-v1/validate-spec.mjs --source-root C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame
```

沒有本機來源worktree時可不傳`--source-root`；文件／算例仍可檢查，來源讀回明標NOT_RUN，不假PASS。

## 文件位置與授權

文件位於隔離worktree `D:/agyGame/.worktrees/three-foundation-spec`，分支`docs/three-foundation-spec-20261020`，base main `82b1644f081dd23d993139a12084dfb1487d86f7`。本輪不修改產品／依賴／其他writer，不commit、push、PR、merge或deploy。

目前主checkout看不到本分支的新文件不是遺失；不要直接切main或覆蓋別人的dirty changes。需要整合時另外依Git流程與有效授權交付。
