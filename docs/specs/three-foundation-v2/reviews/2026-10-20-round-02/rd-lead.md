# CHANGES_REQUESTED

固定 bundleDigest：`91fb9c8822a5a656ee8a8caa911ac4004c7db2a5e4a50a6d08a0275ccc592da3`

僅覆核所附逐行輸入，未使用工具。以下路徑基準為 `docs/specs/three-foundation-v2/`。處置僅指設計回應，不代表 runtime finding CLOSED。

## Finding處置表

| 舊finding | 本輪判斷 |
|---|---|
| RD-01 | 已回應：身份／lease、既有receipt先於首次revision檢查。 |
| RD-02 | 舊成本回滾反例已回應；恢復規則仍有N1衝突。 |
| RD-03 | 已回應：完整phase、因果子效果及回排拒絕已有明確規則。 |
| RD-04 | 已回應：非零輸出域、raw−1及拒絕向量一致。 |
| GD-01 | 已回應獨立攻防驗收與合法假唱；N3仍須修正。 |
| GD-02 | 同RD-02；不重複計數。 |
| GD-03 | 設計已回應；有限常規戰力cap可附D03條件接受，產品體驗未驗。 |

## 新finding

**N1／P1 — 未落盤死亡與「reload不復活」衝突**  
`CONTRACTS.md:229-235`、`SPEC.md:378-380`  
反例：revision8 carry為HP3200；其後無新收益、消耗或checkpoint，玩家被另一敵人殺死。規則未明列死亡必須推進durable revision：依「後續無收益段回carry」會恢復3200；依「死亡保留、reload不復活」則必須仍為dead。同一輸入有兩種Then。  
最小修正：把權威死亡列為必須原子提交的mutation，寫入HP0／dead與carry，補此重載案例；若刻意允許未落盤死亡回滾，須明訂例外並交D06選擇。

**N2／P2 — session.active與合法戰外rebind的鎖定條件相撞**  
`CONTRACTS.md:133,239`、`SPEC.md:118-120`  
反例：F1清完敵人回據點，WorldCombatSession仍active。239行允許安全戰外換裝rebind；133行卻規定active中配裝／升級套用回`PROFILE_LOCKED`。照後者實作，持續世界無法正常換裝，除非使用被禁止的重建core。  
最小修正：區分session生命週期與inCombat／安全rebind邊界；明列F1戰外例外，來源研究profile保留原鎖定契約。

**N3／P2 — 訓練禁獎錯寫成整個產品profile禁獎**  
`F1-ACCEPTANCE.md:11`、`candidate-config.json:158`、`SPEC.md:46`  
反例：訓練配置的profile是`RH-F1-candidate`，驗收卻要求獎勵服務「一律拒絕此profile」；同一profile的正式PvE又必須可產生獎勵。按字面實作會封鎖正式PvE結算。  
最小修正：以encounter mode／eligibility拒絕訓練，不拒絕整個profile；增加同profile下「訓練拒獎／正式PvE可結算」雙案例。

## 未驗與閘門

- **未驗**：作者算例與M0 baseline未重跑；manifest、restore、v0.1凍結hash未獨立核實。IndexedDB、CombatCore、實機重載、RNG統計、實玩／FPS／人耳均未驗。
- **設計閘門**：修N1–N3，保留v0.1原稿，以新版候選digest重新固定覆核；scalar PASS不能替代產品證據。
- **Owner閘門**：D01–D06及Q1／F1仍須指定版本與配置digest核定。
- **Runtime閘門**：另獲授權後執行交易故障、持續世界rebind及AT-35～40等驗收；不要求本輪完成。

**Declined to judge**：D03有限cap／無保底、D06丟棄正面aura而不退成本，本身可條件接受，不因尚待owner決策判為bug；PRNG非加密、正式PvP／聯網及未授權產品實作不在本輪判定範圍。

本結論僅為AI advisory，非owner／GitHub approval，亦非開工、commit／push／merge或遠端操作授權。
