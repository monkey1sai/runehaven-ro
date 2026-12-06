# 港外五職去持具休止姿勢對照

取自 P3 `8598f90443a8c2451a31af705cf130160eb7da0e` 的五個正式 GLB。用同一視角、光環境與曝光分別拍正、側、背，再與各職核准原畫對齊。輸出目錄內每職有三張透明原圖、一張疊圖、骨點及比對數字。疊圖從左到右為原畫、GLB、輪廓差異，藍色為原畫獨有、橘色為 GLB 獨有，深灰為重疊。

Blender 5.2.2 以匯入 GLB 骨架的 `REST` 姿勢拍攝，清除當次匯入場景的動畫綁定，排除骨架操作圖示，遮住兩組主手與存在的副手，保留衣片與身上的配件。整體呈雙臂下斜的 A 型站姿；部分正式模型使用握持手形，與原畫放鬆張掌有差異。工具不重擺手掌、骨架或衣服。正交圖用主體可見輪廓的頭頂到足底統一為 384 px，垂直對齊地線，水平對齊同一比例的腰部帶。原畫白底遮罩使用最低 RGB 通道小於 220，GLB 使用透明度至少 128。微細髮絲、亮部及遮罩重採樣會影響數字。

每職的 `comparison.json` 記錄發布 GLB／核准參考的 SHA-256、渲染圖雜湊、場景身高及骨點，以及各投影的面積交集除以聯集。模型公尺值取休止姿勢下實際可見人體和服裝的求值頂點。每張原圖先檢查幾何投影的頭頂和地線與實際 alpha 輪廓各差不超過 4 px，再做 384 px 的對齊。這是比例和輪廓的輔助資料。正式 Babylon 遊玩相機、材質及動作連播仍依模型放行流程驗收，分數由未參與製作的評審填寫。

## 本次結果

15 張圖的頭頂及地線差均低於 0.04 px。模型原點與腳底的高差最大為野蠻人的 1.2 毫米。

| 職業 | GLB 身高 | 正視輪廓重疊 | 側視輪廓重疊 | 背視輪廓重疊 |
| --- | ---: | ---: | ---: | ---: |
| 野蠻人 | 1.951 m | 92.38% | 84.99% | 92.51% |
| 聖騎士 | 1.820 m | 88.11% | 90.36% | 86.25% |
| 刺客 | 1.715 m | 92.44% | 90.61% | 90.41% |
| 死靈法師 | 1.881 m | 86.68% | 75.95% | 84.52% |
| 德魯伊 | 1.790 m | 91.99% | 87.88% | 89.94% |

死靈法師側面衣擺在前後方向明顯加寬，手臂、包袋與髮髻輪廓也有偏差。聖騎士較寬的肩甲在正面和背面都很容易看到。野蠻人及刺客的部分手掌仍彎成握持手形。

## 重製

在具 Git LFS 資產的 repo 根目錄執行。Blender 和 Python 選用已安裝的本機工具，Python 環境需有 Pillow。五職的 GLB 與畫稿位置取自既有的 [模型評審輸入](5fcd5b2-refresh.json)。

```powershell
$outputDir = '.local/hero-rest-turnaround'
$heroes = foreach ($hero in 'barbarian','paladin','assassin','necromancer','druid') {
    "public/assets/world/harbor/heroes/$hero-tripo.glb"
}
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/asset_pipeline/render_hero_rest.py -- $outputDir @heroes
python tools/asset_pipeline/compare_hero_rest.py $outputDir
```
