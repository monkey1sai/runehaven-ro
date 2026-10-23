# Jev 1.14 圖片能力與專案應用

核對日期2026-10-21；來源為 [Images](https://docs.typesafe.ai/images)、[Box](https://docs.typesafe.ai/primitives/box)、[Jev 1.14 發布](https://typesafe.ai/blog/jev-1-14)、[Models](https://docs.typesafe.ai/models) 與 [HTTP API](https://docs.typesafe.ai/api/system-one)。這是能力研究與用途建議，除本任務Runehaven圖片外沒有傳送其他專案內容。

## 能力摘要

- Images可放state、instructions、criteria；Noul判斷是否、Choice選分類／動作、Score按具體範例分級。可比較多張帶時序標籤的截圖，不直接接收影片或音訊，也不是圖片生成器。
- Jev1.13和1.14都接受image；Box需要1.14。固定`jev-1.14.0`避免別名漂移；每個圖片／Box請求設`TypeSafe-Danger-Zone-Images: true`。
- Box每題回一個框，四邊為0..1相對座標；沒有not-found結果。必須配Noul存在判斷，目標缺席時忽略框。多個目標分題，小目標先裁切；信心門檻需要自己的資料校準。
- 1.14發布另有整體小幅改善、特別是多語言；實驗長上下文獨立用`TypeSafe-Danger-Zone-Long-Context: true`開啟。現行文件為預設每request64k／每question32k，開啟後兩者262k。另提供自願回報query協助診斷的opt-in，本任務沒有開啟。
- 官方將image/Box稱實驗用途，格式、限制與準確度可能變動；「型別正確」不等於判斷正確。
- 現行PNG/JPEG靜態圖、每邊280–1568px、單圖16MiB、request32MiB。建議multipart；多題共用圖在state只引用一次。圖片token計入input usage，依當前輸入token價格計費。

## 個人專案建議（由本機README核對後推論）

| 優先 | 專案與輸入 | Jev的有界工作 | 程式／人工仍需驗證 |
|---|---|---|---|
| 1 | Runehaven：戰鬥開始、讀條、遮擋、結果截圖 | Noul檢查HUD可見，Choice辨識ready/running/paused/ended；Box標出開始按鈕；後續Choice在合法行動中選擇打斷／防禦 | 當前局與畫面新鮮度、真實鍵鼠、技能合法性、傷害和CD；單張圖不能驗FPS或音效 |
| 2 | mmo-asset-pipeline：固定相機的資產正側背渲染＋品質範例 | Choice分類風格；Noul找裁切／缺件；Score按參考圖評輪廓可讀性；Box定位武器等部位 | GLB結構、尺寸、骨架、材質與引擎實測；不讓美觀分數抵銷結構失敗 |
| 3 | AI-BIM-governance：經允許的demo viewer畫面、前後對照 | 找空白／模型缺失、面板遮擋、預期高亮是否可見，Box框UI或可見構件 | IFC GlobalId、世界座標、尺寸、碰撞與日照計算由IFC/USD／分析引擎確證；2D框不當3D判定 |
| 4 | changshan-longdan：攻擊預警與招式HUD的連續少量截圖 | 比較敵方預警可辨性、特效是否遮住角色；Choice選攻擊／格擋／閃避候選 | 時間窗、命中、無敵幀由確定性事件與真實輸入量測；Godot規畫不冒稱已有可玩版 |
| 5 | EvoLoot：Godot白箱／舊RPG介面的畫面 | 分類選單／戰鬥／背包，檢查道具圖與卡片是否一致，定位可見互動 | 掉落、receipt去重、存檔與世界狀態由規則測試；畫面不證明存檔成功 |

上述建議來自本輪唯讀核對的 `C:/Repos/active/iot/AI-BIM-governance/README.md`、`C:/Repos/mmo-asset-pipeline/README.md`、`C:/Repos/changshan-longdan/README.md`、`C:/Repos/EvoLoot/README.md`。沒有在這些repo寫檔或新增AI依賴。

## 建議學習次序

1. 固定20–30張遊戲截圖，含按鈕存在／不存在、暫停／結束與遮擋。先人工標記，再量測Noul/Choice錯誤率，保留未調參的holdout。
2. 對存在的按鈕評Box IoU與中心是否落在可點擊區；低存在機率不使用框。不要直接以最高confidence當PASS。
3. 加入同場景before/after和好／壞參考圖，練習state與criteria的差別。
4. 最後才做「畫面→候選選擇→重讀畫面→合法真實輸入→獨立斷言」。模型等待不阻塞遊戲；過期或未知則丟棄。

本次client：`tools/jev/image-acceptance.mjs`；金鑰僅由本機provider讀`.local/jev/.env`，不進瀏覽器。工具只輸出MODEL_OBSERVATION_ONLY。數值公式、技能結算、正式驗收PASS都不交由Jev自行決定。
