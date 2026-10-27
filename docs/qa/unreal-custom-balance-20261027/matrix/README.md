# 自訂六素質同成本受控比較

360 unique bouts，另360次同配置分段重播；72 contexts／288 paired differences。所有玩家與敵人實際spent135。

下表是候選減相同context主屬基準的平均差；每列12對。傷害用扣除overkill的有效HP下降。paid是實付資源，正負都不直接代表強弱。

| 職業 | 配置 | 敵風格 | 有效傷害差 | 有效承傷差 | 實付資源差 | 剩餘HP比例差 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| swordsman | custom-a | aggressive | 1.17 | -115.17 | 8.33 | 0.05 |
| swordsman | custom-b | aggressive | -22.17 | -25.83 | 75.00 | 0.03 |
| swordsman | agi | aggressive | -0.67 | 32.17 | 233.33 | -0.01 |
| swordsman | dex | aggressive | 19.33 | -23.83 | 8.33 | 0.01 |
| swordsman | custom-a | defensive | 0.00 | -99.33 | -66.67 | 0.04 |
| swordsman | custom-b | defensive | 0.00 | -26.17 | 58.33 | 0.02 |
| swordsman | agi | defensive | 0.00 | 51.33 | 125.00 | -0.02 |
| swordsman | dex | defensive | 0.00 | -71.17 | -58.33 | 0.03 |
| swordsman | custom-a | deceptive | 38.83 | -65.67 | 58.33 | 0.03 |
| swordsman | custom-b | deceptive | -15.50 | -38.83 | 116.67 | 0.03 |
| swordsman | agi | deceptive | 78.67 | -90.67 | 150.00 | 0.04 |
| swordsman | dex | deceptive | 37.33 | 9.17 | 58.33 | -0.00 |
| magician | custom-a | aggressive | 18.17 | 193.50 | 100.00 | -0.07 |
| magician | custom-b | aggressive | -33.50 | 205.00 | 100.00 | -0.06 |
| magician | agi | aggressive | -521.83 | 182.50 | -933.33 | -0.08 |
| magician | dex | aggressive | -538.50 | 182.50 | -1025.00 | -0.08 |
| magician | custom-a | defensive | -260.00 | -59.83 | 25.00 | 0.04 |
| magician | custom-b | defensive | -281.00 | 27.50 | 191.67 | 0.01 |
| magician | agi | defensive | -331.50 | 546.33 | -133.33 | -0.23 |
| magician | dex | defensive | -90.50 | 346.00 | 383.33 | -0.15 |
| magician | custom-a | deceptive | 0.00 | -14.83 | 75.00 | 0.02 |
| magician | custom-b | deceptive | 0.00 | -17.50 | 75.00 | 0.02 |
| magician | agi | deceptive | -24.17 | 312.17 | 250.00 | -0.13 |
| magician | dex | deceptive | 0.00 | 320.17 | 250.00 | -0.14 |

完整逐pair、核發能力差、終局與資源帳見report.json；原始case gzip可還原。

- Matched-setting descriptive differences, not isolated causal stat effects or human PvP win rates
- Same seed can map to different per-skill rolls as event order changes
- Spawn swap does not swap player-first execution ordering
- Classic policy only; no v4/equipment/growth/rewards/save
- Avoidance/control counts include both actors; zero event count is not rule coverage

實際事件覆蓋：{"control-applied":1972,"interrupted":2046,"interrupt-missed":244,"attack-dodged":810,"attack-parried":154}。零事件不能作規則PASS；以本片原生核心測試另驗。


各列同職業／流派／敵風格，兩敵職×3seed×2出生位置，共12局；列出全部結局，不是人類PvP勝率。

| 職業 | 配置 | 敵風格 | 敵死亡 | 玩家死亡 | 超時 | 平均終止秒 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| swordsman | baseline | aggressive | 10 | 2 | 0 | 30.35 |
| swordsman | baseline | defensive | 12 | 0 | 0 | 30.07 |
| swordsman | baseline | deceptive | 8 | 4 | 0 | 28.39 |
| swordsman | custom-a | aggressive | 10 | 2 | 0 | 29.71 |
| swordsman | custom-a | defensive | 12 | 0 | 0 | 30.31 |
| swordsman | custom-a | deceptive | 8 | 4 | 0 | 29.73 |
| swordsman | custom-b | aggressive | 10 | 2 | 0 | 31.75 |
| swordsman | custom-b | defensive | 12 | 0 | 0 | 31.81 |
| swordsman | custom-b | deceptive | 8 | 4 | 0 | 30.94 |
| swordsman | agi | aggressive | 10 | 2 | 0 | 32.82 |
| swordsman | agi | defensive | 12 | 0 | 0 | 33.68 |
| swordsman | agi | deceptive | 8 | 4 | 0 | 30.94 |
| swordsman | dex | aggressive | 12 | 0 | 0 | 29.90 |
| swordsman | dex | defensive | 12 | 0 | 0 | 29.80 |
| swordsman | dex | deceptive | 6 | 6 | 0 | 29.58 |
| magician | baseline | aggressive | 6 | 6 | 0 | 73.80 |
| magician | baseline | defensive | 6 | 0 | 6 | 80.08 |
| magician | baseline | deceptive | 12 | 0 | 0 | 62.94 |
| magician | custom-a | aggressive | 0 | 6 | 6 | 76.13 |
| magician | custom-a | defensive | 6 | 0 | 6 | 78.89 |
| magician | custom-a | deceptive | 12 | 0 | 0 | 64.06 |
| magician | custom-b | aggressive | 0 | 6 | 6 | 76.13 |
| magician | custom-b | defensive | 6 | 0 | 6 | 84.11 |
| magician | custom-b | deceptive | 12 | 0 | 0 | 64.06 |
| magician | agi | aggressive | 0 | 12 | 0 | 54.83 |
| magician | agi | defensive | 4 | 8 | 0 | 70.33 |
| magician | agi | deceptive | 8 | 4 | 0 | 65.82 |
| magician | dex | aggressive | 0 | 12 | 0 | 53.99 |
| magician | dex | defensive | 6 | 0 | 6 | 86.27 |
| magician | dex | deceptive | 12 | 0 | 0 | 64.94 |
