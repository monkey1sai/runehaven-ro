# 《仙境傳說 RO 單機版基礎底座 — 核心系統與數值設計文件 (Core GDD v1.0)》

> **文件版本**：v1.0.0  
> **負責部門**：AGY Game Studio — 首席遊戲策劃與數值設計組  
> **文件狀態**：定稿（可直接轉化為 `src/data/` 與 `src/systems/` 實作規格）  
> **設計目標**：完整還原《Ragnarok Online》Pre-Renewal（復興前經典版）核心配點樂趣、屬性體型相剋、一轉六大職業技能迴圈、卡片插槽詞綴與 MVP 打寶體驗，並針對單機版節奏微調操作手感（3C & Game Feel）。

---

## 1. RO 六大素質系統 (Core Attributes & Stat Point Allocation)

### 1.1 六大基礎素質定義與影響維度
角色擁有六項基礎素質（Base Stats），數值範圍為 `1 ~ 99`（不含裝備、職業 Job 加成與 Buff 提供的額外綠字加成）。總顯示格式為 `BaseStat + BonusStat`（例如：`STR 80 + 10`）。

| 素質代號 | 中文名稱 | 核心戰鬥與系統影響（設 `S` 為 Base + Bonus 總和） |
| :--- | :--- | :--- |
| **STR** | 力量 | 1. **近戰武器基礎 ATK**：每 1 點提供 `+1 StatusATK`，且每滿 10 點提供額外十位數平方加成 `floor(STR / 10)^2`。<br>2. **遠程武器輔助 ATK**：每 5 點提供 `+1 StatusATK`（即 `floor(STR / 5)`）。<br>3. **最大負重 (Max Weight)**：每 1 點 Base STR（不含綠字）提升 `+30` 最大負重。 |
| **AGI** | 敏捷 | 1. **迴避率 (FLEE)**：每 1 點提供 `+1 FLEE`。<br>2. **攻擊速度 (ASPD)**：依職業武器係數縮短攻擊間隔（主要攻速來源）。 |
| **VIT** | 體質 | 1. **最大生命值 (MaxHP)**：每 1 點提升 `+1%` 最大 HP（乘算：`BaseHP * (1 + VIT * 0.01)`）。<br>2. **軟物理防禦 (Soft DEF)**：每 1 點提供 `+0.8` 基礎減傷，並附帶微量隨機浮動減傷。<br>3. **HP 自然回復量**：每 5 點提供 `+1` 基礎回復。<br>4. **HP 恢復道具加成**：每 1 點提升藥水與治癒效果 `+2%`（藥水類） / 異常狀態抗性（暈眩、中毒）。 |
| **INT** | 智力 | 1. **魔法攻擊力 (MATK)**：每 1 點提供 `+1 BaseMATK`，最小魔攻額外 `+floor(INT / 7)^2`，最大魔攻額外 `+floor(INT / 5)^2`。<br>2. **最大魔力值 (MaxSP)**：每 1 點提升 `+1%` 最大 SP（乘算：`BaseSP * (1 + INT * 0.01)`）。<br>3. **軟魔法防禦 (Soft MDEF)**：每 1 點提供 `+1 SoftMDEF`。<br>4. **SP 自然回復量**：每 6 點提供 `+1` 基礎回復；當 `INT >= 120` 時，額外獲得 `floor((INT - 120) / 2) + 4` 回復加成。 |
| **DEX** | 靈巧 | 1. **遠程（弓系）基礎 ATK**：每 1 點提供 `+1 StatusATK`，且每滿 10 點提供十位數平方加成 `floor(DEX / 10)^2`。<br>2. **近戰武器輔助 ATK**：每 5 點提供 `+1 StatusATK`（即 `floor(DEX / 5)`）。<br>3. **武器最小 ATK 穩定度**：每 1 點提升最小武器傷害下限（減少傷害浮動）。<br>4. **命中率 (HIT)**：每 1 點提供 `+1 HIT`。<br>5. **變動詠唱時間 (Cast Time)**：達到 `DEX = 150` 時達成無詠唱（Instant Cast）。<br>6. **攻擊速度 (ASPD)**：提供次要攻速加成（約為 AGI 權重的 1/4）。 |
| **LUK** | 幸運 | 1. **暴擊率 (CRI)**：每 1 點提供 `+0.3 CRI`（面板顯示 `1 + floor(LUK * 0.3)`）。<br>2. **完全迴避 (Perfect Dodge)**：每 10 點提供 `+1` 完全迴避（基礎 1 點）。<br>3. **物理攻擊力 (StatusATK)**：每 5 點提供 `+1 StatusATK`（近戰與遠程皆適用）。<br>4. **命中率 (HIT)**：每 3 點提供 `+1 HIT`（`floor(LUK / 3)`）。<br>5. **迴避率 (FLEE)**：每 5 點提供 `+1 FLEE`（`floor(LUK / 5)`）。<br>6. **免暴率 (Crit Shield)**：目標每 5 點 LUK 降低攻擊者 `1%` 實際暴擊率（`Target.LUK * 0.2`）。 |

---

### 1.2 素質配點消耗與升級點數公式

#### (A) 素質提升單次消耗公式 (`StatPointCost`)
當某項基礎素質當前值為 `val`（`1 <= val < 99`），欲將其提升至 `val + 1` 時，所需消耗的素質點數（Status Points）為：

$$\text{Cost}(\text{val}) = \lfloor \frac{\text{val} - 1}{10} \rfloor + 2$$

| 當前素質區間 (`val`) | 升 1 點所需消耗 (`Cost`) | 區間累積消耗點數 | 從 1 升至該區間頂端總消耗 |
| :---: | :---: | :---: | :---: |
| `1 ~ 10` | **2** | 18 (1→10) | 18 |
| `11 ~ 20` | **3** | 30 (10→20) | 48 |
| `21 ~ 30` | **4** | 40 (20→30) | 88 |
| `31 ~ 40` | **5** | 50 (30→40) | 138 |
| `41 ~ 50` | **6** | 60 (40→50) | 198 |
| `51 ~ 60` | **7** | 70 (50→60) | 268 |
| `61 ~ 70` | **8** | 80 (60→70) | 348 |
| `71 ~ 80` | **9** | 90 (70→80) | 438 |
| `81 ~ 90` | **10** | 100 (80→90) | 538 |
| `91 ~ 98` | **11** | 88 (90→99) | 626 |

#### (B) Base Level 升級獲得素質點數公式 (`StatPointsGain`)
角色初始（BaseLv 1）擁有 **48 點**初始素質分配點（或預設全素質為 1 並給予 48 點自由配點）。當角色從 `BaseLv - 1` 升至 `BaseLv`（範圍 `2 ~ 99`）時，獲得的素質點數為：

$$\text{Gain}(\text{BaseLv}) = \lfloor \frac{\text{BaseLv} - 1}{5} \rfloor + 3$$

* Lv 1 ~ 5 升級：每級獲得 `3` 點
* Lv 6 ~ 10 升級：每級獲得 `4` 點
* ...
* Lv 96 ~ 99 升級：每級獲得 `22` 點

---

## 2. 衍生戰鬥屬性與命中/迴避/暴擊/攻速/詠唱公式

### 2.1 物理攻擊力 (ATK = StatusATK + WeaponATK)
面板顯示為 `StatusATK + WeaponATKTotal`。

#### (A) 素質物理攻擊力 (`StatusATK`)
依據裝備武器類型分為「近戰系（匕首、劍、矛、斧、鈍器、拳套、空手）」與「遠程系（弓）」：

* **近戰系 StatusATK**：
  $$\text{StatusATK}_{\text{melee}} = \text{STR} + \left(\lfloor \frac{\text{STR}}{10} \rfloor\right)^2 + \lfloor \frac{\text{DEX}}{5} \rfloor + \lfloor \frac{\text{LUK}}{5} \rfloor$$

* **遠程弓系 StatusATK**：
  $$\text{StatusATK}_{\text{ranged}} = \text{DEX} + \left(\lfloor \frac{\text{DEX}}{10} \rfloor\right)^2 + \lfloor \frac{\text{STR}}{5} \rfloor + \lfloor \frac{\text{LUK}}{5} \rfloor$$

#### (B) 武器物理攻擊力 (`WeaponATK`) 與精煉加成
設武器基礎攻擊力為 `BaseWeaponATK`，武器等級為 `WeaponLv` (`1 ~ 4`)，精煉值為 `RefineLv` (`0 ~ 10`)：

1. **武器傷害浮動區間**：
   * 武器等級修正係數：`Variance = 0.05 * WeaponLv`
   * 最小武器傷害下限（受 DEX 穩定度影響）：
     $$\text{WeaponATK}_{\min} = \min\left(\text{BaseWeaponATK}, \lfloor \text{BaseWeaponATK} \times \left(\frac{\text{DEX} \times (0.8 + 0.2 \times \text{WeaponLv})}{100}\right) \rfloor\right)$$
   * 最大武器傷害上限：
     $$\text{WeaponATK}_{\max} = \text{BaseWeaponATK}$$
   * **暴擊時強制最大化**：當觸發暴擊（Critical）時，直接取 `WeaponATK = BaseWeaponATK`。
   * **近戰 STR 武器倍率加成**：
     $$\text{EffectiveWeaponATK} = \lfloor \text{Random}(\text{WeaponATK}_{\min}, \text{WeaponATK}_{\max}) \times \left(1 + \frac{\text{STR}}{200}\right) \rfloor$$
     *(註：遠程武器則不乘算 `STR/200`，改計入箭矢攻擊力 `ArrowATK = Random(0, BaseArrowATK)`)*。

2. **精煉固定攻擊力 (`RefineATK`)**：
   * Lv1 武器：`RefineLv * 2`
   * Lv2 武器：`RefineLv * 3`
   * Lv3 武器：`RefineLv * 5`
   * Lv4 武器：`RefineLv * 7`

---

### 2.2 魔法攻擊力 (MATK)
魔法攻擊力完全由 `INT`（總和）與裝備 `MATK%` 加成決定，每次施法於最小與最大 MATK 間均勻隨機取值：

$$\text{MATK}_{\min} = \left(\text{INT} + \left(\lfloor \frac{\text{INT}}{7} \rfloor\right)^2\right) \times (1 + \text{EquipMATKRate})$$

$$\text{MATK}_{\max} = \left(\text{INT} + \left(\lfloor \frac{\text{INT}}{5} \rfloor\right)^2\right) \times (1 + \text{EquipMATKRate})$$

---

### 2.3 物理防禦 (DEF) 與魔法防禦 (MDEF)
面板顯示格式為 `HardDEF + SoftDEF`（例如 `45 + 60`）。

#### (A) 物理防禦 (`HardDEF` % 減傷 + `SoftDEF` 固定減傷)
1. **硬防 (`HardDEF`)**：由防具基礎 DEF 與防具精煉值提供（每 +1 精煉提供 `+0.7` 硬防，結算時四捨五入）。上限建議設為 `90`（避免 100% 免疫）。
2. **軟防 (`SoftDEF`)**：由 `VIT` 提供，每次受擊時計算：
   $$\text{SoftDEF} = \lfloor \text{VIT} \times 0.5 \rfloor + \text{Random}\left(0, \max\left(0, \lfloor \frac{\text{VIT}^2}{150} \rfloor - 1\right)\right)$$
   *(面板顯示值固定為 `VIT` 數值，工程實作時若需簡化確定性計算，可固定取 `SoftDEF = floor(VIT * 0.8)`)*。
3. **物理防禦結算公式**：
   $$\text{DamageAfterDEF} = \max\left(1, \lfloor \text{RawDamage} \times \left(1 - \frac{\text{HardDEF}}{100}\right) - \text{SoftDEF} \rfloor\right)$$

#### (B) 魔法防禦 (`HardMDEF` % 減傷 + `SoftMDEF` 固定減傷)
1. **硬魔防 (`HardMDEF`)**：由裝備提供，按百分比減免魔法傷害。
2. **軟魔防 (`SoftMDEF`)**：
   $$\text{SoftMDEF} = \text{INT} + \lfloor \frac{\text{VIT}}{2} \rfloor$$
3. **魔法防禦結算公式**：
   $$\text{MagicDamageAfterMDEF} = \max\left(1, \lfloor \text{RawMagicDamage} \times \left(1 - \frac{\text{HardMDEF}}{100}\right) - \text{SoftMDEF} \rfloor\right)$$

---

### 2.4 命中 (HIT)、迴避 (FLEE) 與完全迴避 (Perfect Dodge)

1. **命中率面板值 (`HIT`)**：
   $$\text{HIT} = 175 + \text{BaseLv} + \text{DEX} + \lfloor \frac{\text{LUK}}{3} \rfloor + \text{BonusHIT}$$

2. **迴避率面板值 (`FLEE`)**：
   $$\text{FLEE} = 100 + \text{BaseLv} + \text{AGI} + \lfloor \frac{\text{LUK}}{5} \rfloor + \text{BonusFLEE}$$
   * **圍毆迴避懲罰 (Multi-Target Flee Penalty)**：當同時有 $N$ ($N \ge 3$) 隻魔物鎖定玩家時，有效迴避率降低：
     $$\text{EffectiveFLEE} = \lfloor \text{FLEE} \times \max\left(0, 1 - 0.1 \times (N - 2)\right) \rfloor$$

3. **完全迴避率 (`PerfectDodge`)**：
   $$\text{PerfectDodge} = 1 + \lfloor \frac{\text{LUK}}{10} \rfloor + \text{BonusPD}$$
   * 僅對**普通物理攻擊**生效（對技能與魔法無效）。觸發時角色頭頂跳出 `[Lucky]` 圖示並完全規避該次普攻。

4. **實際物理命中率 (`HitChance%`)**：
   $$\text{HitChance} = \text{Clamp}(80 + \text{Attacker.HIT} - \text{Defender.EffectiveFLEE}, 5, 95)\%$$

---

### 2.5 暴擊率 (CRI) 與暴擊結算規則

1. **面板暴擊率 (`CRI`)**：
   $$\text{CRI} = 1 + \lfloor \text{LUK} \times 0.3 \rfloor + \text{BonusCRI}$$
   *(註：雙手拳刃類武器 Katar 面板與實際暴擊率翻倍：`FinalCRI = CRI * 2`)*。

2. **實際暴擊判定機率 (`ActualCritRate%`)**：
   扣除目標的暴擊防禦（Crit Shield）：
   $$\text{ActualCritRate} = \max\left(0, \text{CRI} - \lfloor \text{Defender.LUK} \times 0.2 \rfloor\right)\%$$

3. **暴擊三大核心特性（RO 經典規則）**：
   * **必中判定**：一旦普攻判定為暴擊，**無視目標 `FLEE` 迴避率**（但仍會被 `PerfectDodge` 完全迴避先行攔截）。
   * **武器最大傷**：武器攻擊力不進行隨機骰值，強制取 `BaseWeaponATK` 最大值。
   * **暴擊倍率 (`1.4x`)**：最終傷害乘以 `1.4 * (1 + CritDamageBonus)`，並顯示紅底鋸齒狀暴擊數字框與專屬清脆音效。*(註：單機版保留經典 1.4 倍暴擊傷害並計入體型與屬性修正，以確保卡片與屬性武器搭配的深度)*。

---

### 2.6 攻擊速度 (ASPD) 與攻擊間隔換算

1. **ASPD 數值範圍**：`100 ~ 190`（上限鎖定為 `190`）。
2. **ASPD 計算公式**：
   設職業對當前武器的基礎攻速為 `BaseASPD`（例如空手 160、單手劍 150、雙手杖 135），攻速藥水與技能加速百分比為 `SpeedMod`（如集中藥水 `+0.10`、加速術或雙手劍加速 `+0.20`）：
   $$\text{StatASPD} = \text{BaseASPD} + \lfloor \frac{(200 - \text{BaseASPD}) \times (\text{AGI} \times 4 + \text{DEX})}{1000} \rfloor$$
   $$\text{ASPD} = \min\left(190, \text{StatASPD} + \lfloor (200 - \text{StatASPD}) \times \text{SpeedMod} \rfloor\right)$$

3. **攻擊間隔毫秒數 (`AttackIntervalMs`)**：
   $$\text{AttackIntervalMs} = (200 - \text{ASPD}) \times 20 \text{ ms}$$
   * 當 `ASPD = 150` 時：$\text{Interval} = (200 - 150) \times 20 = 1000\text{ ms}$（每秒 1.0 下）。
   * 當 `ASPD = 175` 時：$\text{Interval} = (200 - 175) \times 20 = 500\text{ ms}$（每秒 2.0 下）。
   * 當 `ASPD = 190`（極限攻速）時：$\text{Interval} = (200 - 190) \times 20 = 200\text{ ms}$（每秒 5.0 下）。

---

### 2.7 變動詠唱時間 (Cast Time) 與技能後延遲 (ACD)

1. **變動詠唱時間公式 (`CastTimeMs`)**：
   $$\text{CastTimeMs} = \lfloor \text{BaseCastMs} \times \max\left(0, 1 - \frac{\text{DEX}}{150}\right) \times (1 - \text{CastTimeReductionRate}) \rfloor$$
   * 當 `DEX >= 150` 時，`CastTimeMs = 0`（達成瞬發無詠唱）。
   * **斷詠規則 (Cast Interruption)**：詠唱期間若角色受到任何直接傷害（Miss 除外），且未裝備防斷詠卡片（如劍魚卡）或處於霸體狀態，詠唱進度條立即中斷並取消施法（不消耗 SP）。

2. **技能後延遲 (After-Cast Delay / Global Cooldown)**：
   施放技能後進入公共冷卻時間 `ACDMs`，期間無法施放其他技能，但可移動與普攻。

---

### 2.8 完整傷害結算管線 (Damage Pipeline) 與打擊感規格 (Game Feel)

#### (A) 物理傷害結算公式
$$\text{BaseAtkDmg} = \text{StatusATK} + \lfloor \text{EffectiveWeaponATK} \times \text{SizeModifier} \rfloor + \text{RefineATK}$$

$$\text{SkillScaledDmg} = \lfloor \text{BaseAtkDmg} \times \text{SkillMultiplier} \times (1 + \sum \text{RaceMod}) \times (1 + \sum \text{SizeCardMod}) \times (1 + \sum \text{ElementCardMod}) \rfloor$$

$$\text{ElementalDmg} = \lfloor \text{SkillScaledDmg} \times \text{ElementTable}[\text{AttackElem}][\text{TargetElem}][\text{TargetElemLv}] \rfloor$$

$$\text{FinalPhysicalDmg} = \max\left(1, \lfloor \left(\text{ElementalDmg} \times \left(1 - \frac{\text{HardDEF}}{100}\right) - \text{SoftDEF}\right) \times (\text{IsCrit} ? 1.4 : 1.0) \rfloor\right)$$

#### (B) 打擊感與 Game Feel 規格參數
| 事件類型 | 受擊停頓 (Hit-stop) | 擊退距離 (Knockback) | 無敵幀 (I-frames) | 鏡頭震動 (Screen Shake) | 視覺特效與音效回饋 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **普通物理命中** | `35 ms` | `0 px` | `0 ms` | `0 px` | 白色上飄數字、目標閃白 `80 ms`、受擊硬直 `200 ms` |
| **暴擊命中 (CRI)** | `65 ms` | `0 px` | `0 ms` | `Intensity: 3px, 120ms` | 紅色鋸齒爆裂框 + 黃色大字、清脆破甲音效 |
| **多段法術命中 (Bolt)** | 每段 `20 ms` | `0 px` | `0 ms` | 每段 `1.5px, 60ms` | 依序間隔 `150 ms` 連跳數字，最後一段匯總總傷框 |
| **重擊/範圍擊退技能** | `85 ms` | `96 px` (3 格) | `0 ms` | `Intensity: 6px, 220ms` | 怒爆/狂擊/箭雨/手推車碰撞煙塵與高速滑退插值 (`150 ms`) |
| **玩家受擊 (無霸體)** | `40 ms` | `0 px` | `150 ms` (防同幀疊傷) | `Intensity: 2px, 100ms` | 紅色受擊數字、觸發 `250 ms` 受擊僵直動畫（霸體時免除僵直） |

---

## 3. 屬性相剋表與武器體型修正表

### 3.1 十大屬性相剋倍率表 (Elemental Modifier Matrix)
RO 共計 10 種屬性：**無 (Neutral)、水 (Water)、地 (Earth)、火 (Fire)、風 (Wind)、毒 (Poison)、聖 (Holy)、暗 (Shadow)、念 (Ghost)、不死 (Undead)**。防禦方屬性分為 **Lv1 ~ Lv4** 四個等級（MVP 與高階魔物多為 Lv3~Lv4，玩家預設為「無屬性 Lv1」）。

以下為核心基準相剋倍率表（數值為百分比 `%`，**粗體**代表克制增傷，*斜體*代表減免或無效，表格以防禦方 **Lv1 / Lv4** 雙基準標示，Lv2~Lv3 依線性插值）：

#### (A) 防禦方屬性 Lv1 基準相剋表（單位：`%`）
| 攻擊屬性 ＼ 防禦屬性 (Lv1) | 無 | 水 | 地 | 火 | 風 | 毒 | 聖 | 暗 | 念 | 不死 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **無 (Neutral)** | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | *25* | 100 |
| **水 (Water)** | 100 | *25* | 100 | **150** | *90* | 100 | *75* | 100 | 100 | 100 |
| **地 (Earth)** | 100 | 100 | 100 | *90* | **150** | 100 | *75* | 100 | 100 | 100 |
| **火 (Fire)** | 100 | *90* | **150** | *25* | 100 | 100 | *75* | 100 | 100 | **125** |
| **風 (Wind)** | 100 | **175** | *90* | 100 | *25* | 100 | *75* | 100 | 100 | 100 |
| **毒 (Poison)** | 100 | 100 | **125** | **125** | **125** | *0* | *75* | *50* | *100* | *-25* |
| **聖 (Holy)** | 100 | 100 | 100 | 100 | 100 | 100 | *0* | **125** | 100 | **150** |
| **暗 (Shadow)** | 100 | 100 | 100 | 100 | 100 | *50* | **125** | *0* | 100 | *-25* |
| **念 (Ghost)** | *25* | 100 | 100 | 100 | 100 | 100 | *75* | *75* | **125** | 100 |
| **不死 (Undead)** | 100 | 100 | 100 | 100 | 100 | *50* | **100** | *0* | 100 | *0* |

#### (B) 防禦方屬性 Lv2 ~ Lv4 關鍵進階倍率規則
當魔物防禦屬性等級提升（`ElemLv = 2, 3, 4`）時，相剋關係會進一步放大：
1. **四大自然元素相剋（水克火、火克地、地克風、風克水）**：
   * 對 Lv1：`150%`（風對水為 `175%`）
   * 對 Lv2：`175%`（風對水為 `175%`）
   * 對 Lv3：`200%`
   * 對 Lv4：`200%`
2. **同屬性減免（水打水、火打火、地打地、風打風）**：
   * 對 Lv1：`25%`
   * 對 Lv2：`0%`（完全免疫）
   * 對 Lv3 / Lv4：`0%`（單機版簡化為 `0%` Miss 免疫，不轉化為補血，避免誤觸挫折）
3. **聖屬性與火屬性對「不死 / 暗」屬性增傷**：
   * **聖屬性攻擊**對「不死 Lv1~Lv4」：`150% / 175% / 200% / 200%`
   * **聖屬性攻擊**對「暗 Lv1~Lv4」：`125% / 150% / 175% / 200%`
   * **火屬性攻擊**對「不死 Lv1~Lv4」：`125% / 150% / 175% / 200%`
4. **念屬性 (Ghost) 防禦特性**：
   * **無屬性攻擊**對「念 Lv1~Lv4」：`25% / 25% / 0% / 0%`（念 Lv3 以上對無屬性普攻完全免疫，必須使用屬性武器、屬性箭矢或法術）。
   * **念屬性攻擊**對「念 Lv1~Lv4」：`125% / 150% / 175% / 200%`。

---

### 3.2 武器體型修正表 (Weapon Size Modifier Matrix)
所有魔物與玩家皆具備體型標籤：**小型 (Small)、中型 (Medium)、大型 (Large)**（玩家角色固定為「中型」）。不同武器類型對三種體型的基礎武器傷害倍率如下：

| 武器類別代碼 | 武器名稱 | 小型 (Small) | 中型 (Medium) | 大型 (Large) | 代表職業 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `BARE_HAND` | 空手 (Bare Hand) | **100%** | **100%** | **100%** | 全職業 |
| `DAGGER` | 短劍 / 匕首 (Dagger) | **100%** | 75% | 50% | 初心者、盜賊、法師、劍士、弓手、商人 |
| `SWORD_1H` | 單手劍 (1H Sword) | 75% | **100%** | 75% | 劍士、盜賊、商人 |
| `SWORD_2H` | 雙手劍 (2H Sword) | 75% | 75% | **100%** | 劍士 |
| `SPEAR_1H` | 單手矛 / 雙手矛 (Spear) | 75% | 75% | **100%** | 劍士 |
| `AXE` | 斧頭 (1H / 2H Axe) | 50% | 75% | **100%** | 劍士、商人 |
| `MACE` | 鈍器 (Mace) | 75% | **100%** | **100%** | 服事、劍士、商人 |
| `ROD` | 魔杖 (Rod / Staff) | **100%** | **100%** | **100%** | 魔法師、服事 |
| `BOW` | 弓 (Bow) | **100%** | **100%** | 75% | 弓箭手、盜賊 |

---

## 4. 初心者 + 六大一轉職業完整規格

### 4.1 職業基礎係數、HP/SP 成長與 Job Lv50 加成總表

#### (A) HP 與 SP 計算統一公式
設角色基礎等級為 `BaseLv` (`1 ~ 99`)，職業擁有 `HP_Base`、`HP_Linear`、`HP_Quadratic` 與 `SP_Linear` 係數：

$$\text{BaseHP} = \lfloor \text{HP\_Base} + \text{BaseLv} \times \text{HP\_Linear} + \sum_{i=2}^{\text{BaseLv}} \lfloor \text{HP\_Quadratic} \times i \rfloor \rfloor$$

$$\text{MaxHP} = \lfloor \text{BaseHP} \times (1 + \text{VIT} \times 0.01) + \text{FlatHPBonus} \rfloor \times (1 + \text{PercentHPBonus})$$

$$\text{BaseSP} = 10 + \lfloor \text{BaseLv} \times \text{SP\_Linear} \rfloor$$

$$\text{MaxSP} = \lfloor \text{BaseSP} \times (1 + \text{INT} \times 0.01) + \text{FlatSPBonus} \rfloor \times (1 + \text{PercentSPBonus})$$

#### (B) 七大職業成長係數與滿 Job (Job Lv50) 額外素質加成表
*(註：初心者於 Job Lv10 即可轉職為六大一轉職業；一轉職業 Job 等級上限為 50)*

| 職業代號 | 職業名稱 | HP_Base | HP_Linear | HP_Quad | SP_Linear | 基礎負重 | 預設武器 BaseASPD | Job 滿級素質加成 (STR / AGI / VIT / INT / DEX / LUK) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `NOVICE` | **初心者** | 35 | 5 | 0.00 | 2.0 | 2000 | 空手:160 / 短劍:145 | `+0 / +0 / +0 / +0 / +0 / +0` (Job 10) |
| `SWORDSMAN` | **劍士** | 50 | 15 | 0.70 | 2.0 | 2800 | 單手劍:150 / 雙手劍:140 / 矛:140 | `+7 / +2 / +4 / +0 / +3 / +2` |
| `MAGICIAN` | **魔法師** | 40 | 6 | 0.30 | 6.0 | 2200 | 魔杖:140 / 短劍:140 | `+0 / +4 / +0 / +8 / +3 / +3` |
| `ACOLYTE` | **服事** | 45 | 8 | 0.40 | 5.0 | 2400 | 鈍器:145 / 魔杖:140 | `+3 / +2 / +3 / +3 / +3 / +4` |
| `ARCHER` | **弓箭手** | 45 | 9 | 0.50 | 3.0 | 2500 | 弓:140 / 短劍:140 | `+3 / +3 / +1 / +2 / +7 / +2` |
| `THIEF` | **盜賊** | 48 | 11 | 0.55 | 3.0 | 2600 | 短劍:155 / 單手劍:145 / 弓:135 | `+4 / +4 / +2 / +1 / +4 / +3` |
| `MERCHANT` | **商人** | 48 | 10 | 0.60 | 3.0 | 3000 | 斧:140 / 鈍器:145 / 短劍:145 | `+5 / +1 / +4 / +1 / +5 / +2` |

---

### 4.2 各職業代表性主動與被動技能規格

#### 4.2.1 初心者 (Novice)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 詠唱 / 後延遲 | 完整技能機制與數值公式（滿級基準） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `NV_FIRSTAID` | **急救** (First Aid) | 主動 (自身) | Lv 1 | `3 SP` | `0 ms / 500 ms` | 立即恢復自身 `5 + floor(MaxHP * 0.03)` 點 HP。 |
| `NV_PLAYDEAD` | **裝死** (Play Dead) | 主動 (切換) | Lv 1 | `5 SP` | `0 ms / 1000 ms` | 進入「裝死」狀態，所有非 MVP 魔物立即解除仇恨並無法選中玩家；期間無法攻擊或施法，移動或再次點擊技能即解除。 |

---

#### 4.2.2 劍士 (Swordsman)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 詠唱 / 後延遲 | 完整技能機制與數值公式（以 Lv10 滿級與漸進公式定義） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `SM_BASH` | **狂擊** (Bash) | 主動 (單體近戰) | Lv 10 | Lv1~5: `8`<br>Lv6~10: `15` | `0 ms / ACD: AttackInterval` | 對單一目標造成重擊：<br>• **傷害倍率**：`100% + 30% * SkillLv`（Lv10 為 **400% ATK**）。<br>• **命中加成**：`HIT * (1 + 0.05 * SkillLv)`（Lv10 為 **+50% HIT**）。<br>• **暈眩附加**：Lv6 以上有 `(SkillLv - 5) * 5%`（Lv10 為 `25%`）機率使目標暈眩 `3000 ms`。 |
| `SM_MAGNUM` | **怒爆** (Magnum Break) | 主動 (自身 5x5 AoE) | Lv 10 | `30 SP` + `15 HP` | `0 ms / 2000 ms` | 引爆自身周圍 `5x5` 格（半徑 `160 px`）火焰衝擊：<br>• **傷害倍率**：強制轉為**火屬性**物理傷害，倍率為 `100% + 20% * SkillLv`（Lv10 為 **300% ATK**）。<br>• **擊退效果**：將範圍內所有敵人向外擊退 `2 格 (64 px)`。<br>• **後續火屬增傷 Buff**：施放後 `10 秒`內，自身所有物理攻擊額外附加 `+20%` 火屬性真傷。 |
| `SM_ENDURE` | **霸體** (Endure) | 主動 (自身 Buff) | Lv 10 | `10 SP` | `0 ms / 1000 ms` | 進入霸體狀態，持續 `10 + 3 * SkillLv` 秒（Lv10 為 `40 秒`），冷卻 `10 秒`：<br>• **免除受擊硬直**：受到物理或魔法攻擊時**不會產生受擊停頓與僵直**，可順暢走位或拉怪（最多承受 `7 + SkillLv` 次命中後提前解除，對 Boss 戰極度關鍵）。<br>• **額外魔防**：期間獲得 `+SkillLv` 點 `SoftMDEF`（Lv10 為 `+10 MDEF`）。 |
| `SM_RECOVERY` | **快速回復** (HP Recovery) | 被動 | Lv 10 | `0 SP` | 被動每 `5 秒`觸發 | 每 `5000 ms` 額外恢復 HP：<br>$$\text{RegenHP} = (5 \times \text{SkillLv}) + \lfloor \text{MaxHP} \times 0.002 \times \text{SkillLv} \rfloor$$<br>Lv10 時每 5 秒額外回復 `50 + 2% MaxHP`，且提升紅/橙/黃/白藥水恢復效率 `+10% * SkillLv`（Lv10 藥水效果 **+100%**）。 |

---

#### 4.2.3 魔法師 (Magician)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 變動詠唱 / 後延遲 | 完整技能機制與數值公式（以 Lv10 滿級與漸進公式定義） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `MG_FIREBOLT` | **火箭術** (Fire Bolt) | 主動 (單體法術) | Lv 10 | `10 + 2 * SkillLv`<br>(Lv10: `30`) | `BaseCast: 700 * SkillLv ms`<br>(單機優化上限 `3500 ms`)<br>`ACD: 800 + 100 * SkillLv ms` | 召喚火焰箭矢連續轟擊目標：<br>• **屬性**：**火屬性**魔法。<br>• **攻擊段數**：`Hits = SkillLv`（Lv10 連打 **10 段**）。<br>• **總傷害公式**：每段造成 `100% MATK`，總計 **`SkillLv * 100% MATK`**（Lv10 為 **1000% MATK**）。對地屬性與不死屬性魔物具毀滅性打擊。 |
| `MG_COLDBOLT` | **冰箭術** (Cold Bolt) | 主動 (單體法術) | Lv 10 | `10 + 2 * SkillLv`<br>(Lv10: `30`) | 同火箭術 | 召喚冰霜箭矢連續轟擊目標：<br>• **屬性**：**水屬性**魔法。<br>• **攻擊段數與傷害**：`Hits = SkillLv`，總計 **`SkillLv * 100% MATK`**（Lv10 為 **1000% MATK**）。額外使目標緩速 `20%` 持續 `2000 ms`。 |
| `MG_LIGHTNINGBOLT` | **雷擊術** (Lightning Bolt) | 主動 (單體法術) | Lv 10 | `10 + 2 * SkillLv`<br>(Lv10: `30`) | 同火箭術 | 召喚落雷連續轟擊目標：<br>• **屬性**：**風屬性**魔法。<br>• **攻擊段數與傷害**：`Hits = SkillLv`，總計 **`SkillLv * 100% MATK`**（Lv10 為 **1000% MATK**）。 |
| `MG_SOULSTRIKE` | **心靈爆破** (Soul Strike) | 主動 (單體速詠法術) | Lv 10 | `15 + 3 * floor(SkillLv/2)`<br>(Lv10: `30`) | `BaseCast: 500 ms` (極短詠唱)<br>`ACD: 1200 ms` | 發射古代念力彈快速打擊目標：<br>• **屬性**：**念屬性 (Ghost)** 魔法。<br>• **段數公式**：`Hits = floor((SkillLv + 1) / 2)`（Lv1~2: 1 段, Lv3~4: 2 段 ... Lv9~10: **5 段**）。<br>• **每段傷害**：`100% MATK`（Lv10 總計 **500% MATK**）。<br>• **對不死屬性特攻**：若目標為**不死屬性**，額外獲得 `+(5% * SkillLv)` 傷害加成（Lv10 對不死怪增傷 **+50%**，即 `750% MATK`）。 |

---

#### 4.2.4 服事 (Acolyte)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 變動詠唱 / 後延遲 | 完整技能機制與數值公式（以 Lv10 滿級與漸進公式定義） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `AL_HEAL` | **治癒術** (Heal) | 主動 (補血 / 轟不死怪) | Lv 10 | `10 + 3 * SkillLv`<br>(Lv10: `40`) | `BaseCast: 0 ms` (瞬發)<br>`ACD: 1000 ms` | 凝聚聖光恢復目標生命值：<br>• **基礎治癒量公式**：<br>$$\text{HealAmount} = \lfloor \frac{\text{BaseLv} + \text{INT}}{8} \rfloor \times (4 + 8 \times \text{SkillLv})$$<br>*(範例：Lv80、INT 90、治癒術 Lv10 時，單次補血量 = `floor(170/8) * 84 = 21 * 84 = 1764 HP`)*。<br>• **對不死屬性魔物轟擊規則 (Sacred Bomb)**：當對**不死屬性 (Undead)** 魔物施放時，轉化為無視 MDEF 的**聖屬性魔法傷害**，基礎傷害為 `HealAmount * 0.5`，再乘上聖屬性對不死屬性相剋倍率（Lv1 不死 `150%` ~ Lv4 不死 `200%`，即最終造成 `75% ~ 100% HealAmount` 真實聖傷）。 |
| `AL_INCAGI` | **加速術** (Increase AGI) | 主動 (Buff) | Lv 10 | `15 + 3 * SkillLv`<br>(Lv10: `45`)<br>+ `15 HP` | `BaseCast: 1000 ms`<br>`ACD: 1000 ms` | 提升自身或友方敏捷與移動速度，持續 `40 + 20 * SkillLv` 秒（Lv10 為 `240 秒`）：<br>• **AGI 加成**：`+(2 + SkillLv)` 點 AGI（Lv10 為 **+12 AGI**）。<br>• **移動速度加成**：移動速度提升 **+25%**。 |
| `AL_BLESSING` | **天使之賜福** (Blessing) | 主動 (Buff / 詛咒不死) | Lv 10 | `24 + 4 * SkillLv`<br>(Lv10: `64`) | `BaseCast: 0 ms`<br>`ACD: 500 ms` | 降下天使祝福，持續 `40 + 20 * SkillLv` 秒（Lv10 為 `240 秒`）：<br>• **三大素質加成**：同時提升 **STR、INT、DEX 各 `+SkillLv` 點**（Lv10 為 **STR +10, INT +10, DEX +10**），並立即解除詛咒/石化狀態。<br>• **對不死/惡魔系詛咒**：對不死屬性或惡魔種族魔物施放時，使其 STR、INT、DEX 減半，持續 `30 秒`。 |
| `AL_HOLYLIGHT` | **神聖之光** (Holy Light) | 主動 (單體法術) | Lv 1 (任務技) | `15 SP` | `BaseCast: 1500 ms`<br>`ACD: 500 ms` | 對單一目標發射十字聖光，造成 **`125% MATK`** 的**聖屬性**魔法傷害（服事對抗暗屬性與一般屬性怪的核心輸出技能）。 |

---

#### 4.2.5 弓箭手 (Archer)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 變動詠唱 / 後延遲 | 完整技能機制與數值公式（以 Lv10 滿級與漸進公式定義） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `AC_DOUBLE` | **二連矢** (Double Strafe) | 主動 (單體遠程) | Lv 10 | `12 SP` | `BaseCast: 0 ms`<br>`ACD: AttackInterval` | 瞬間向單一目標射出 2 支箭矢（消耗 1 支箭矢，繼承當前裝備箭矢屬性）：<br>• **每段傷害**：`(90% + 10% * SkillLv) ATK`（Lv10 為每hit `190% ATK`）。<br>• **兩段總傷害**：Lv10 總計造成 **380% ATK**（黃字連跳 2 Hits），且後延遲與自身 `ASPD` 掛鉤，攻速越高連發越快。 |
| `AC_SHOWER` | **箭雨** (Arrow Shower) | 主動 (地面 5x5 AoE) | Lv 10 | `15 SP` | `BaseCast: 0 ms`<br>`ACD: 1000 ms` | 向指定地面區域（`5x5` 格，半徑 `160 px`）傾瀉箭雨：<br>• **範圍傷害**：對範圍內所有敵人造成 `(75% + 5% * SkillLv) ATK`（Lv10 為 **125% ATK**，繼承箭矢屬性）。<br>• **擊退控場**：將受擊敵人自箭雨中心向外擊退 `2 格 (64 px)`。 |
| `AC_CONCENTRATION` | **心神凝聚** (Improve Concentration) | 主動 (自身 Buff) | Lv 10 | `20 + 5 * SkillLv`<br>(Lv10: `70`) | `BaseCast: 0 ms`<br>`ACD: 500 ms` | 進入高度專注狀態，持續 `40 + 20 * SkillLv` 秒（Lv10 為 `240 秒`）：<br>• **百分比素質提升**：使自身（Base + 裝備與天賜綠字）的 **AGI 與 DEX 額外提升 `+(2 + SkillLv)%`**（Lv10 為 **AGI +12%, DEX +12%**）。<br>• **偵測隱形**：施放瞬間揭露自身周圍 `7x7` 格內所有隱匿敵人。 |
| `AC_VULTURE` | **鶚梟之眼 & 蒼鷹之眼** (Owl's & Vulture's Eye) | 被動 (複合) | Lv 10 | `0 SP` | 被動常駐 | 融合雙被動精準強化：<br>• **DEX 加成**：常駐 `+SkillLv` 點 DEX（Lv10 為 **+10 DEX**）。<br>• **射程與命中加成**：弓系武器攻擊距離增加 `+floor(SkillLv / 2)` 格（Lv10 `+5 格 / +160 px`），且常駐 `+SkillLv` 點 HIT（Lv10 為 **+10 HIT**）。 |

---

#### 4.2.6 盜賊 (Thief)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 詠唱 / 後延遲 | 完整技能機制與數值公式（以 Lv10 滿級與漸進公式定義） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `TF_DOUBLE` | **二刀連擊** (Double Attack) | 被動 | Lv 10 | `0 SP` | 被動普攻觸發 | 裝備**短劍 (Dagger)** 進行普通攻擊時：<br>• **觸發機率**：`5% * SkillLv`（Lv10 為 **50% 機率**）。<br>• **連擊效果**：觸發時當次普攻轉為黃字雙段連擊，總傷害為 **200% ATK**（`100% * 2 Hits`），且在技能開啟時額外提供 `+SkillLv` 點 HIT（Lv10 為 **+10 HIT**）。 |
| `TF_MISS` | **殘影** (Improve Dodge) | 被動 | Lv 10 | `0 SP` | 被動常駐 | 強化身法閃避：<br>• **FLEE 加成**：常駐提升 `+3 * SkillLv` 點迴避率（Lv10 為 **+30 FLEE**）。<br>• **移速加成**：常駐提升移動速度 `+1% * SkillLv`（Lv10 為 **+10% 移速**）。 |
| `TF_POISON` | **施毒** (Envenom) | 主動 (單體近戰) | Lv 10 | `12 SP` | `0 ms / ACD: AttackInterval` | 以塗毒刃具刺擊目標：<br>• **傷害計算**：強制轉為**毒屬性**物理攻擊，造成 `125% ATK` 加上固定附加毒傷 `+15 * SkillLv`（Lv10 為 **`125% ATK + 150`** 無視防禦固定傷）。<br>• **中毒狀態 (Poisoned)**：有 `10% + 4% * SkillLv`（Lv10 為 **50%**）機率使非不死/Boss 目標中毒 `30 秒`（防禦力降低 `-25%`，且每秒流失 `1.5% MaxHP` 直至剩餘 25% HP）。 |
| `TF_HIDING` | **隱匿** (Hiding) | 主動 (切換) | Lv 10 | 啟動 `10 SP`<br>每 5 秒 `2 SP` | `0 ms / 500 ms` | 潛入地底進入隱形狀態，最長持續 `30 * SkillLv` 秒（Lv10 為 `300 秒`）：<br>• **免疫與脫戰**：立即躲避飛行中的單體投射物與法術，一般魔物失去鎖定（惡魔種族、昆蟲種族與 Boss 魔物具備反隱能力可識破）。 |

---

#### 4.2.7 商人 (Merchant)
| 技能 ID | 技能名稱 | 類型 | 最高等級 | SP 消耗 | 詠唱 / 後延遲 | 完整技能機制與數值公式（以 Lv10 滿級與漸進公式定義） |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `MC_MAMMONITE` | **金錢攻擊** (Mammonite) | 主動 (單體重擊) | Lv 10 | `5 SP`<br>+ 消耗 **`100 * SkillLv` Zeny** | `0 ms / ACD: AttackInterval` | 揮霍金錢對單一目標發動毀滅性重砸（Lv10 每次消耗 **1,000 Zeny**）：<br>• **傷害倍率**：`100% + 50% * SkillLv`（Lv10 為高達 **600% ATK** 的超強單體爆發，繼承武器屬性）。<br>• **金錢不足判定**：若身上 Zeny 少於消耗額度，技能無法施放並提示 `[Zeny 不足]`。 |
| `MC_CARTREVOLUTION` | **手推車攻擊** (Cart Revolution) | 主動 (目標 3x3 AoE) | Lv 1 (任務技) | `12 SP` | `0 ms / ACD: AttackInterval` | 揮動沉重的手推車猛擊目標及其周圍 `3x3` 格敵人：<br>• **負重增傷公式**：<br>$$\text{CartMultiplier} = 150\% + \lfloor 100\% \times \frac{\text{CurrentCartWeight}}{\text{MaxCartWeight}} \rfloor$$<br>當手推車負重滿載（`8000 / 8000`）時，造成高達 **250% ATK** 的**無屬性（強制繼承武器屬性）範圍傷害**，並將所有命中目標擊退 `2 格 (64 px)`。 |
| `MC_DISCOUNT` | **低價買進** (Discount) | 被動 | Lv 10 | `0 SP` | 被動商店生效 | 向 NPC 商店購買任何道具、藥水、箭矢與裝備時，購買價格折扣：<br>• **折扣率**：Lv1~9 為 `5% + 2% * SkillLv`，Lv10 滿級為 **24% 折扣**（即原價 `76%`，單次購買最低 1 Zeny）。 |
| `MC_OVERCHARGE` | **高價賣出** (Overcharge) | 被動 | Lv 10 | `0 SP` | 被動商店生效 | 將戰利品與裝備出售給 NPC 商店時，獲得額外售價加成：<br>• **加價率**：Lv1~9 為 `5% + 2% * SkillLv`，Lv10 滿級為 **+24% 售價加成**（打寶賺取金錢攻擊經費的核心引擎）。 |

---

## 5. 裝備精煉與卡片插槽系統 (Equipment Refinement, Slots & Cards)

### 5.1 裝備精煉系統 (Refinement System `+1 ~ +10`)
玩家可在主城精煉房消耗 Zeny 與礦石（Lv1~2 武器用強化金屬、Lv3~4 武器用神之金屬 Oridecon、防具用鋁 Elunium）進行精煉。

#### (A) 精煉成功率與安定值 (Safe Limit) 表
*(單機版人性化調整：精煉失敗時**裝備不會破碎消失**，改為「精煉等級 `-1`」並保留所有已鑲嵌卡片，消除單機存檔SL焦慮，同時維持金幣與礦石回收)*

| 武器/防具類別 | 每次消耗礦石 + 手續費 | +1 ~ +4 | +5 | +6 | +7 | +8 | +9 | +10 | 每 +1 基礎精煉加成 | 超過安定值每 +1 額外隨機暴衝 ATK |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **Lv 1 武器** | 200 Zeny | 100% | 100% | 100% | 100% | 60% | 40% | 20% | `+2 ATK` | (+8起) `+0 ~ +3 ATK` |
| **Lv 2 武器** | 1,000 Zeny | 100% | 100% | 100% | 60% | 40% | 20% | 20% | `+3 ATK` | (+7起) `+0 ~ +5 ATK` |
| **Lv 3 武器** | 5,000 Zeny | 100% | 100% | 60% | 50% | 20% | 20% | 20% | `+5 ATK` | (+6起) `+0 ~ +8 ATK` |
| **Lv 4 武器** | 20,000 Zeny | 100% | 60% | 40% | 40% | 20% | 20% | 10% | `+7 ATK` | (+5起) `+0 ~ +13 ATK` |
| **防具 (Armor)** | 5,000 Zeny | 100% | 60% | 40% | 40% | 20% | 20% | 10% | `+0.7 HardDEF` | 無 |

---

### 5.2 經典武器與防具基準資料表

#### (A) 經典代表性武器表
| 裝備 ID | 武器名稱 (含插槽數) | 類別 | 武器等級 | 基礎 ATK / MATK | 插槽數 (Slots) | 額外屬性與特效 | 適用職業 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `W_KATANA_4` | **武士刀 [4]** (Katana) | `SWORD_2H` | Lv 1 | `ATK 60` | **4** | 高插槽數，適合混插 4 張增傷卡（四倍危命/巨大武士刀） | 劍士 |
| `W_TSURUGI_2` | **鶴嘴劍 [2]** (Tsurugi) | `SWORD_1H` | Lv 3 | `ATK 130` | **2** | 一轉最強泛用單手劍 | 劍士、盜賊、商人 |
| `W_MAIN_GAUCHE_4` | **笨拙短劍 [4]** (Main Gauche) | `DAGGER` | Lv 1 | `ATK 43` | **4** | 4 洞特化短劍，插滿卡片後超越高階武器 | 全職業 (除服事) |
| `W_GLADIUS_3` | **大馬士革短劍 [3]** (Gladius) | `DAGGER` | Lv 3 | `ATK 105` | **3** | 高基礎 ATK 兼顧 3 插槽 | 劍士、盜賊、弓手、商人 |
| `W_ARC_WAND_2` | **智慧魔杖 [2]** (Arc Wand) | `ROD` | Lv 3 | `ATK 45 / MATK +15%` | **2** | `INT +3` | 魔法師、服事 |
| `W_CHAIN_3` | **鐵鎚 [3]** (Chain) | `MACE` | Lv 2 | `ATK 84` | **3** | 無視中大型體型懲罰 | 服事、劍士、商人 |
| `W_COMPOSITE_4` | **坎普茲弓 [4]** (Composite Bow) | `BOW` | Lv 1 | `ATK 29` | **4** | 4 洞特化弓，搭配屬性箭矢與 4 張海葵/米洛斯卡極強 | 弓箭手、盜賊 |
| `W_HUNTER_BOW_1` | **獵人之弓 [1]** (Hunter Bow) | `BOW` | Lv 3 | `ATK 125` | **1** | 高基礎面板弓 | 弓箭手 |
| `W_TWO_HAND_AXE_2`| **雙手斧 [2]** (Two-Handed Axe) | `AXE` | Lv 3 | `ATK 185` | **2** | 極高面板 ATK，搭配金錢攻擊爆發驚人 | 劍士、商人 |

#### (B) 經典代表性防具表
| 裝備 ID | 防具名稱 (含插槽數) | 部位 | 基礎 HardDEF | 插槽數 (Slots) | 額外屬性與特效 | 適用職業 |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `A_PADDED_ARMOR_1` | **連環全身甲 [1]** (Chain Mail) | 鎧甲 (`ARMOR`) | `DEF 8` | **1** | 劍士/盜賊/商人中堅防具 | 劍士、盜賊、商人 |
| `A_SILK_ROBE_1` | **絲質外袍 [1]** (Silk Robe) | 鎧甲 (`ARMOR`) | `DEF 3` | **1** | `HardMDEF +10`，法系首選 | 全職業 |
| `A_BUCKLER_1` | **圓盾 [1]** (Buckler) | 盾牌 (`SHIELD`) | `DEF 4` | **1** | 裝備單手武器時可佩帶 | 全職業 |
| `A_MUFFLER_1` | **披肩 [1]** (Muffler) | 披肩 (`GARMENT`) | `DEF 2` | **1** | 泛用披肩 | 全職業 |
| `A_BOOTS_1` | **長靴 [1]** (Boots) | 鞋子 (`SHOES`) | `DEF 4` | **1** | 高防禦戰靴 | 劍士、盜賊、弓手、商人 |
| `A_CLIP_1` | **髮夾 [1]** (Clip) | 飾品 (`ACCESSORY`) | `DEF 0` | **1** | `MaxSP +10`，可佩戴 2 個 | 全職業 |

---

### 5.3 卡片鑲嵌與前後綴命名系統 (Card Compounding & Naming Rules)

#### (A) 前後綴命名合成規則
當武器或防具鑲嵌卡片時，裝備名稱會依卡片詞綴動態組合：
* **英文經典稱號疊加**：同張卡片鑲嵌 1~4 張時，依序冠上倍數詞：**1 張 = 原詞綴**、**2 張 = `Double` (雙倍)**、**3 張 = `Triple` (三倍)**、**4 張 = `Quadruple` (四倍)**。
* **命名格式**：`+[RefineLv] [Prefix/倍率中文詞綴] [裝備原名] [Suffix]`
  * 範例 1：`+7 鶴嘴劍 [2]` 鑲嵌 2 張海葵卡 (`Bloody`) $\rightarrow$ **`+7 雙倍 血腥的 (Double Bloody) 鶴嘴劍 [2]`**
  * 範例 2：`+10 坎普茲弓 [4]` 鑲嵌 2 張海葵卡 + 2 張米洛斯卡 $\rightarrow$ **`+10 雙倍 血腥的 雙倍 巨大的 (Double Bloody Double Titan) 坎普茲弓 [4]`**
  * 範例 3：`+4 絲質外袍 [1]` 鑲嵌 1 張馬克卡 (`Unfrozen`) $\rightarrow$ **`+4 不凍的 (Unfrozen) 絲質外袍 [1]`**

#### (B) 十大代表性經典卡片完整規格表
| 卡片 ID | 卡片名稱 | 鑲嵌部位 | 英文詞綴 (Prefix / Suffix) | 中文詞綴稱號 | 精確數值效果與實作規則 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `CARD_PORING` | **波利卡片**<br>(Poring Card) | 鎧甲<br>(`ARMOR`) | Prefix: **`Lucky`** | **幸運的** | `LUK +2`、`PerfectDodge +1`（完全迴避 +1）。 |
| `CARD_LUNATIC` | **瘋兔卡片**<br>(Lunatic Card) | 武器<br>(`WEAPON`) | Prefix: **`Lucky`** | **幸運的** | `LUK +1`、`CRI +1`、`PerfectDodge +1`。 |
| `CARD_FABRE` | **綠棉蟲卡片**<br>(Fabre Card) | 武器<br>(`WEAPON`) | Prefix: **`Vital`** | **體力的** | `VIT +1`、`MaxHP +100`（新手期高性價比撐血卡）。 |
| `CARD_HYDRA` | **海葵卡片**<br>(Hydra Card) | 武器<br>(`WEAPON`) | Prefix: **`Bloody`** | **血腥的** | 對**人形種族 (Demi-Human)** 目標造成的物理傷害 **`+20%`**（同種族卡相加計算：4 張為 `+80%`）。 |
| `CARD_SKEL_SOLDIER` | **邪骸士兵卡片**<br>(Soldier Skeleton Card) | 武器<br>(`WEAPON`) | Prefix: **`Critical`** | **危命的** | 暴擊率 **`CRI +9`**（4 張即 `+36 CRI`，暴擊流核心神卡）。 |
| `CARD_MINOROUS` | **米洛斯卡片**<br>(Minorous Card) | 武器<br>(`WEAPON`) | Prefix: **`Titan`** | **巨大的** | 對**大型體型 (Large)** 目標造成的物理傷害 **`+15%`**，且額外 **`ATK +5`**（與種族卡乘算！打大型 MVP 核心卡）。 |
| `CARD_MARC` | **馬克卡片**<br>(Marc Card) | 鎧甲<br>(`ARMOR`) | Prefix: **`Unfrozen`** | **不凍的** | **完全免疫「冰凍 (Frozen)」異常狀態**，且受到**水屬性**攻擊傷害降低 **`-5%`**。 |
| `CARD_GHOSTRING` | **幽靈波利卡片**<br>(Ghostring Card) | 鎧甲<br>(`ARMOR`) | Prefix: **`Ghost`** | **幽靈的** | 將穿戴者的防禦屬性強制轉變為**「念屬性 Lv1 (Ghost 1)」**（受到無屬性物理攻擊減免 **75%**，但 `HP 自然回復速度 -25%`）。 |
| `CARD_GOLDEN_BUG` | **黃金蟲卡片**<br>(Golden Bug Card) | 盾牌<br>(`SHIELD`) | Suffix: **`of Hermes`** | **黃金蟲的** | **受到的所有魔法傷害減免 `100%`（完全免疫敵方一切單體與範圍進攻法術）**，代價為施放任何技能的 **`SP 消耗增加 +100%`**。 |
| `CARD_Baphomet` | **巴風特卡片**<br>(Baphomet Card) | 武器<br>(`WEAPON`) | Prefix: **`Scythe-like`** | **死神鐮刀的** | `HIT -10`；**普通物理攻擊轉變為以目標為中心的 `3x3 格 (九宮格, 96x96 px)` 範圍濺射傷害**（主目標與周圍 8 格內所有敵人同時承受 100% 普攻傷害，可觸發暴擊與吸血）。 |

---

## 6. 魔物與 MVP 資料庫規格 (Monsters, Mini-Boss & MVP Database)

### 6.1 十二隻經典魔物、Mini 與 MVP 完整數值總表
| 魔物 ID | 名稱 | 階級 | Lv | HP | ATK (Min~Max) | DEF (Hard+Soft) | MDEF (Hard+Soft) | HIT / FLEE | 種族 (Race) | 體型 (Size) | 屬性 (Element & Lv) | BaseExp / JobExp |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :---: | :--- | :---: |
| `MOB_PORING` | **波利**<br>(Poring) | 一般 | 1 | `50` | `7 ~ 10` | `0 + 1` | `5 + 0` | `202 / 103` | 植物 (Plant) | 中型 (M) | 水 1 (Water 1) | `20 / 15` |
| `MOB_LUNATIC` | **瘋兔**<br>(Lunatic) | 一般 | 3 | `60` | `9 ~ 12` | `0 + 2` | `20 + 4` | `209 / 115` | 動物 (Brute) | 小型 (S) | 無 3 (Neutral 3) | `30 / 20` |
| `MOB_FABRE` | **綠棉蟲**<br>(Fabre) | 一般 | 2 | `63` | `8 ~ 11` | `0 + 4` | `0 + 1` | `205 / 104` | 昆蟲 (Insect) | 小型 (S) | 地 1 (Earth 1) | `25 / 18` |
| `MOB_ROCKER` | **搖滾蝗蟲**<br>(Rocker) | 一般 | 9 | `198` | `24 ~ 29` | `5 + 14` | `10 + 10` | `219 / 117` | 昆蟲 (Insect) | 中型 (M) | 地 1 (Earth 1) | `95 / 70` |
| `MOB_POPORING` | **波波利**<br>(Poporing) | 一般 | 14 | `344` | `59 ~ 72` | `0 + 15` | `10 + 15` | `233 / 129` | 植物 (Plant) | 中型 (M) | 毒 1 (Poison 1) | `210 / 150` |
| `MOB_ZOMBIE` | **腐屍**<br>(Zombie) | 一般 | 15 | `534` | `67 ~ 79` | `0 + 10` | `10 + 0` | `230 / 115` | 不死 (Undead) | 中型 (M) | 不死 1 (Undead 1) | `250 / 180` |
| `MOB_ARCHER_SKEL` | **邪骸弓箭手**<br>(Archer Skeleton) | 一般 | 31 | `3,000` | `188 ~ 224` | `0 + 15` | `0 + 5` | `298 / 151` | 不死 (Undead) | 中型 (M) | 不死 1 (Undead 1) | `980 / 620` |
| `MOB_BAPHOMET_JR` | **小巴風特**<br>(Baphomet Jr.) | 精英 | 57 | `9,330` | `450 ~ 553` | `15 + 35` | `10 + 40` | `332 / 228` | 惡魔 (Demon) | 小型 (S) | 暗 1 (Shadow 1) | `3,800 / 2,400` |
| `MINI_ANGELING` | **天使波利**<br>(Angeling) | **Mini** | 54 | `35,000` | `650 ~ 920` | `20 + 60` | `70 + 120` | `354 / 205` | 天使 (Angel) | 中型 (M) | **聖 4 (Holy 4)** | `18,000 / 12,000` |
| `MVP_GOLDEN_BUG` | **黃金蟲**<br>(Golden Bug) | **MVP** | 64 | `86,000` | `870 ~ 1,170` | `60 + 45` | `45 + 30` | `344 / 219` | 昆蟲 (Insect) | 大型 (L) | **火 2 (Fire 2)** | `45,000 / 30,000` |
| `MVP_MOONLIGHT` | **月夜貓**<br>(Moonlight Flower) | **MVP** | 67 | `120,000` | `1,200 ~ 1,700`| `10 + 55` | `55 + 90` | `372 / 252` | 惡魔 (Demon) | 中型 (M) | **火 3 (Fire 3)** | `85,000 / 55,000` |
| `MVP_BAPHOMET` | **巴風特**<br>(Baphomet) | **終極 MVP** | 81 | `668,000` | `3,220 ~ 4,040`| `35 + 95` | `45 + 115`| `426 / 276` | 惡魔 (Demon) | 大型 (L) | **暗 3 (Shadow 3)** | `320,000 / 180,000` |

---

### 6.2 魔物 AI 行為標籤、主動技能與掉落物機率表
*(註：為兼顧單機版打寶成就感與經典稀有度，卡片基礎掉率設定為 **`1.50%` (一般魔物)** 與 **`5.00%` (Mini/MVP)**，並於設定檔支援切換「經典 0.01% 模式」與「單機爽快模式」)*

| 魔物 ID | AI 行為特性 | 專屬主動技能與施放邏輯 | 核心掉落物與掉落機率 (`DropRate%`) |
| :--- | :--- | :--- | :--- |
| `MOB_PORING` | 被動、會撿拾地面道具 | • **水屬性攻擊 Lv1** (`150% ATK` 水傷，CD 8s) | • 傑勒比結晶 (`70%`)、蘋果 (`30%`)、空瓶 (`20%`)<br>• **波利卡片** (`1.50%`) |
| `MOB_LUNATIC` | 被動 | • **暴擊咬擊** (`100% ATK` 必暴擊，CD 10s) | • 三葉幸運草 (`65%`)、紅蘿蔔 (`25%`)<br>• **瘋兔卡片** (`1.50%`) |
| `MOB_FABRE` | 被動 | 無 | • 綠毛 (`65%`)、綠色草 (`15%`)、木棒 [4] (`5%`)<br>• **綠棉蟲卡片** (`1.50%`) |
| `MOB_ROCKER` | 被動、友軍受擊協防 | • **地屬性攻擊 Lv1** (`150% ATK` 地傷，CD 8s) | • 蝗蟲後腿 (`60%`)、黃色藥水 (`15%`)、坎普茲弓 [4] (`3.5%`)<br>• **海葵卡片 (單機掉落池映射)** (`1.50%`) |
| `MOB_POPORING` | 被動、移動較快 | • **施毒 Lv3** (`125% ATK` 毒傷 + 中毒，CD 6s) | • 粘稠液體 (`65%`)、綠色藥水 (`25%`)、笨拙短劍 [4] (`4.0%`)<br>• **幽靈波利卡片 (單機精英池)** (`0.50%`) |
| `MOB_ZOMBIE` | **主動攻擊**、移速慢 | • **不死爪擊** (`160% ATK` 暗傷，CD 7s)<br>• **吸血攻擊** (吸取造成傷害 `100%` 為自身 HP，CD 12s) | • 腐爛繃帶 (`65%`)、亡者牙齒 (`25%`)、連環全身甲 [1] (`3.0%`) |
| `MOB_ARCHER_SKEL`| **主動遠程 (`射程 9 格`)** | • **二連矢 Lv5** (`280% ATK` 雙段遠程，CD 5s)<br>• **衝鋒箭** (`150% ATK` 並擊退 4 格，CD 9s) | • 死人遺骨 (`55%`)、火箭矢筒 (`30%`)、大馬士革短劍 [3] (`2.5%`)<br>• **邪骸士兵卡片** (`1.50%`) |
| `MOB_BAPHOMET_JR`| **主動高速 (`ASPD 178`)** | • **暗屬性攻擊 Lv3** (`200% ATK` 暗傷，CD 6s)<br>• **連刺攻擊** (`300% ATK` 3 連擊，CD 8s) | • 惡魔角 (`45%`)、伊格드拉希爾葉子 (`15%`)、披肩 [1] (`4.0%`)<br>• **米洛斯卡片** (`1.50%`)、**馬克卡片** (`1.50%`) |
| `MINI_ANGELING` | **主動 / 反隱 / 聖屬4** | • **治癒術 Lv9** (HP < 60% 時每 8s 補自己 `3,500 HP`)<br>• **神聖之光 Lv5** (`500% MATK` 聖傷，CD 5s)<br>• **召喚波利群** (召喚 4 隻波波利護衛，CD 20s) | • 天使髮圈 (`15%`)、白色藥水 x5 (`80%`)、絲質外袍 [1] (`20%`)<br>• **幽靈波利卡片** (`5.00%`) |
| `MVP_GOLDEN_BUG` | **MVP / 主動 / 護衛** | • **火屬性怒爆 Lv10** (`300% ATK` 5x5 AoE + 擊退，CD 8s)<br>• **鐵壁甲殼** (`HardDEF +25` 持續 10s，CD 25s)<br>• **召喚盜蟲護衛** (開戰與每 20s 維持 4 隻精英護衛) | • **MVP 獎賞**：天地樹果實 (`100%`)、神之金屬 x3 (`80%`)<br>• 黃金 (`30%`)、圓盾 [1] (`25%`)、鶴嘴劍 [2] (`15%`)<br>• **黃金蟲卡片** (`5.00%`) |
| `MVP_MOONLIGHT` | **MVP / 高魔攻 / 瞬移** | • **火箭術 / 雷擊術 Lv10** (`1000% MATK` 10 段轟擊，CD 6s)<br>• **火之獵殺 (Fire Pillar)** (`5x5` 區域 `450% MATK` 火傷，CD 10s)<br>• **九尾狂暴** (HP < 30% 時 `ASPD 190`、移速 `+50%`) | • **MVP 獎賞**：天地樹果實 x2 (`100%`)、紫箱 (`50%`)<br>• 九尾狐尾巴 (`80%`)、智慧魔杖 [2] (`25%`)、長靴 [1] (`25%`)<br>• **馬克卡片** (`8.00%`)、**米洛斯卡片** (`8.00%`) |
| `MVP_BAPHOMET` | **終極 MVP / 鐮刀濺射** | • **死神鐮刀普攻**：常駐 `3x3` 九宮格範圍濺射普攻。<br>• **怒雷強擊 (Lord of Vermilion) Lv10**：詠唱 `2000 ms` 後對全螢幕 `11x11` 範圍降下 **4 波 x 10 段風屬性落雷**（每波 `400% MATK`），地面顯示紅色預警圈，CD `15s`。<br>• **黑暗瞬間 (Grand Cross Darkness)**：以自身為十字範圍造成 `600% ATK` 暗屬性重擊，CD `10s`。<br>• **治癒術 Lv10**：HP < 50% 時每 `12s` 為自身恢復 `9,999 HP`。<br>• **召喚小巴風特**：維持場上 3 隻 `MOB_BAPHOMET_JR` 協同作戰。 | • **MVP 獎賞**：天地樹果實 x5 (`100%`)、古老紫色箱子 (`100%`)<br>• 惡魔羊角頭飾 (`35%`)、死神之鐮 [1] (`20%`)<br>• **巴風特卡片** (`5.00%`) |

---

### 6.3 MVP 擊殺結算演出規格 (MVP Presentation Spec)
當標記為 `MVP` 階級的魔物（黃金蟲、月夜貓、巴風特）HP 歸零時，觸發以下專屬狀態機演出：
1. **慢動作擊殺特寫 (Slow-Mo Kill Cam)**：時間縮放降至 `TimeScale = 0.25` 持續 `800 ms`，鏡頭平滑聚焦於 MVP 與玩家之間。
2. **經典 MVP 榮耀橫幅與音效**：玩家角色頭頂升起金色立體發光 **`[ M V P !! ]`** 大型勳章動畫（持續 `5000 ms`），播放勝利號角音效，並於畫面中央彈出「MVP 討伐成功！獲得 MVP 專屬寶箱獎賞」橫幅。
3. **滿地噴寶物理拋物線 (Loot Fountain)**：所有掉落物與卡片（卡片掉落時帶有金色光柱與專屬卡片插畫閃光）以扇形拋物線彈跳散落於 MVP 周圍 `5x5` 格地面。
