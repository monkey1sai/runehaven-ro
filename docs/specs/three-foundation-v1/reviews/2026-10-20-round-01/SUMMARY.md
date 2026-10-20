# 遊戲總監＋研發主管 SPEC 審批

日期：2026-10-20。對象：`RH-FOUNDATION-SPEC/0.1.0`。

**整體advisory結論：CHANGES_REQUESTED（退修），尚未批准F1／M4實作基線。**

## 固定輸入與獨立性

- 凍結18個輸入，bundleDigest：`8b4e583276975a5ff82d646bf76a00ec1b63d11312dac04eefe89d725884d6d7`。
- candidate-config SHA256：`9dfd4d7085fa4889442cd9ebf4d0025a962113179f5307e68705b8505e8ad708`。
- 使用Pi官方subagent示例所述的新Pi子程序方式，兩個全新隔離context，角色`producer`與`lead-programmer`；不是同一作者改口自審，也沒有聯絡／resume既有Codex／Claude sessions。
- 兩者繼承`openai-codex/gpt-6.1-sol`、`max`。這是context／職能獨立，不宣稱模型多樣性或第二位人類approval。
- 首輪只允許read／grep／find／ls，兩位完整讀取輸入後未在300秒內產生結論，均記HELD並保留紀錄。
- 有界第二輪提供相同18份完整逐行輸入，關閉全部工具，避免重複讀檔；沒有改模型、來源或審查邊界。原始報告逐byte保存在本目錄。
- 審查後18項來源／規格hash再核對一致；期間SPEC未修改。`input-manifest.json`及`receipt.json`保存實際身份、退出／逾時、digest與報告SHA。

## 兩軸結論（分別保留）

| 職能 | 內容結論 | 主要阻擋 | 程序狀態 |
|---|---|---|---|
| [遊戲總監](game-director.md) | CHANGES_REQUESTED | GD-01：F1攻防驗收及劍士假唱故事不相符；GD-02：重載返還已變現戰鬥成本；GD-03：特定追求物尾部與常規進度 | 完整回覆、正常退出 |
| [研發主管](rd-lead.md) | CHANGES_REQUESTED | RD-01：revision先於receipt導致提交後失聯無法正常重試；RD-02：重載成本回滾；RD-03：regen等同刻排序缺口；RD-04：非零xorshift輸出域與無偏取樣不符 | 完整最終assistant回覆（stop）已收到，但子程序收尾逾時，原始程序HELD不改寫 |

研發主管報告的完整內容與明確退件結論可核對，但**不能把它描述為子程序正常完成**。內容收到與程序正常退出分開記錄；本輪沒有重試第三次，也沒有以此警示把退件改成核准。

## 應修正工作清單（尚未修規格）

1. **GD-01**：加獨立F1無獎勵對抗驗收，覆蓋完整kit、假唱／空斷、換學派、控制爆發／防禦解控、LOS與夥伴解圍；故事的假唱改為合法魔法師路線。
2. **GD-02／RD-02**：正常關頁／重載不可保留新收益，又取回支付收益前的HP／mana／guard。選定恢復成本carry／cursor或明示放棄政策，與reward revision綁定，補故障反例。
3. **RD-01**：同一交易先驗身份／writer lease、查既有rewardId回receipt；僅首次發獎驗expectedRevision，補「提交成功、回應遺失、舊revision重試」。
4. **RD-03**：納入regen、decay、普攻、延遲impact、respawn與AI命令的完整phase／tie-break；先用「mana tick與launch同刻」反例固定唯一Then。
5. **GD-03**：固定指定卡片／物品的pool與權重、按目標物計算尾部，補10／40／100小時未得時的可達常規進度與藥品／死亡淨成本；不默認新增保底。
6. **RD-04**：修正PRNG輸出域與boundedInt rejection sampling的組合，補拒絕路徑向量；前五PRNG向量本身不能證明取樣無偏。

原始finding共7項，其中GD-02與RD-02指同一跨體驗／技術問題；這裡只做工作去重，不刪除任一職能的原結論或改變其嚴重度。

## 主控讀回核對（非新增獨立審查）

- 已直接核對SPEC的劍士故事／技能表，以及CONTRACTS的transaction順序、checkpoint合併、phase表與RNG定義，finding定位確實存在。
- 指定卡若12張等權：p=1/6000，紙面P50=4159次，90殺/h約46.21h，100h未取得約22.31%；只是條件算例，不冒稱目前已固定該卡池。
- 非零xorshift32完整週期奇數2147483648個、偶數2147483647個，支持RD-04的取樣域反例；本次未執行產品RNG或十萬玩家模擬。
- 作者原先20項文件／算例檢查仍僅支持對應主張，不足以關閉上述問題。

## 下一閘門

本輪只完成指派、收到獨立內容結論與核對／保存，**沒有擅自修規格或開始產品實作**。如進行修訂，應保持舊稿／本輪finding，明確變更version/digest，優先關閉P1後，以同兩職能做有界覆核。不得沿用此凍結版本的審批身份到修後內容。

M0來源保全／接口差異盤點、既有來源與Q1隔離研究方向未被本輪finding否定，但仍受既有核定與操作授權，不由本報告自動批准開工。

所有AI審批均是advisory，owner設計核定仍PENDING；不構成人類／GitHub counted approval，也不授予實作、push、PR、merge、deploy或額外來源下載。
