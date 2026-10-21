# 依賴、工作包與交付界線

本稿把設計缺口、產品決策、未實作與未驗證分開。不能把本文件當新增產品工程授權。既有[完整M0–M6候選路線](../three-foundation-v2/ROADMAP.md)保留，本頁描述當前切片的交接。

## 第一輪：A0架構／S0保存先行，C0內容另出口

依使用者三項回饋，第一輪不是先建完整§5內容。固定範圍與11個NOT_RUN計畫在 [EARLY-VALIDATION](EARLY-VALIDATION.md)／[機器出口](early-validation.json)。

```text
A0 一張遮蔽圖＋劍士/法師＋真RO衍生/mapper/core＋replay＋一條夥伴失效情境
 └─ 架構出口PASS ──→ C0 完整內容/技能矩陣/長期體驗驗收
S0 極小保存資料 ──領域與平台分別驗證──→ C0保存採用的必要證據
```

| 出口 | 第一輪必需 | 不必等待 | 不代表 |
|---|---|---|---|
| A0架構 | 同一組真模組跑通配點→衍生→合法技能→反制；同commands/time/seed於30/60/144Hz結果相同；真BT在模型失效仍執行一條指令 | 三戰區／18敵人／24gear／12card／完整事件／保存／全畫面 | 完整F1／六套高養成與卡片平衡／內容完成 |
| S0領域 | 真repository/receipt/batch發布/recover配極小fixture與可控atomic fault adapter | A0與完整經濟／內容 | IndexedDB／跨分頁已驗 |
| S0平台 | 真IndexedDB中斷/重開及真兩context writer互斥／只讀fallback | 完整遊戲 | 所有存檔情境與正式採用全過 |
| C0完整切片 | 原§5內容、F1六案、長期收益／AI／保存／性能等完整驗收 | 可在架構通過後分包實作，非第一輪前置 | 不能由A0或單純素材數量代替 |

A0與S0可以平行且各自回報；S0僅domain過時記PARTIAL，未跑平台不得整包PASS。任何必要真SUT不存在先列接口缺口／NOT_READY，不能另寫假規則或全stub填綠。這次修訂只改規格，不授權立即實作實驗、核定D01–D06或啟動新review。

## 當前位置

- M0部分已完成：來源可定位、列名候選保全／restore有證據；完整權利、異地與新機保全仍待。
- M1：WoW已有獨立core/source子集候選；正式Gateway／session去重／F1 policy與原core合併尚未完成。
- M2：Q1設計已存在，真正mapper及新六build到同場core仍未驗。
- M3：F1技能／空間／六素質／攻防是候選，不以PvE或Q1算例代替。
- M4前置：classic數值study有實作預檢；不代表RewardService／可靠保存／本作經濟已完成。
- M5/M6：真夥伴／NPC事件保存、完整流程與性能尚未完成。

## 後續細分工作包（先取A0／S0所需最小部分，非本輪執行）

| 包 | 輸入／產出 | 最小驗收與停止條件 |
|---|---|---|
| WP-SOURCE | 固定source-map／study lock；建立實際qualifier與環境描述 | SRC-01～06，來源／claim／rights分欄；缺官方runtime只限制該claim，不阻源碼研究 |
| WP-GROWTH | MAPPING／六build／真RO adapter→FrozenProfile及每actor量值 | 原G01–G18與FS-04；保留source回歸，未核定policy不載正式模式 |
| WP-COMBAT | 真Gateway、必要core API差異、時鐘／空間→F1完整kit | F1-01～06、AT-35/38/40/42～44；不改source取消／資格規則 |
| WP-SAVE | SaveRepository三操作、不可變root batch→同revision carry／receipt／recover | SAV-01～10，先領域fault adapter再真IndexedDB／互斥；D06未採用則只研究，不發正式收益 |
| WP-AI | 真投影／六命令仲裁／BT／三responseKind／事件controller | AI-01～08；無外部模型仍續玩，事實只從已提交規則事件來 |
| WP-CONTENT（C0） | 候選24/12/18、地圖與事件→schema受測pack | lookup全閉合、合法資格／收益／幾何；D04未定不承諾數量全部成產品 |
| WP-FUSION | 上述真模組共享一個world | X-01～04與FS-06、建立至續玩；缺必要SUT就HELD，禁止runner自行計傷／發獎冒充 |

每個包固定code/config/source/pack版本、作者與適用獨審、預期／故障排程。模擬可控時間／RNG／敵人／儲存故障，不要求先做完畫面；平台I/O、手感、視聽、FPS與原作runtime另外驗。正式多人／其餘四職業／市場／完整續戰為後續另案。

## 本輪交付

v0.3.1補上使用者要求的早期架構／保存出口；初版v0.3.0原bytes與收據已另存，不以新結果覆寫舊證據。只交作者檢查的v3候選及差異／缺口。文件可收斂而D01–D06仍PENDING；不得用這點自稱產品批准。新獨審NOT_RUN；原classic review仍HELD；不重啟／重設預算。不自動提交或發布。
