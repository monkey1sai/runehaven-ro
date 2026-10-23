# 六素質 PvP 練習 v1

本次範圍來自 2026-10-21 使用者「六大素質對實際 PvP 戰鬥接合」要求。沿用 `three-foundation-v2/SPEC.md` §9／§11 的原創候選，採 Extend＋Compose。來源對照見 `docs/research/six-stats-20261021.md`。本頁定義本次有界練習，不代表完整 F1、多人 PvP、公平性、裝備卡片或正式獎勵保存完成。

## 身份與合法角色

- 新模式 `rh:mode/pvp-six/v1`、skill prefix `rh:pvp-six/v1/`；ARCH 預設與來源研究頁保留舊規則、無新 RNG。
- Base20、Job10，裸裝劍士／法師；六項 base 1..99，使用原配點成本／升級帳本及職業 bonus。拒絕越界、非整數、不足點數與未知欄位。RO base、total 與映射值分列。
- 只在 ready／ended 套用配點建立新局，running／paused 不可套用；重開明確清局，沒有戰內洗點或補充資源。劍士本階段維持練習起始戰意 1000，INT 不改戰意。魔法師使用映射 mana；沒有正式資源生成／保存。

## 原創映射

| 素質 | 實際消費 |
|---|---|
| STR | 來源 statusATK 進 physicalUnit，破擊與近戰普攻傷害 |
| AGI | FLEE 影響受到普攻的命中率；有界普攻間隔 |
| VIT | 來源 HP 進最大生命，softDEF 進物理減傷；來源 softMDEF 副項保留 |
| INT | MATK 進魔法技能傷害，SP 進 mana，MDEF 進魔法減傷 |
| DEX | HIT 影響普攻命中；有界非零施法加速；statusATK 副項只計一次 |
| LUK | CRI 進普攻暴擊率、目標 LUK 抑制暴擊；statusATK 副項只計一次 |

沿用 profile 的 HP／mana／physicalUnit／magicalUnit 有界量值。令總素質 A／D：

- AGI haste bp = floor(1000 A/(A+100))；普攻間隔 max(1000, floor(1500×10000/(10000+haste))) ms。
- DEX haste bp = floor(1500 D/(D+100))；非零讀條 max(800, floor(baseCast×10000/(10000+haste))) ms；瞬發維持 0。
- 普攻命中 bp = clamp(9000+20(HIT攻−FLEE守),7500,9900)。暴擊 bp = clamp(round(100(CRI攻−0.2 LUK守)),0,1500)，成功暴擊倍率 1.5。
- 物理／魔法減傷 bp = floor(2000 R/(R+200))，R 各為來源 hard＋soft 的非負和。這是本作指標，並非 RO 原傷害公式。
- 原技能傷害 × burst × (1−reductionBp/10000) × guard × 暴擊倍率，僅末端 round。普攻係數 0.5；主動傷害必定命中、不暴擊。本階段只有普攻擲命中／暴擊，打斷、防禦不擲骰。
- GCD、獨立 CD、DR、學派鎖定、控制時間、移速完全不受素質 haste／防禦影響；來源 DEX150 瞬發不帶入。

## 普攻與時間

T／按鈕明確切換普攻。兩職業本階段皆為近戰 3m；未配置遠程武器。對手同樣使用近戰普攻與固定寒冰節奏，夥伴保留打斷指令。仍是本機合法練習行為，非完整 PvP AI。

啟動普攻先等完整 interval；成功 launch（含 miss）後排下一 interval，blocked 則 20ms 後重查。普攻到期時刻獨立加入排程，不四捨五入到 tick。暫停停止模擬；關閉／結束移除命令。冷卻未過、施法、硬控、距離／LOS 或死亡不能攻擊，不耗 RNG；可移動近戰攻擊，無補發積欠連擊。固定 20ms 移動 tick：同時到期時移動／既有 core 事件先結算，再依 actor 順序處理普攻；次數只受模擬時間，不受畫面 FPS 影響。

固定種子 1 的版本化 PRNG；每次合法普攻先 hit，命中才 crit。快照記種子、計數及狀態，事件明示 miss／critical 和傷害。拒絕指令、取消、控場、打斷與防禦不推進 RNG。重開固定 seed 可重播；種子不由模型或玩家戰中變更。

## 驗收

1. 同成本合法模板比較，六項至少一項實際可觀察收益；UI 預覽與本局實際快照一致，無隱藏送點。
2. 實際攻擊事件驗 STR／INT 傷害、VIT 耐久、AGI 普攻頻率／閃避、DEX 命中／讀條、LUK 暴擊；不只測顯示函式。
3. 固定 seed、FPS／時間分割等價，禁止指令無 RNG／資源副作用；可取消假唱、打斷、走位 LOS、防禦交換與夥伴操作回歸。
4. 極端總素質純映射檢查安全上限／800ms／1000ms，實際 profile 仍拒絕非法高配點；卡片輸入未開放，不能用調試繞過。
5. source-study／ARCH 預設原測試不變；必要全套 tests／build、獨立審查、可見 Chrome 真實輸入及截圖。效能與音訊證據單獨列狀態。
