# 港口四職 Tripo 測試資產

聖騎士、刺客、死靈法師、德魯伊的候選角色各有一份可編輯的 Blender 檔與同名 GLB。本包採用 Blender 5.2.2，沿用 Tripo 原有 UV 與 PBR 貼圖，並重繪聖騎士肩甲的底色。角色原點在地面，正面朝 Blender -Y，比照港口野蠻人的 15 骨人形骨架與 `Root_Hero`、`Grip_R`、`Grip_L` 掛點。各角色都帶 `Idle`、`Run`、`Action`、`Hit` 動畫，主手與替換武器各有掛點，聖騎士與刺客另有副手。需透過遊戲的資產表切換候選，才能在正常遊戲入口看到這組角色。

## 重建

使用對應的 Tripo 原始 `assets_raw/world/harbor/incoming/<kind>/tripo_base.glb`。四個基底原先都朝 Blender +X，由正交前、側、背視圖判定。骨點依各基底的正面與側面校準。

```powershell
$kind = 'assassin' # paladin、assassin、necromancer、druid
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$trim = @()
if ($kind -eq 'assassin') { $trim += '--trim-assassin-scan-floor' }
& $blender -b --factory-startup --python-exit-code 1 --python tools/asset_pipeline/build_harbor_tripo_hero.py -- `
  $kind "assets_raw/world/harbor/incoming/$kind/tripo_base.glb" ".local/${kind}-candidate" `
  --heading -90 --joints "tools/asset_pipeline/rig_profiles/harbor-tripo-$kind.json" @trim
python tools/asset_pipeline/validate_glb_asset.py ".local/${kind}-candidate/$kind.glb" --kind hero --json
```

每次重建須使用新輸出資料夾。刺客基底的雙靴底部與重建平面相連，本次以切除最低 15 mm 並封住靴底處理，保留其餘輪廓與貼圖。

聖騎士肩甲局部加寬抬高，肩區的底色調為較亮、較中性的鋼色。德魯伊擴大左肩葉甲，兩把杖共用右手的閉握姿勢與校準後的握柄軸線。四職的跑步共用骨架，各自調整起跑重心、跨步及手臂擺幅。刺客使用 16 幀循環，聖騎士與死靈法師使用不同姿勢的 24 幀循環，德魯伊使用 32 幀循環。攻擊落點依既有戰鬥約定保留第 15 幀。[德魯伊持杖比對及重建紀錄](druid/README.md)

死靈法師依正、側、背輪廓，沿既有罩袍網格調整外側下襬和後片，往外放寬並拉長兩片裙尾的內緣，尾端向後逐漸收斂。骨架掛點、貼圖內容與動畫時序沿用原本的候選。

## 匯出規格

| 職業 | 三角面 | GLB bytes | 綁權重的身體頂點 | Tripo 基底 SHA-256 | 候選 GLB SHA-256 |
| --- | ---: | ---: | ---: | --- | --- |
| 聖騎士 | 14,750 | 3,791,744 | 5,016 | `54535bcbb3d88ec475043be0f621be83c35b6a70bf3ba559351cd75144cb049e` | `aa620f63602f40dfabeaccf4410db9c2bda9503561a38024c8214eb16c3c6cb7` |
| 刺客 | 11,955 | 3,521,064 | 5,500 | `c787532f26fdb8a94d6c97f6ecaff557e879d1d1949f5f5247c8db9ffe44bb5d` | `41949ffe34b6e387978954633f9c91703eb52901874423582a1ebd0003a1e7f2` · [造型與重建](assassin/README.md) |
| 死靈法師 | 13,671 | 3,404,672 | 5,492 | `b4ae661d01727461edb00507ecf2c69e90c1e6d0f17bc9745ea03bdbbb2431de` | `47560a918ab45f4b74f0e8c4b4df7e839b371961e5f8180f00abd8c77786cf9c` |
| 德魯伊 | 14,748 | 3,535,128 | 5,063 | `cd25196a9b6b9d53e87f4b198beebdc53fe79df8d2920e02879c2d88887f171e` | `290e02c90e33f498f54b30762dde20e1d05584d96d56307656a9323a7832cdc4` |

規格檢查四職皆通過。每個 GLB 有兩種 PBR 材質、三張內嵌 1024×1024 貼圖。每個角色頂點的骨影響權重正規化為 1 至 4 根骨頭。以 30 fps 逐幀看最低身體頂點，待機、跑步、攻擊與受擊的最低點在地面以上 0–2 cm。腳掌是否滑步、指尖是否包住握柄及肩甲或衣襬是否穿模須以遊戲鏡頭另外核對。
