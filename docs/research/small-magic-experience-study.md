# Small Magic 與符文港的戰鬥表現

## 版本、取證與使用範圍

Patch 試玩介面標示 v2.9.14。以匿名 Git 讀回同名標籤並檢視提交 `45f9054eb27d2e27578a0d998914b6f406b2543a`。下表檔名與行號都相對該提交，可用 `git show 45f9054:src/main.js` 等唯讀命令重查。作者的遊戲介紹說明了沙盒、決鬥與 Hyperion；實測使用 Chrome 進入沙盒，看見地面法陣並切換 Gaze 與 Zeus’s Spear，法杖、地面及技能欄的表現一起改變，介面顯示中畫質。滑鼠鎖定提示反覆出現，完整施放、命中、首領通關及該遊戲的效能均為 NOT_RUN。[作品網站](https://smallmagic.gg/) · [作者介紹](https://patch.gg/games/blendi/small-magic) · [試玩](https://patch.gg/play/blendi/small-magic) · [公開原始碼](https://git.patch.gg/blendi/small-magic)

v2.9.14 的 LICENSE、LICENCE-NOTES.md 及 Patch 條款把遊戲本身的改作授權限於平台內；移出平台須取得作者許可。早期 v2.2.1 的 LICENSE 在 `5a8fc4bbdfa75313a2bbb36ab4ffc66a2df4c1a7` 為 MIT。物理子目錄、第三方求解器、音樂及其他素材各有來源條款，部分錄音及角色素材也未隨公開原始碼散布。本研究將十項都列為原理參考，Runehaven 使用自有程式、GLB、紋理和音源。[平台使用條款](https://patch.gg/terms)

該版在 `src/main.js:112` 用 WebGLRenderer 畫場景，破壞子系統另在 `src/main.js:275` 及 `src/ruin.js` 判斷是否可用 WebGPU。這讓兩項決策得以分開：Runehaven 的 WebGL 2 可做具有接觸感的局部演出，會影響道路或戰鬥的結構破壞則有另一套成本與驗收。

## 技術對照

除表內明列「實玩」的現象外，下列實作均由上述版本的原始碼確認，效能欄記錄 Runehaven 預期成本與量測方法。採用範圍先限隔離實驗，正式製作回到 P3 放行條件。

| 技術、來源（src/） | 參考遊戲如何表現 | Runehaven 對應、最小實驗與代價 | 製作決策 |
|---|---|---|---|
| 1 彈道，spells.js:606、vermilion.js:78、constellation.js | 速度分量受重力或方向導引改變，沿途處理飛行與抵達 | 磨坊骨矛可在既有出手與結算時刻間更新軌跡，先比固定與移動目標，再故意失去視線。記錄活動彈數及每幀更新耗時 | 延伸現有 flight。追蹤只用於規則已允許的目標 |
| 2 粒子與光帶，fx.js:88、beam.js、speed-sheath.js | 用固定容量和實例幾何重用短命效果 | 用既有武器取樣對齊斧弧，在真實命中加短促接觸標記，與不加標記及降低強度比對。觀察敵肩輪廓、透明覆蓋及活動數 | 本輪先試斧弧與接觸碎屑，池滿時捨棄裝飾 |
| 3 法陣與持續區，blast.js:37、spells.js:513 | 符文分段顯現，持續施放取樣方向；選法術時顏色與杖頭一起切換已實玩 | 根鬚隨已授權的定身開始與結束顯隱。先拍開始、中段、解除，另測低畫質保留預警外框；成本含透明地表覆畫 | 採用生命週期設計；根鬚與首領警示分層 |
| 4 大型首領，titan-fight.js:229、titan-moves.js:300 | 大型動作配合部位取樣和落腳衝擊 | 荊背獸的預警起始、衝線結算和弱點窗口依既有時鐘。先讓近遠程各試一次閃避及失敗，檢查預警是否被模型遮住。負擔在骨架取樣和同屏效果 | P3-D 通過前置條件後驗；新攻擊階段另待核定 |
| 5 場景互動，fire.js:24、physics/structure.ts:190 | 火勢以活動區格傳遞，結構穩定後才啟動可斷連接 | 比較過淺灘時接點周圍的水波與原水面，量測活躍格與重疊覆畫，退出場景回收。視覺水波不寫存檔、不改導航 | 先試局部水波；大規模蔓延、結構破壞延後 |
| 6 爆炸、碎片與力場，blast.js:148、hole.js:139、physics/structure.ts:433 | 施放位置、衝量與衰減形成集中或放射的運動 | 斧擊只投出定量、短壽命的視覺碎屑。測命中、落空、撤退、重入，核對道路、裝備與獎勵不變。成本隨活動物件和批次增加 | 先試可回收的局部軌跡；引力、場景毀壞留在獨立原型 |
| 7 動態光影，air.js:63、main.js:127 | 近光與空氣著色配合可調的陰影刷新 | 在磨坊嘗試單一短命、無陰影光源，比對甲殼材質與地面警示。記錄 draw calls、幀時間與曝光；暗部糊掉即撤回 | 延後至能量測原場景餘裕；先保留既有晨光 |
| 8 命中回饋，boss-hud.js:111、main.js:484、hit-spark.js:70 | 以實得傷害驅動血條、受擊訊號及局部火花 | 重用 MillCombatEvent，打中才加局部觸點；落空保留原結果。測一次命中／落空／連擊，檢查數字、狀態與資源，限制同屏提示數 | 採用事件驅動；初輪保持原傷害數字與公式 |
| 9 動畫同步，wizard.js:136、wizard.js:296、main.js:960 | 移動與施法驅動分軌姿態，沿同一動作序列調整演出 | 重用 GLB Action 和取樣握點，逐幀查出手、接觸、收勢。成本含骨架查詢和每幀插值；同步以遊戲時鐘為準 | 採用接觸取樣；完整 IK 須有足滑或握點偏移證據 |
| 10 場景效能，quality.js:22、main.js:195、main.js:1239 | 可調解析度、植被密度與陰影更新，依採樣選品質；中畫質提示已實玩 | 用同一磨坊相機、前台 120 秒比較全量／降低；分開量呈現幀距、主執行緒與可得 GPU 耗時。預警採相同形狀與時序 | 採用分層預算；暫不自動改玩家顯示設定 |

## 此輪落點

磨坊已透過 `actors.ts` 接收 `player-start`、`player-hit` 與 `player-miss`，用 `mill-weapon-sweep.ts` 取握點和刃緣，並用 `mill-effects.ts` 更新演出。優先在這條路徑做野蠻人對照。大陸的 `adventure-combat.ts` 有自己的施法、視線、弱點與寵物事件，正式擴充時仍須逐事件接線與驗證。裝備、受擊與升級音效沿用既有 `RoSoundEngine`。水波、森林霧光及礦道碎石的成本各自量測，再決定能否移植至不同區域。[Babylon 粒子容量與回收](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/particle_system_intro/) · [場景成本與最佳化](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene) · [體驗評分](../gdd/v1/game-experience-standard.md) · [磨坊實驗](../qa/game-experience/README.md)
