# CHANGES_REQUESTED

對象：SPEC v0.2.0  
bundleDigest：`91fb9c8822a5a656ee8a8caa911ac4004c7db2a5e4a50a6d08a0275ccc592da3`

僅覆核所附逐行文字，未使用工具或修改檔案。三系分工、單人PvE與獨立對抗訓練定位清楚；退修原因是規則邊界，不是尚無產品runtime PASS。

## 舊 finding 處置

以下皆為**候選設計層**判斷，不代表產品驗收完成。

| Finding | 處置 |
|---|---|
| GD-01 P1 | 部分回應：合法魔法師假唱、六案及完整kit要求已補；仍需修N1、N2。 |
| GD-02 P1 | 原成本回滾反例已有明確carry方案；D06可條件接受，另見N3。 |
| GD-03 P2 | 指定池、逐物尾部、淨收益及常規cap已回應；以D03明確接受有限戰力切片為條件。 |
| RD-01 P1 | 已回應：先身份／lease、查receipt，僅首次grant驗revision。 |
| RD-02 P1 | 與GD-02同處置，不重複計數。 |
| RD-03 P1 | 已回應：完整phase總序、因果鏈及regen／launch反例已有候選Then。 |
| RD-04 P2 | 已回應：非零輸出域、raw−1及拒絕路徑已修正；不推定統計獨立性。 |

## 新 finding

### N1｜P1：訓練禁獎勵誤綁整個產品profile
**位置：** `F1-ACCEPTANCE.md:11`、`candidate-config.json:158`、`SPEC.md:46`

**反例：** 訓練使用`RH-F1-candidate`，並要求獎勵服務「一律拒絕此profile」；正式PvE卻使用同profile並允許持久獎勵。合法野外擊殺依前者必須拒獎，核心迴圈無法同時符合兩條規則。

**最小修正：** 將禁獎勵綁定不可任意變更的session mode／eligibility，而非整個ruleset profile；補同profile下「訓練拒獎、正式PvE可獎」對照。

### N2｜P2：原創stun只有category，沒有固定DR policy
**位置：** `SPEC.md:153-155,262`、`candidate-config.json:90`

**反例：** `rh:dr/stun`未指定倍率、reset與重套規則。t0震懾結束後，t45000再次震懾：採HoJ式reset或較長原創reset，會分別得到完整或遞減時長；目前只有研究HoJ規則，不能自動套入F1。

**最小修正：** 為F1玩家與怪物明列版本化DR policy，或明示引用哪份既有policy；固定重套、解縛及reset邊界的Then。

### N3｜P2：未持久化死亡與「重載不復活」衝突
**位置：** `CONTRACTS.md:229,233-235`

**反例：** 最新carry仍alive；其後玩家受擊死亡，沒有新獎勵、消耗或checkpoint。依未持久戰鬥可放棄及恢復最新carry的規則，reload會恢復alive，違反同段「死亡保留、reload不隱含復活」。

**最小修正：** 將死亡明列強制durable mutation，提交dead carry後才對外發布死亡／回城完成；補「死亡後無其他交易即重載」案例。這不同於D06已明示的正面aura犧牲取捨。

## 未驗與閘門

- **設計：** N1–N3修訂後，以新固定digest覆核。
- **Owner：** D01–D06及配置身份仍需核定；D03有限cap、D06保守放棄政策可條件接受，非因待核定而判bug。
- **Runtime：** 合法build／ItemDef、F1事件與操作、IndexedDB故障／重載、實玩及十萬玩家模擬仍未驗。作者算例與M0 baseline PASS只支持各自範圍。
- **M0／開工：** raw封存、hash／restore未獨立重驗；本輪仍僅修稿與盤點，M1需另行明確授權。

**Declined to judge：** 正式PvP／聯網、手感／FPS／人耳音訊、未附原作產物與授權證據。無保底、常規cap及棄正面aura均為已揭露取捨，不另列邏輯bug。

本結論為AI advisory，非owner／GitHub approval；不授權產品實作、commit、push、merge或其他遠端操作。
