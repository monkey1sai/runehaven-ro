# Runehaven V1.0 製作交接

## P3／P4 戰鬥體驗與生活職能

先前的隔離實驗從正式入口 `/` 比較磨坊揮斧、短刃命中、首領預警、觸控 HUD 和相機。候選 `dcb2bef0ddd73cb1690c465c81e481fed33a967b` 在前台交戰累積 120 秒的樣本中減少掉幀，中位仍為 59.880 FPS，依既有 ≥60 門檻記 **FAIL**。候選 `e58f8e3842212d83809ce4663db4b513296cba33` 的 390×844 Chrome 觸控模擬中，已結算穿刺的受擊與地面預警可同時辨認。原始實驗證據保存在內部驗收索引。實體手機、地下室正常通關及完整遊戲體驗評分待驗。 [Small Magic 研究](research/small-magic-experience-study.md) · [評分候選](gdd/v1/game-experience-standard.md) · [實玩驗收方法](qa/game-experience/README.md)

短期優先逐件驗證目前採用的 Tripo／Blender 模型、裝備與動作。完整港外模型套件待正式相機證據及獨立評分，原始加權分嚴格大於 98 才可放行救援；港外切片五職獨立 MCP 實玩至少 95 後才開實作 PR。接著完成五職正常入口的水車地下室、返港領獎、重開及復戰，通過 P3 既有門檻才開始 P4 正式內容。 [模型門檻](art_bible/level1-5-model-gate.md) · [P3 水車地下室](gdd/v1/p3-watermill.md)

生活職能依 P3 既有放行順序安排河岸釣魚至返營烹飪。完成試點後，P4 再加入作物及區域生活資源。三套上游範例各 3 個測試通過，共用技能庫 PR #74 的 CI 已通過，正式入口的三項生活玩法均為 `NOT_RUN`。 [生活職能](gdd/v1/life-system.md) · [生命週期與交易驗收](qa/life-system/README.md) · [來源研究](research/mengto-game-development-skills.md) · [技能庫 PR](https://github.com/monkey1sai/monkey1sai-ai-skill-library/pull/74)

## P4 執行順序

[六區、雙路線與普通副本工作表](gdd/v1/p4-world-expansion.md)已列出開工條件、製作職能與實玩案例。眼前優先工作是補齊港外模型證據、完成五職淺灘救援與首座普通副本，再沿舊渡口向森林與礦道擴張。

## P3 港外近身動作與模型複驗

目前[本機 P3 試玩](http://127.0.0.1:5632/)為 `6d61367`。手機滿版 HUD 的獨立可見 Chrome 觸控驗收在 390×844 與 640×320 各 **97/100**；最後一筆只調整 375px 以下直向任務列，320×568 已從原入口複驗。首次領取替換武器會在戰場提示差值。換裝或重開後可從「成長與裝備」查閱、切換。674 項遊戲測試與 88 項工具測試通過。刺客實打從 84、94 提升至 96 分，三職靴口、死靈法師背心與披風已修整。完整 1–5 級模型門檻仍待驗，最近一次同版快照的 60 件中有 5 件具完整證據。[操作、評分與實拍](qa/p3-harbor-field/README.md) · [模型門檻](qa/shore-model-review/60efdde-review.md)

本輪在同一條港外路線調整觸控介面和近戰出手。依玩家提供的直向截圖，畫面中央留給戰場，角色狀態、附近道路與當前任務、搖桿和技能分設在四周。REA 比對舊入口，獨立玩家用新角色在 390×844 直向與 640×320 橫向複驗。救援和地下室沿用下列模型放行條件。

荊背獸的預警貼合斜坡，蓄力保留在敵方血條旁，近身開場相機從側面露出頭角。獨立觸控實玩在 `3ba9691` 給 97/100，第一擊損失 214 生命，第二擊移出橙圈後生命維持 1997。刺客 `42f22f1b` 第一輪實戰為 84/100，測得命中但刀尖仍與鷺身有空隙；後續 `34826ad` 將主刃前伸至 0.87 公尺，重新調整對鷺的接敵位置。死靈披風三向輪廓獨立分由 20 提升至 21/25，野蠻人河灘靴的穿戴接觸由 6 提升至 8/10。

## P3 港外試玩第一輪

本機大陸候選 `69a5946` 已可從[港外試玩入口](http://127.0.0.1:5632/)建角出發。城門經翠野村、林場到河谷岔口的 1,289 公尺路線新增 20 個遭遇，同路段最長相鄰遭遇間隔由 317.1 公尺縮短至 70.0 公尺。城內與橋面保留安全通道。野外怪種提供五套材料與護甲，可直接掉裝或累積材料製作。首次取得列出與已穿戴護甲相比的素質增減和實際戰鬥數值。玩家可手動換裝，已有護甲的再次掉落與重啟沿用持有紀錄。[實玩評分、存檔與畫面](qa/p3-harbor-field/README.md)

觸控採左手搖桿、空白處單指轉鏡和雙指縮放，另提供單手縮放按鈕。移動中可用第二指攻擊。交戰收起經驗條與成長入口，顯示血量、職業資源和出招；面板開啟時收起背景道路提示與戰鬥介面。實體手機體感與幀率待驗。

港外模型已在正式鏡位補拍五職共 75 張影格。目前 60 個評分單位中有 4 個具備完整證據，整批獨立分數待驗。達到原訂 >98 才開始暖岸救援與水車地下室。刺客雙短刃在出手中段會被身體擋住，石臼甲蟲的中足候選改善接地，前足轉向仍有滑移。[模型複評](qa/shore-model-review/5fcd5b2-refresh.md)

## P3 規劃

下一條玩家旅程由符文港走到磨坊背面的水車地下室。先核對港外模型與 Lv. 1–5 的自然成長，再依序製作救援、普通副本、返港及存檔復戰。P2 的獨立 95.4 分適用於桌面磨坊 Lv. 1–2。[P3 開發順序與五職驗收](gdd/v1/p3-watermill.md)

## P2 五職成長

[本機 P2 試玩](http://127.0.0.1:5622/) 已更新至 `f341b95`。四職各用獨立 Chrome 存檔完成建角、首勝、配點學招、換裝、重開、磨坊復戰及第二次領獎。八場結束後逐份讀回 2 勝、Base 200 XP、Job 120 XP。57 個測試檔、648 項回歸通過。刺客兩側繞路皆被擋住時會留在原位，不消耗資源或造成傷害。

| 職業 | 磨坊厚殼甲蟲實測 |
| --- | --- |
| 野蠻人 | 劈砍存怒再用碎骨重擊。閉殼 197 傷害，開殼 290。[重擊畫面](qa/p2-five-class-growth/four-class-practice/barbarian-skill-effect.png) |
| 刺客 | 先按「繞背就位」走向藍圈，再按背刺，命中 141 傷害、連擊點增加 2。[繞背畫面](qa/p2-five-class-growth/four-class-practice/assassin-flank-ready.png) |
| 死靈法師 | 腐蝕詛咒約每 2 秒發作，閉殼 36 傷害、開殼 52，目標血條下顯示剩餘時間。[詛咒畫面](qa/p2-five-class-growth/four-class-practice/necromancer-skill-effect.png) |
| 德魯伊 | 纏繞根鬚持續 3 秒，甲蟲在倒數期間停住，到期恢復追擊。[定身畫面](qa/p2-five-class-growth/four-class-practice/druid-roots-held.png) |

獨立可見 Chrome MCP 於同版以正常建角、首勝、成長、重開及磨坊復戰評分。每欄滿分 25。

| 職業 | 操作 | 戰鬥 | 成長 | 存檔 | 合計 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 野蠻人 | 24 | 24 | 23 | 25 | 96 |
| 聖騎士 | 24 | 23 | 23 | 25 | 95 |
| 刺客 | 24 | 24 | 23 | 25 | 96 |
| 死靈法師 | 24 | 23 | 23 | 25 | 95 |
| 德魯伊 | 23 | 24 | 23 | 25 | 95 |

五職平均 95.4，各職皆達 95 分。聖騎士在同版換晨光權槌、重開後重新蓄滿 3 點聖能，開殼時施放神聖裁決，聖能歸零且技能進入冷卻，再擊殺領第二獎。刺客的藍圈在快速轉鏡時偶被甲蟲遮住，德魯伊與聖騎士的命中訊息容易被下一次普攻蓋過，死靈法師可見腐蝕倒數與扣血，但缺少獨立的跳傷文字。這些分數僅涵蓋桌面磨坊入門體驗。工具測試另有 88／88 通過。

[五職流派比較](qa/p2-five-class-growth/build-comparison.md) 使用 Base 12／Job 8，同職固定裝備、相同點數，五職各兩種配法分別打甲蟲和霜鷺。20 場受控戰鬥全部獲勝。這組測試預置等級、敵方位置與視線，逐級實玩及走位條件下的流派優勢仍待驗。

先前聖騎士試玩版為 `b7c9481`。首勝學招後可從快捷欄前往磨坊厚殼甲蟲，沿路走近後開戰。獨立可見 Chrome MCP 以聖騎士建角、首勝、配點換槌、重開，三次聖擊蓄滿聖能，再以裁決擊敗甲蟲並領獎。該段桌面入門體驗 **95／100**（抵達操作 24、戰鬥 23、成長 23、存檔 25）。聖擊閉殼傷害 113、開殼傷害 166。320×640 Chrome 觸控模擬另驗證閉殼裁決造成 239 傷害、敵方生命 255 → 16、技能冷卻 6.0 秒、領獎後 2 勝與總經驗 Base 200／Job 120。三個觸控畫面都沒有橫向溢出。完整 642 項 Vitest、六區建置與獨立技術審查通過。實體手機及五職升至 20 級仍待驗。[觸控裁決實機畫面](qa/p2-five-class-growth/paladin-verdict-cooldown.png)

獨立 Chrome 自動操作在同一版 `229fdfb` 以五份新存檔完成十場戰鬥。每職兩次領獎均落盤，重開後保留新裝、AGI 配點及已學技能。證據位於本機 `.local/browser-roster-qa/229fdfb-accelerated/` 與 `229fdfb-accelerated-followup/` 的報告與截圖。可見 Chrome 的操作手感評分另記於下段。

前版 `229fdfb` 的聖騎士鍵鼠入門獨立評分為 **88／100**。重開保留最大生命 2198 與快捷欄，但原本的石臼甲蟲只能承受兩記聖擊；這是本輪增加可選試招對手與改善快捷欄提示的依據。

本機整合從換裝版 `0671bd7` 接續。在六區冒險領取戰利品時分別結算 Base 與 Job 經驗，戰後可花素質點、學職業技能並指定下一場的技能鍵。舊角色保留磨坊勝場、區域進度與裝備，首次加入冒險從 Base 1／Job 1 起算。驗收以五職空存檔的首勝、養成、重開及復戰為主，另測舊存檔及重複送出。Job 上限與成長速度先用本機調校值，實測結果另列。

P1 已合入 `main` 的 `ed0b738`。第一項 P2 工作從六區遊戲的既有換裝流程開始。玩家打倒石臼甲蟲並領獎後，可在換裝按鈕看到現在與替換武器的 AGI 和普攻間隔。沿用實戰的數值計算及存檔，重開後以已裝備的武器為比較起點。五職均驗證領獎、換裝及重開，並在小螢幕檢查觸控操作。

P2 本機遊戲候選 `229fdfb` 已接入雙經驗、六素質與學技。石臼甲蟲首勝給 Base 100、Job 60，雙等級升至 2，取得 3 點素質與 1 點技能。試調上限為 Base 20、Job 10。大陸目前支援 40 項職業技能中的 35 項；衝鋒、淨化、自由祝福、潛行、煙霧幕待對應遭遇接入。五職首勝養成與重開復戰等九個場景測試已通過。

獨立測試員在早期候選 `1860723` 以可見 Chrome 完成野蠻人兩場。AGI 從 1 配到 2，換上餘燼破斧後顯示普攻間隔由 1.59 秒降到 1.46 秒，重開後使用碎骨重擊擊敗第二隻甲蟲。該段體驗得 87／100；最終候選已統一技能名稱並增加礦殼甲蟲開閉殼文字。另以 Chrome 原生 IndexedDB 確認舊角色及裝備保留，首次冒險領獎時才寫入兩條經驗。下一個 P2 驗收優先比較五職在前段遭遇的技能選擇、資源提示及兩種流派差異，再驗完整 1–20 級曲線。[V1.0 驗收矩陣](gdd/v1/delivery-and-acceptance.md)

P1 本機可玩版 `c154f35` 已通過獨立玩家評分 **95／100**。入口可選五職，並以鍵鼠與手機觸控操作。野蠻人和聖騎士用互相獨立的存檔，從城門正常步行到河谷岔路後，分別完成指定礦甲戰鬥及護送礦工，重開後保留各自結果。遊戲 606 項回歸通過。依本次交付要求只提供本機，Cloudflare 的先前公開預覽版本為 `b0b1853`。仍須另驗實體手機、長時間效能與正式模型 >98 門檻。早期階段分數及版本依下列歷史紀錄查閱。[流程來源、畫面與獨立玩家評分](qa/p1-six-regions/player-experience.md)

P1 本機試玩版 `98b9cbd` 已從符文港擴建六區可走地形。獨立複算確認至少 **3.5756 km²** 乾地可自同一上岸點步行抵達，保守上界 **4.4564 km²**，符合本輪製作區間。六區新增十二個可步行探索的地點。港區獨立實玩總評 **81／100**，磨坊近樹遮身已通過原角度複驗。全世界美術待逐區實玩評分。優先補灣岸修船場的下水動線、山脊和聖所的中景層次。[可走面積、逐區畫面與獨立實玩紀錄](qa/p1-six-regions/continent-exploration.md)

P1 六區白盒已在本機 `f656116` 整合。獨立 Chrome 在基線 `ed45427` 從港口經霜脊、礦場兩路分別走到聖所並循原路回港，往返約 42 分 50 秒及 32 分 34 秒。新版修正舊船塢灰牆遮路，翠野村現在能離開道路，點牆停靠、繞屋，從兩個出口回到村道。最終候選 `f4fef81` 通過獨立複審及村落 MCP 鍵鼠實玩，整合版以相同程式與 GLB 提供試玩。[實走、修正畫面與證據](qa/p1-six-regions/playtest.md)

舊版面積基線曾只增加 6,944 m² 草地，六區圖面聯集為 1.95 km²，當時仍低於製作下限。精確原作道路時間尚待校準。[同尺度面積與資料限制](qa/p1-six-regions/reference-area.md)

本輪以使用者提供的六區風格圖、大陸拓樸圖及四版發展圖進入 P1。從符文港出發，經西南平原、西北森林，北上霜脊或轉往東側礦場、東南聖所。沿用原版城門、水車與渡口開頭、船塢與礦道兩條路、山城與雙塔。核對可走道路、實機地圖與地區辨識度，再以 MCP 的實際操作和固定版本量測交接。V1–V4 的製作方向及當期範圍見[總設計](gdd/v1/master.md#長期版本路線)與[六區設計](gdd/v1/world.md)。

本機五職入口版本 `ccf1009` 已接上四職的 Tripo／Blender 候選。獨立 QA 在一般入口分別建立聖騎士、刺客、死靈法師、德魯伊，四次均進入城門練習庭並載入對應模型。帳號私庫收錄排在週一。下列模型評分屬指定歷史版本，重評須有同版正式鏡位與動作證據。

P0 白盒以獨立可見 Chrome／MCP 進入 `/world-blockout.html`，W 持續兩秒走過城門，俯瞰可見兩支線再匯合，兩個目的地都能受理。未實走完整兩線。城門橫樑會遮下半身，自動前進時 HUD 缺目的地名稱，列入 P1。走查期間版本從 `ccf1009` 至 `37d8f85`，白盒入口、導航與座標檔一致。更新德魯伊使用已獨審的髮冠／葉肩版本 `19d3b52c` 後，一般入口資產與白盒兩套測試共 27 項通過，`37d8f85` 的本機 Pages 建置通過。新資產未取得整階段達標分數。

## 港外 1–5 級模型審查交接

四職局部造型複審後，一般入口採用獨立評審辨認得出的[聖騎士肩甲](../assets_raw/world/harbor/pilot/shore-quality/paladin-pauldrons/README.md)及[德魯伊髮冠與肩葉](../assets_raw/world/harbor/pilot/shore-quality/druid-silhouette/README.md)。刺客 `9b41d2fa` 帽口側臉、死靈 `1b80f881` 袍襬分色在正式鏡位仍不足，保留各自的 Tripo 基準。這兩次局部採用未取得整階段模型分數。

### 最近一次獨立判定

模型清單 61 列，纜繩的鬆、緊兩態共算一件，合計 60 個評分單位。固定版本 `d7cb16b` 計有 20 件完成獨立評審，已評欄占全套權重 60.74%，203 欄待驗。即使待驗欄位全數滿分，此版最高為 **95.6537/100**。實得總分待驗，模型階段未過 98 分門檻。上一版 `b72209b` 的上限為 95.4075，16 件證據完整。[逐件評分與重算](qa/shore-model-review/README.md)

獨立評審在選用新橋的正常遊戲入口確認舊橋七個圖元全部替換，兩端對位誤差小於 0.000001 m。獨立木橋 `1dd91b99` 為 3,384 三角面、699,620 bytes，橋面與欄杆各 96 分。滑鼠去程與鍵盤返程有前一版同幾何實走紀錄。新磨刀台 98 分，這三件均已納入 `d7cb16b` 核算。

死靈骷髏 `5dd6ae59` 改成踏步出劍，第一次磨坊實戰由 88 升至 89。執行時的跟隨尋路曾在揮擊中把骷髏轉回玩家方向。`a8d0b46` 修正演出面向後，獨立評審用同一對模型實玩，看到召喚物朝荊背獸揮完、造成 52 傷害、撤退後返回。怪物背刺仍會遮住劍尖。[骨架母檔與動作驗證](../assets_raw/world/harbor/pilot/shore-quality/skeleton-action/README.md)

德魯伊荊籽 `5cc0aebf` 的金核在正式鏡位出手與命中時可辨，色塊由 8 升到 9/10，正常鏡位辨識由 18 升到 19/20。技能試演可切換兩版。甲蟲後足母檔 `2051b4e2` 可供繼續加工，正常 Run 急轉時仍有貼地滑動，採用中的 `3a0d7cfe` 維持 92 分。[金核模型](../assets_raw/world/harbor/pilot/shore-quality/wrath-gold-core/README.md) · [甲蟲足部驗證](art_bible/millstone_beetle_rear_weights.md)

近戰試演 `ecf6e44` 在正式磨坊鏡位分別錄下斧弧和聖擊完整起手到收勢，兩段各 33 幀。縮至 72% 的斧弧保留刃尖錨點，玩家的背肩與怪物頭部更清楚，亮弧仍遮住部分斧刃。聖擊劍弧接上怪物腳下的印記。普通磨坊實戰以發布版角色驗到揮斧 135、聖擊 166，瞬間亮刃的畫面取自模型試演。切職時曾短暫只見底色，重開角色後可正常遊玩；原因待查。3 m 極限射程的武器視覺尚待實玩驗證。

模型試演現在能按一次播放五職技能或地面預警，到結束自動回復角色、裝備與姿勢。獨立評審驗過預警出現、消失與手動停止。介面使用 1,100 ms 為解除事件，錄影確認可見結果，未精確量測玩家裝置的顯示時刻或幀率。採用模型 `50ebcf0a` 與 `79f2aa14` 均用主手一完成正式鏡位連播，斧弧 91 分、聖擊 97 分。

其後完成的候選另案取證。刺客靴尖縮到可裝入河灘靴；聖騎士重調護膝、銀甲和後袍；德魯伊加強肩葉及樹皮靴口；磨刀匠將刀背抬高 32°，讓亮刃沿灰色磨石移動。城門、磨坊及渡口已各自匯出，磨坊保留水輪軸並降至 11,446 個三角面。渡口 `04a87c02` 接長河面銜接遠山，甲蟲 `df574446` 將上下翼膜分層。[三個地標與驗證](../assets_raw/world/harbor/pilot/landmark-modules/README.md) · [甲蟲四態與驗證](../assets_raw/world/harbor/pilot/shore-quality/millstone-beetle-surface/README.md)

獨立子代理在本機正常遊戲副本 `d56a812` 操作死靈法師。此副本只換上荊背獸 `8765d71d` 和骷髏 `e835b341`。站定受衝頂時生命 1101 → 741；向後走出警示時生命維持 2181/2181 並顯示「已避開衝頂」。另見骨矛命中 209、骷髏命中 52，以及跟隨、轉彎、撤退返回。本輪是磨坊的候選模型驗證，淺灘五職玩法分數待模型放行後實測。

港外第一切片從符文港走到磨坊，再到河岸救起渡工。模型調校與引擎驗收已恢復；最終模型匯入 Tripo Studio 網頁「我的資產」延至週一。先沿用[專案點數授權](../AGENTS.md#runehaven-模型生成點數授權)核對既有候選，依[模型清單](art_bible/level1-5-model-gate.md)由獨立評審確認完整階段超過 98 分，再接戰鬥、救援、換裝與存檔。五職切片須由獨立子代理以 MCP 實玩達 95 分才可開 PR。[切片順序與評分方式](gdd/shore-first-slice.md)

### 模型試演進度

渡工阿葵的扶梯、換步與求救通過正式相機取證，獨立評分 99；磨刀匠 97，扣在遊戲距離下銀刃和灰石的明暗過近。石臼甲蟲 `4901dc05` 正面半開能看見青色弱點，全閉和復位會再次遮住，動作辨識 10/10。蒙皮足底量測顯示該版兩側中足最低仍高於路面約 55.5 mm。[可重現的足底量測](qa/shore-beetle-footing.md)

在磨坊遊戲鏡位，獨立評審比較舊死靈法師 `e68acace` 與新外袍、開叉杖合體 `e763c9d4`，共 19 張 MCP 影格。霜骨杖從 81 升至 92；青色晶體與骨叉在正常距離可分辨。本體 86，魂燈杖 86，旅裝背心 86，河灘靴 89。新版衣襬和雙肩更接近原畫，袍底金紋過粗和擺動偏硬仍扣分。此批單件得分保留原始版本，整套分數待驗。

換上細金藤紋的 `bf712b57` 後，獨立評審在同一磨坊檢查三個待機鏡位，本體增至 89；骨架、四軌動作與兩把杖保持一致。野蠻人餘燼破斧為 93，德魯伊山梣與萌芽雙杖各 91。德魯伊另試了新版頭部底色，正式鏡位難以分辨，沿用雙杖版 `ea877426`。

野蠻人餘燼破斧 `50ebcf0a` 與德魯伊的山梣枝杖、萌芽長杖 `ea877426` 都可在角色手中試演。野蠻人沿用現有右掌握柄及斧光的取樣頂點；德魯伊兩把杖分別以木叉與外側青黃新葉辨認。試演入口可讓野蠻人搭配背心與靴子核對動作。[餘燼破斧母檔與重建方式](../assets_raw/world/harbor/pilot/shore-quality/barbarian-ember/README.md) · [德魯伊雙杖驗證](../assets_raw/world/harbor/pilot/tripo-heroes/druid/staff-check.json)

可從本機的[模型試演入口與操作說明](../tools/shore-model-stage/README.md)重看候選。每次複驗都要記下畫面顯示的 GLB 雜湊。

| 項目 | 已觀察到的結果 | 待複驗 |
| --- | --- | --- |
| 石臼甲蟲及渡口 | 獨立評審在 Chrome 辨認甲蟲 `4da2432b` 的閉殼、半開、全開青色弱點與復位。渡口 `e7f2cabf` 的左岸曲線與右坡疏林在遊戲距離可辨。 | 對照渡口原畫的植被、岸面與光色，以及纜樁鷺落足位置。 |
| 衣靴與持杖 | 野蠻人跑步 25% 的原鞋尖曾穿出鞋底。新版五職靴經逐幀幾何檢查，477 個鞋尖取樣點均受包覆。德魯伊 `f96751f3` 施法 50% 時右腕與持杖手指有可見折角。 | 複驗新靴在正常遊戲鏡位的鞋尖、鞋底和地面。以修正後的德魯伊母檔重驗握杖。 |
| 渡工與磨刀匠 | 初版在遊戲距離看不清阿葵踩哪一級，也難辨刀刃移過石面。新版阿葵 `29e3271b` 在動作 45% 時雙靴踩第四級、兩手扶第三級。磨刀匠 `25c449c3` 的寬鋼刀沿石面移動 22 公分。[GLB 重匯量測與近拍](qa/shore-npc-contacts/README.md) | 以新版 GLB 同鏡重拍握梯、換步、踩穩與刀刃接觸，再登記獨立評分。 |
| 技能與穿戴 | 技能試演可在同一幀比較武器握點、既有事件的出手位置與技能末端。聖騎士採新版晨光權槌 `d820772b`。 | 五職分別檢查遊戲距離下的出手與命中，校正試演與正式事件須分開取證。 |

其後整合三件修正。德魯伊 `290e02c9` 在相同施法幀閉握杖柄，杖冠避開正臉，保留原骨架和四段動作時序。[握杖前後對照](../assets_raw/world/harbor/pilot/tripo-heroes/druid/grip-action-comparison.png) 死靈法師 `e68acace` 已修腰帶、領肩及後襬，三視比對的正面和背面改善，側面稍退。渡口 `beec7b61` 補上暖色土路、岸花及短段水光，獨立審查看過新版同鏡位並列圖。三件的離屏圖證都要和可見 Chrome 實玩分別記錄。

獨立評審已在隔離的有頭 Chrome 透過 Playwright MCP 拍到 43 個正式相機影格，涵蓋阿葵扶梯、磨刀、五職靴、橋頭、水輪、翻梯與生物姿勢。舊組合 `6f61961` 的五職與甲蟲已確認的扣分，使整包最高只能達到 97.5125/100。[逐項扣分與重播說明](qa/shore-model-replay/README.md)

測試分支現有新斧 `e6d27d2c`、依武器刃部對齊的斧弧與聖擊，以及薄翼甲蟲 `6ae4dc08`。新甲蟲已有閉殼、半開、全開、復位及跑步受擊的正式相機影格。六類逐件評分完成、加權原始分數嚴格超過 98 後，才進入石臼甲蟲與淺灘救援的玩法實作。[甲蟲四階段新舊同鏡對照](qa/shore-creatures/beetle-wing-comparison.jpg)

# 五職磨坊 Cloudflare Pages 交付

第一版以五職磨坊試玩為基線。PR 跑既有 CI 與 Pages 建置。合併到 `main` 後，Linux、Windows 和資料重現檢查全數通過，才將同次 CI 建置產物交給 Cloudflare Pages。部署前核對產物版本和目前 `main`。工作流及 Cloudflare 專案設定見 [發布步驟](qa/five-class-pages/README.md)。

# 五職磨坊自動攻擊

五職磨坊自動攻擊已可在[本機試玩入口](http://127.0.0.1:5199/)遊玩。左鍵點荊背獸會追到武器射程並自動出手，WASD 或點地可接手走位，按 `1` 或點技能格施放職業技能。五職在 Chrome 各用兩把主手連續命中，換上 +20 AGI 主手後兩次命中的間隔都縮短，五人各自完成首勝、領獎，重開讀回裝備後各自再打贏一場，達到 200 經驗、2 勝。玩法版本 `905741f`，492 項測試與正式建置通過。[實玩紀錄與畫面](qa/mill-auto-attacks/README.md) · [實作計畫](superpowers/plans/2026-12-04-mill-auto-attacks.md)

# WebGL 2 混合美術管線與正交圖試點

**目前交付為本機試玩。** 磨坊實玩、模型規格與武器穿模抽樣已有結果。120 秒效能驗收待補；已保存的前台樣本為 30.03 FPS，隔離重測時 Chrome 將分頁標記為隱藏。先恢復可見的遊戲分頁再量測。[完整實機紀錄與效能原始資料](qa/tripo-barbarian-game/README.md)

野蠻人已接入試玩分支的 Babylon.js 正式入口。[可編輯母檔](../assets_raw/world/harbor/pilot/barbarian/barbarian-game.blend)及[遊戲 GLB](../public/assets/world/harbor/heroes/barbarian-tripo.glb)保留兩把可換戰斧及 Idle、Run、Action、Hit。匯出後共 11,820 三角面、2 個 PBR 材質、3 張內嵌 1024² 貼圖、3,522,780 bytes；身高 1.951 m。獨立解碼確認跑步時靴底在地面以下 1.2 mm 至地面以上 20.0 mm 之間，揮斧 1 秒。Chrome 讀回同一 GLB，重開後換斧再戰並領獎，畫面顯示等級 2、200 經驗與 2 勝。[規格報告](qa/tripo-barbarian-game/glb-validation.json) · [角色正面](qa/tripo-barbarian-game/final-02-ember.jpg) · [磨坊跑動](qa/tripo-barbarian-game/final-05-mill-run.jpg) · [再戰領獎](qa/tripo-barbarian-game/final-09-claimed.jpg)

2026-12-04，Tripo Studio MCP 野蠻人 HD 2.5 任務 `01a24042-cca9-7207-8fb3-bec70412447f` 已成功，模型 `01a24043-cbe7-77ea-94fd-b734e169f246`。使用核准的前、左、背三圖，單次生成。以 HTTP/2 下載的[原始基底](../assets_raw/world/harbor/incoming/barbarian/tripo_base.glb)為 2,410,396 bytes，SHA-256 `1c2b813fea8c8e76820e326f4b6bf30a32ed9fefbb78f5a78e80b1fabb342610`。

Blender 5.2.2 透過 MCP 已匯入。原始幾何為 19,986 三角面、一個網格與一個已指派材質，內嵌色彩、法線、ORM 三張 2048² 貼圖。在[可編輯副本](../assets_raw/world/harbor/pilot/barbarian/barbarian-base.blend)將正面對齊 −Y，調至約 1.95 m，腳底距 Z=0 小於 1 mm。[Blender 造型對照](qa/tripo-barbarian-base/blender-turnaround.jpg)可見粗壯肩臂、單側肩甲、斜帶和完整空手輪廓，眉眼舊傷與肩甲邊緣的細節較概念圖柔和。荊背獸本輪沿用既有資產。

2026-12-04 使用者核准野蠻人與荊背獸三視圖，授權 Codex 透過 Tripo MCP 使用 Studio 點數各生成一次，禁止自動重試。將交付的原始 GLB 放進 [incoming 交接目錄](../assets_raw/world/harbor/incoming/README.md)。收到基底後才進 Blender 整理與 Babylon 正式相機驗收。建築採模組化製作，武器與技能幾何採低模，動態拖尾與粒子由 Babylon 播放。[製作流程與預算](art_bible/3d_asset_pipeline.md) · [風格模板與兩張核准圖](art_bible/style_and_prompts.md)

# 水車磨坊第三勝與二階荊棘指環（2026-12-04，已完成）

在現有裝備欄接續 [第一區成長規則](gdd/35_first_region_journey.md)。五職領取第三勝後達探索等級 3，可手動把荊棘指環升至二階。升階保留原本的穿戴狀態。戴上二階指環時享有 +10 主屬性，沿用現有 Blender 指環。

桌面 Chrome 在 `2cbf9e20` 沿用同一份五職 QA 名冊。五職各自領完第三勝後為探索等級 3、300 經驗、3 勝，在裝備欄手動升至二階。關閉整個遊戲分頁再重開，五職都讀回已穿戴的二階指環，各自擊敗新的滿血荊背獸並領完第四勝，結算為等級 3、400 經驗、4 勝。兩個驗收分頁共記錄 0 個 Console error。另確認聖騎士卸下指環後升階仍維持未穿戴，手動穿回後再參加第四場。英文切換已檢查第四勝 HUD、二階、加成與滿階提示。[逐職數值與重試紀錄](qa/harbor-briar-band-tier-two/browser-results.json) · [聖騎士未穿戴升階](qa/harbor-briar-band-tier-two/paladin-upgraded-unworn.jpg) · [刺客重開後第四戰](qa/harbor-briar-band-tier-two/assassin-4-first-hit.jpg)

| 職業 | 進場生命（第三戰 → 第四戰） | 技能首擊（第三戰 → 第四戰） |
|---|---:|---:|
| 野蠻人 | 2259 → 2262 | 揮斧 137 → 138 |
| 聖騎士 | 2234 → 2237 | 聖擊 168 → 170 |
| 刺客 | 2209 → 2211 | 穿刺 137 → 138 |
| 死靈法師 | 2183 → 2185 | 骨矛 213 → 217 |
| 德魯伊 | 2219 → 2220 | 自然之怒 213 → 217 |

實玩同時跨過探索等級 2 → 3 及指環一階 → 二階。Vitest 另外固定等級比對一階、二階和未穿戴，並驗證 V1／V2 遷移、儲存失敗及重試、跨角色寫入保護。正式建置通過，32 個 Vitest 檔案共 466 項通過。瀏覽器驗收沿用前兩勝名冊，未注入寫入故障。

# 五職磨坊首戰與重開再戰（2026-12-04，已完成）

正式 WebGL 入口的五個職業都能走到水車磨坊，挑戰 610 生命的荊背獸。聖騎士可用近身聖擊、刺客可用近身穿刺、德魯伊可從遠處施放自然之怒。三招各自使用 Blender 製作的模型。磨坊共用首勝獎勵、裝備欄和 V2 角色名冊。[玩法規則](gdd/35_first_region_journey.md) · [美術母檔與重建方法](../assets_raw/world/harbor/README.md)

**Chrome 實玩十場。** 五名角色各從正式入口建角，在磨坊首勝後手動領取 100 經驗、升至探索等級 2、換上第二把主手並戴上荊棘指環。關閉遊戲分頁再開，逐一檢查裝備欄，並以同一職業技能攻擊另一隻滿血荊背獸。五人各自領完第二勝獎勵後，再次關頁重開，五個角色都讀回等級 2、累計 200 經驗、2 勝。兩輪遊戲的 Console 錯誤紀錄均為空。實玩使用獨立本機網址的名冊。[逐場讀值與五份存檔](qa/harbor-five-class-mill/browser-results.json) · [聖騎士第二勝](qa/harbor-five-class-mill/paladin-second-victory.jpg)

| 職業 | 重開後主手 | 進場生命（首戰 → 再戰） | 首擊傷害（首戰 → 再戰） |
|---|---|---:|---:|
| 聖騎士 | 晨光權槌 | 2233 → 2234 | 聖擊 166 → 168 |
| 刺客 | 赤紋彎刃 | 2207 → 2209 | 穿刺 135 → 137 |
| 德魯伊 | 萌芽長杖 | 2215 → 2219 | 自然之怒 209 → 213 |
| 野蠻人 | 餘燼破斧 | 2257 → 2259 | 揮斧 135 → 137 |
| 死靈法師 | 魂燈法杖 | 2181 → 2183 | 骨矛 209 → 213 |

主手切換改變持具外觀。荊棘指環為近戰加 STR、施法職業加 INT，沿用探索等級提高生命的規則。同等級穿脫指環的單元測試另外比對技能傷害。建置與型別檢查通過，31 個測試檔共 417 項通過。[聖擊](qa/harbor-five-class-mill/holy-strike.jpg) · [穿刺](qa/harbor-five-class-mill/pierce.jpg) · [自然之怒](qa/harbor-five-class-mill/wrath.jpg)

**刃光修整。** 十場實玩對應 `4a62555`。隨後在 Blender MCP 修正聖擊與穿刺的刃心和外層光帶重疊，修整後的版本為 `27a250b`。兩份 GLB 均由母檔重新匯出並核對雜湊。最終版本建置通過，重跑的 24 項資產與載入測試全數通過。Chrome 以原先的兩名角色重新施放，聖擊造成 168、穿刺造成 137 傷害，並以此版本更新兩張技能截圖。

# 前次工作：磨坊首戰與重開再戰（已完成）

依[工單 4](superpowers/plans/2026-12-03-harbor-blender-assets.md)，讓野蠻人和死靈法師從建角入口出城，對荊背獸使用揮擊或骨矛，能看見並閃避衝頂預警。首勝沿用[第一區規則](gdd/35_first_region_journey.md)的 100 XP 和荊棘指環。實際配戴、關頁重開後，再以同職業、同技能、同種滿血敵人比對實際扣血及進場生命。這次接入首階指環，保留五個角色欄位、外觀裝備與單分頁寫入。數值測試、Blender 來源核對及獨立網址上的 Chrome 實玩分別留證。

**Chrome 實玩結果**　從同一個正式建角入口建立「斧衛」與「骨燈」，兩人各沿路到水車磨坊、擊殺滿血 610 的荊背獸。各自領取首勝 100 經驗、升至探索等級 2，再手動穿戴荊棘指環。關閉整個驗收分頁後重開，兩人的裝備欄仍顯示已裝備，第二勝結算後各為 200 經驗、2 勝。驗收採用同一份建置的獨立本機網址，玩家的原網址保留五個新角色欄。[逐場畫面讀值](qa/harbor-mill-first-battle/browser-results.json) · [斧衛重開後裝備](qa/harbor-mill-first-battle/barbarian-reopened-ring.jpg) · [骨燈重開後裝備](qa/harbor-mill-first-battle/necromancer-reopened-ring.jpg)

| 實玩比較 | 首戰 | 穿戴指環、關頁重開後 |
|---|---:|---:|
| 野蠻人進場生命／揮斧完整命中 | 2257／135 | 2259／137 |
| 死靈法師進場生命／骨矛完整命中 | 2181／209 | 2183／213 |
| 骷髏單次完整命中 | 52 | 53 |

**鏡位與閃避**　初次實打時，沿路直視會讓角色背影擋住近身的荊背獸。現在開戰時鏡頭會平滑移到能分辨雙方的斜側角度，原本已能看清時維持玩家的視角。最後一輪實玩看到金色斧弧接上獸身、青色骨矛飛到目標、橘色預警停在原地。按 A 移出圈後，畫面顯示「已避開衝頂」，玩家維持 2259/2259 生命。[揮斧](qa/harbor-mill-first-battle/cleave.jpg) · [骨矛](qa/harbor-mill-first-battle/bone-spear.jpg) · [地面預警](qa/harbor-mill-first-battle/ground-warning.jpg)

**交付檢查**　Blender MCP 開啟交付母檔，確認 4 個集合、21 個物件；四個 GLB 均經 Babylon 載入測試、檢查節點及掛點。存檔、結算、渲染、鏡頭均經獨立唯讀審查。正式建置成功，31 個測試檔共 398 項通過，Chrome 試玩分頁未記錄 Console error。這段交付兩職的第一區遭遇與首階指環；另外三職的野外戰鬥、延伸至 20 級的正式內容仍待製作。尚未量測幀率或做聽感評分。[Blender 特效預覽](qa/harbor-mill-first-battle/blender-effects.png)

# 前次工作：五職建角、持具與換裝（2026-12-03）

依[城門到渡口的工單 3](superpowers/plans/2026-12-03-harbor-blender-assets.md)，在正式首頁選職業時預覽實際 Blender 角色，取名後進入同一座港口。裝備在手部握點替換，跑動、職業演練、受擊及收招沿用同一個模型。野蠻人與死靈法師須各自換裝、關頁後重開並確認。骷髏隨從與荊背獸使用各自的 Blender 動作。採用原設計指定的版本化 IndexedDB 與分頁寫入鎖。

**工單 3 已完成。** 桌面 Chrome 在獨立本機網址依序建立野蠻人、聖騎士、刺客、德魯伊與死靈法師，五職都能進城。手持物隨選擇即時替換。關閉遊戲分頁後重新開啟，「斧衛」仍拿餘燼破斧，「骨燈」仍拿魂燈法杖。兩位角色分別保存。角色和裝備選單在畫布旁開啟，已實測繁中、英文切換。玩家原網址保留空名冊，可直接開始建角。[正式建角畫面](qa/harbor-characters-20261203/creation.jpg) · [野蠻人重開後](qa/harbor-characters-20261203/barbarian-reopened.jpg) · [死靈法師重開後](qa/harbor-characters-20261203/necromancer-reopened.jpg)

**動作與來源。** 死靈法師帶骷髏走出北門，經木橋到水車磨坊，在路上點選荊背獸接近並演練施法、受擊。Blender MCP 開啟最終五職母檔，確認兩職的兩組裝備均掛在右手。曾在跑步中段發現鞋底入地約 3.6 cm，已修正腳踝；獨立檢查最終兩職 GLB，以 60 Hz 取樣跑步週期，鞋底最低仍高於地面。抽查兩職的五個出招影格，兩套裝備與頭、軀幹均無網格相交。[五職部件與母檔](../assets_raw/world/harbor/README.md) · [背面職業輪廓](qa/harbor-characters-20261203/rear-lineup.png) · [替換武器出招](qa/harbor-characters-20261203/weapon-actions.png) · [磨坊路上的隨從與荊背獸](qa/harbor-characters-20261203/mill-road.jpg)

**存檔與驗證。** Chrome 在空名冊和有存角時都確認第二分頁僅顯示返回提示與重新連線。原分頁仍開著時無法接手，原分頁關閉後可按「重新連線」，讀回最近保存的角色與裝備。從磨坊前往全境白盒、由另一分頁接手、再按上一頁，原頁同樣回到唯讀提示。建置成功，最終 27 個測試檔共 378 項通過，試玩未記錄 Console error。尚未量測幀率。工單 4 接續打怪、發獎、升級、換裝後重開再戰的數值驗證。[第二分頁提示](qa/harbor-characters-20261203/second-tab.jpg)

# 前次工作：由城門經堤道和磨坊走到渡口（2026-12-03）

玩家接受練習庭畫面並要求進入下一步。依[城門到渡口製作計畫的工單 2](superpowers/plans/2026-12-03-harbor-blender-assets.md)，延伸既有 WebGL 正式入口及同一位旅人。從練習庭開口連續步行出城，在水車前轉向渡口，再回望城門。去回兩趟都應能點地、點樹幹和沿欄杆斜走。兩條通往聖所的全程白盒另作尺度試走；可辨路的首段使用已確認的美術風格。現有來源缺 3.3.5a 可通行地形，道路時間與面積的原作比例仍待量測。

**首段試走已完成。** 桌面 Chrome 從出生點點地穿過雙塔，上木橋即可在路中央的樹右側看見水車。點橋欄後按住 W＋D 沿欄前進，點樹幹走到近側，持續按 W 可繞過樹。出橋後沿水車右側的土路前進，渡船與岸燈標示終點。從渡口轉身，經磨坊彎道看見城門尖塔，再穿門回到練習庭。同一趟沒有換場景，Console 沒有記錄錯誤。實機截圖：[堤道上的水車](qa/harbor-route-20261203/causeway.jpg)、[沿橋欄前進](qa/harbor-route-20261203/rail.jpg)、[點樹幹](qa/harbor-route-20261203/tree.jpg)、[磨坊](qa/harbor-route-20261203/mill.jpg)、[渡船](qa/harbor-route-20261203/ferry.jpg)、[回程城門](qa/harbor-route-20261203/return-gate.jpg)。

**全程尺度。** 首頁右下角可開啟[全境路線白盒](../world-blockout.html)。從城門經舊船塢或迴音礦道，再經山城到山脊聖所，兩條中心線分別長 2,484.56 m 與 2,538.48 m。按 3.65 m/s 推算單程純移動為 11 分 21 秒與 11 分 35 秒。測試使用遊戲的 120 Hz 步進，在兩線各完成往返。這一版兩線可走路廊合計約 62,104 m²（0.5 m 格點中心估算，保守範圍 59,439–64,718 m²）。可用 `python tools/asset_pipeline/build_harbor_world_blockout.py --measure-area` 重算。完整地形精修仍待取得原作可通行資料並比對；接下來的美術工單是五職建角輪廓與可替換裝備。[全境俯視圖](qa/harbor-route-20261203/world-blockout-map.jpg)

**操作回歸。** 相機視線會檢查城門、橋欄、樹與水車的實際網格。遇到過近的遮擋物時保留取景空間，水車轉動會重新檢查。塔間側看時鏡頭沿道路上方抬起；矮牆的遮擋另外檢查角色從頭到靴的輪廓。Vitest 25 個檔案、354 項通過，包含狹窄城門的左右側視、樹幹點選與沿邊移動、近距離遮擋恢復，以及兩條白盒路線各自往返。[城門側視](qa/harbor-route-20261203/gate-side.jpg)、[樹旁側視](qa/harbor-route-20261203/tree-side.jpg)、[磨坊水車](qa/harbor-route-20261203/wheel.jpg)

# 前次工作：練習庭畫面精修（2026-12-03）

已在 WebGL 正式入口精修旅人、木人與港口。Blender 母檔保留了旅人的臉部、兜帽布褶與繡邊；石材、布料、木頭及潮水已帶入色彩和法線貼圖。背景加入燈塔、帆船、遠島與晨雲。木人保留原圖集及樞紐。見[四份母檔與重建方法](../assets_raw/world/harbor/README.md)。

在桌面 Chrome 從同一個出生點拍攝[舊版](qa/harbor-polish-20261203/before.jpg)與[新版](qa/harbor-polish-20261203/after.jpg)。新版降低了鏡位以露出天際線，旅人接近左右邊緣時鏡頭會橫移。實際選取木人、點石板橫越庭院、點右側岸牆走到牆邊，再用鍵盤走至[前排右角](qa/harbor-polish-20261203/front-corner.jpg)和左角，兩端均可見角色全身。Console 未記錄錯誤。建置通過，Vitest 22 個檔案共 334 項通過，涵蓋貼圖內嵌與四種畫面比例的全身邊界。此次未量測幀率。

# 前次工作：符文港木人接入 WebGL（2026-12-03）

依城門至渡口計畫執行第一件資產。交付正式入口中的 Blender 木人、可行走地面和旅行者，用實際遊戲相機驗收靶面選取與地面移動。另以自動化測試核對每種入場資產的母檔、GLB 節點與引用。

**完成。** Blender 5.2.2 LTS 從母檔重新匯出木人，原創庭院和旅行者各保留可編輯母檔。Blender MCP 實際讀回靶面、掛點與 1024² 貼圖；測試比對了遊戲 GLB 內嵌 PNG 與來源雜湊。桌面 Chrome 在正式首頁完成繁中／英文切換、選木人、點另一側石板、點後牆、鍵盤移動和進入舊版研究場。試玩發現低幀率拖慢移動，已改用經過時間與 120 Hz 碰撞步進。相同落點複驗從下達點擊到觀測停步約 3.7 秒，含 UI 工具延遲。Chrome 未記錄錯誤。建置通過，Vitest 21 個檔案共 328 項通過，涵蓋 5 與 60 FPS 下相同位移；顯示效能與人工聽感尚未量測。遊戲版本製作紀錄見[來源與匯出方法](../assets_raw/world/harbor/README.md)。

Chrome 實機截圖：[選取木人](qa/harbor-webgl-20261203/selected.jpg)、[繞過木人到達](qa/harbor-webgl-20261203/crossed-yard.jpg)、[點牆後走到內側](qa/harbor-webgl-20261203/wall.jpg)。

下一段為符文港城門、堤道、磨坊水車與渡口的連續路線。首版 1–20 級的代表道路與可達面積仍待參照地形量測；指定遊戲來源目錄中尚未找到可供量測的 3.3.5a 地形或導航網格。練習庭目前只驗證資產接入與操控，五職戰鬥及存檔成長在新版 WebGL 中仍待接入。

# 前次工作：瀏覽器 3D 世界首版設計（2026-12-03）

補充要求已寫入設計稿：從白盒開始，全部可見場景元件、角色與配件都須經 Blender 構建並可回溯到母檔。可先產圖再建模、修飾，也可重用 D:\mmo-asset-pipeline 的合適資產或在其工作區委派獨立製作。已盤點首段候選，遊戲端相容性在接入後另驗。

玩家要求改以 Blender MCP 重製場景、角色與技能特效，轉離 Unreal，以主城出發至 Base 20 的《魔獸世界》式旅程為地圖尺度。依採用建議的授權，設計選擇共同主線、中段分流、TypeScript＋Babylon.js 的 WebGL 2 入口。規模量測方法、五職範圍、視效與操作驗收已集中在[世界設計稿](superpowers/specs/2026-12-03-web-world-1-to-20-design.md)。[城門至渡口的 Blender 製作計畫](superpowers/plans/2026-12-03-harbor-blender-assets.md)列出首段的製作與接入順序。實機 Blender 已唯讀辨認環境、劍盾與訓練木人三份母檔的元件；本次尚未匯入新遊戲。

# 前次工作：滑鼠與鍵盤碰到場景障礙物（2026-12-03）

依玩家試玩回饋，點到障礙物時尋找可抵達的鄰近地面，找到完整路徑後才替換目前路線。WASD 在探索與戰鬥中優先維持原方向，前方不通時嘗試沿邊移動並保留碰撞檢查。

Unreal 編譯通過。ForestEdge 原生測試 `Runehaven.Forest.MouseControls` 與 `Runehaven.Forest.KeyboardObstacle` 在同一個遊戲程序連續通過，報告位於 `.local/movement/20261203-185037/index.json`。滑鼠驗證靜止與移動中點柱子、無效點擊保留路線及繞樹抵達；鍵盤驗證探索與戰鬥持續按 W 繞過阻擋物。可見試玩視窗已重開在森林自由訓練，玩家主觀手感待試玩。

# 前次工作：試玩介面與繁體中文（2026-12-03）

玩家截圖顯示暫停、訓練設定與兩種練習面板同時佔據場景。訓練預設收合面板，每次只展開一項。暫停時提供繼續操作，戰鬥、營地與建角均提供介面顯示切換。以遊戲內實際點擊和快捷鍵驗證語言切換、中央視野、恢復遊戲與點擊地面。

Unreal 編譯通過。原生測試 `Runehaven.Scene.HudPanels` 已驗證面板互斥、收合後放行中央點擊、暫停與恢復及中英切換。已從遊戲截圖確認繁體中文字形可見。測試報告位於 `.local/hud-review/20261203-174612/index.json`，五張截圖位於 `unreal/Runehaven/Saved/Automation/HudPanels/5F36F1A24C6AD65B92A918A6031913E7/`。部分舊訓練數值描述仍有英文。

# 前次工作：首版第一區建角、成長與重開驗證（2026-12-03）

目標：從 Forest 正式入口建立五職角色，野蠻人與死靈法師各自在第一區取得擊殺收益、升級及換裝。關閉遊戲後以同一角色重進，再打一場並比對實際戰鬥數值。

依據：使用者已同意[五職業首版規劃](gdd/34_first_release.md)。此次實作與驗收集中於上述玩家流程。開發基準為 `addef2d76fdfd7f60a1763b43c02633829a8702d`，保留舊訓練模式與既有存檔。

順序：建角與持久角色 → 第一區敵人與戰鬥結算 → 領獎與裝備 → 分別重新啟動兩個職業 → 比對第二場的實戰效果。獨立存檔測試涵蓋重送與錯誤恢復；場景與重開證據另列。

實作：五職正式入口與 Greenreach 首個遭遇已接入 ForestEdge，採各職獨立角色槽、擊殺後原子寫入獎勵及營地穿戴。規則與操作見[第一區規格](gdd/35_first_region_journey.md)。已修正其他遊戲程序同時保存時的勝場重試，儲存與場景來源獨立覆核接受。Web 測試 315／315、TypeScript／Vite 建置通過；Unreal 的驗收使用兩個程序與同一份獨立測試存檔。

里程碑驗收 PASS。五槽在第二個獨立遊戲程序全部恢復。野蠻人劈砍 134→136，死靈法師骨矛 208→212，兩職各累積兩次實戰勝利。[驗收報告、存檔與遊戲截圖](qa/first-region-20261203/README.md)。

# Previous Task: GDD33 五職業第一版（2026-10-29）

Objective: 五職業各8技能、普攻／解控，接既有Forest入口、合法配點與凍結摘要。
Plan: 本片來源、確定性測試、背景MCP實戰與獨立審查已完成；本機版本封存。
Context: base2784e7b，專屬five-classes-v1；XP/獎勵/保存/串流/遠端發布排除。
Handoff: TS315/19、tsc/Vite、476profile/51combat、原生25+Feedback7、場景回歸4、bridge6 PASS。五職業7場與legacy growth1場自然終局；修復regen摘要缺口後新刺客回合1000-100+100=1000。獨立source/runtime ACCEPT，背景會話已close/audit且owned程序與listener清理。完整證據、啟動入口與NOT_RUN邊界見docs/qa/five-classes-v1-20261029/README.md。主控持有最終來源；native writer凍結保留dirty交接。未使用managed native樹archive被pinned/workspace保護拒絕，不繞過。

# Previous Task: GDD32 成長研究（2026-10-28）

## 最終進度

- [x] 功能與資料：合法Base10/15/20、Job10、兩職業六素質、版本化核發、草稿拒絕/取消/套用與摘要。XP/獎勵/保存/串流排除。
- [x] Web277、橋接6、原生既有20＋新增成長PauseOwnership場景1項成功，正常UBT綁定。
- [x] host背景安全MCP session-mWLB8x五場自然結算；三層對照、preview=issued=summary、history immutable、cast timing與paid costs通過；legacy M20/10開局回歸。
- [x] stop/audit/close及launcher exit0，ownedProcessesGone/listenerGone，audit36/matches0/skipped0。
- [x] 最終獨立source/runtime審查ACCEPT、無阻擋性問題；delivery-manifest逐檔來源/證據/兩DLL雜湊封存。

完整結果與已知Bridge Escape/F8限制見docs/qa/growth-study-20261028/README.md；自然OS/音訊/FPS不冒稱通過。下方是恢復與故障處理歷史，HELD不代表最終狀態。

**RESUMED：2026-10-28 使用者已明確要求「恢復」。** 重開機後host唯讀Git確認基準未變、diff check通過；MCP讀回source/DLL binding PASS，無殘留lock或18943 listener。以下保留重開機前交接紀錄。
已關閉本次背景安全MCP與其擁有的UE程序；不要自動重啟。確定性測試通過，runtime尚未全驗。session-iKHH35已證取消/超預算降級拒絕/職業與對手取消/F3 modal拒絕；Escape被UE Editor StopPlaySession攔截而結束PIE，cleanup PASS，非產品pause測試。session-oLuI4X已證Base10套用開局、戰中G拒絕、實際AI攻擊畫面；首局冷資源停頓觸發遊戲pause後以Enter恢復。F8有Editor eject衝突，不能當Finish。待自然終局事件、15/20與跨階/同成本對照、最終獨審與manifest。原始回應與receipts見.local/growth/runtime-{editor-results,duel-paused}.json；後續先確認無殘留/綁定/來源，不盲重跑。

## Objective / Plan / Context / Handoff

使用者已明確允許正式host背景MCP launcher及本工作樹Unreal子程序，包含引擎正常初始化缺少的HKCU MachineId；不手動讀寫登錄/ACL/owner/safe.directory、不搶焦點、不加串流。現在按同一安全MCP生命週期繼續驗收，舊HELD紀錄保留為歷史。

重開機後恢復結果：ENVIRONMENT_FAILURE / runtime HELD。session-vTLJbm未到橋接即退出；加入僅退出碼/固定reason診斷後session-F7U756證實EDITOR_EXITED code0。Saved/Crashes/_0000收據為SecondsSinceStart0、null access violation。獨立review以實際Core.dll PE exports/.pdata與引擎來源定位GetMachineId → SetStoredValue失敗 → GWarn Logf早期崩潰；不是Growth或UTS已證因果。兩會話均ownedProcessesGone/listenerGone，最新audit16 files、matches0、skipped0。未讀registry值、未改ACL/owner/safe.directory；Windows事件讀取被拒後停止。下一步需要正式host背景MCP runtime授權，現有host例外僅Git唯讀/UBT；不擅自擴張。診斷與入口見qa/growth-study-20261028/README.md，版本清單delivery-manifest.json。

本機開發、測試與背景MCP驗收，不搶焦點；XP/獎勵/保存不接。計畫見gdd/32_growth_study.md。基準688f6c138335b81eac884e051a58bc7fa9beb0e9，專屬Codex worktree，host唯讀Git核對乾淨且身分jacks。遠端交付未授權。
- [x] 低等級YAML/匯入資料/SHA核對；橋接PR21合併；計畫獨審ACCEPT。
- [x] MCP Web baseline 242/242、安全橋接契約 6/6。
- [x] 使用者已允許本工作樹 host 背景 UBT 建置及正常日誌輪替；Trace 權限前置已通過。
- [x] 原生 baseline 完整 project build 成功且產生兩 DLL 綁定；foreign-plugin 快取缺口已修復，單一快取有保全。
- [x] TS 成長核發、來源內容 digest、35 項新增測試與 Web build 通過；獨立333案例已匯出。
- [x] 原生11檔已套用並編譯成功；預審兩P2已修，後續修正一處SharedRef編譯用法。
- [x] 原生20項通過（Growth3、Rules12、Stats5）；Rules首次2項因combat oracle仍是LFS pointer而失敗，按固定SHA展開後v3補驗通過。保留初次失敗與不存在的Attack selector紀錄。Web最終277/277、橋接6/6通過。
- [ ] 背景MCP runtime：DDC已確認工作樹Writable，資料展開後已正常UBT更新綁定；全新session初始化中。
- [x] Pixel Streaming 明確排除，不修改串流插件/配置/程序；交付提供版本、啟動入口與驗收。
- [x] 版本化核發、編輯器、對照與負例已實作；原生與實際操作驗收仍待結果。
- [ ] 背景MCP實戰證據及獨立審查。

---

# Current Task: Unreal MCP 安全橋接與法師對練示範（2026-10-28）

## 本輪交付：可重複安全橋接

使用者已授權本片 push／PR／合併 main／保全後清理 worktree；最新偏好為背景開發與驗收、不啟動前景，既有遊戲視窗保持原狀。本輪沿用此 session 專屬 worktree，將固定路徑與單次檔名改成可攜設定、每次隔離證據與完整生命週期；以固定 0.5.30 插件及最小安全修正交付。需完成獨立安全審查、兩次新會話、認證／政策拒絕、實際對練與截圖、清理核對、同 head CI、遠端還原及正常 squash merge。正式獎勵與保存排除。

- [x] 可攜路徑、runtime lock／完整 tree digest、145 檔插件 provenance、每會話臨時 token 與獨立證據、取消／可重入清理已實作，獨立安全 pre-runtime ACCEPT。
- [x] foreign-plugin UBT SUCCESS／source-DLL binding；Web242、tools77、Web build PASS；runtime body-parser 2.4.0 修補後 audit 0 漏洞。
- [x] missing token 不監聽；兩次全新背景 MCP session 完成 auth／policy／play／法師對練／圖片／正常 exit0，末次掃描 38 與 36 檔、matches0／skipped0。foreign port 拒絕接管、啟動途中 cancel／close 及原遊戲 PID55016 保留均 PASS。詳[本片 QA](qa/unreal-mcp-secure-20261028/README.md)。
- [ ] 精確候選獨立最終審查、三項遠端 CI、完整獨立 Git/LFS 還原、正常 PR 合併與 readback、證據備份後清理。最終交付收據在 `.local/unreal-mcp-delivery-20261028`，提交時 checkbox 不冒稱遠端完成。

本片保持原遊戲與前景視窗；自然 OS 輸入、人耳、FPS 未驗，與背景 MCP 分列。新的任務入口／工具使用方式見 `tools/unreal-mcp/README.md`。以下為前輪單次演示的歷史進度，通用化缺口已由本輪補齊。

## Objective / Plan / Context

使用者要求安全接通 Unreal MCP，驗證連線後以 MCP 實際示範一場法師對練並逐步說明；不接正式獎勵與保存。獨立 worktree 以 `0390d70dfe47a112bd68148d96e14fc4b5ce5dd6` 為基準，保留共享工作區及原遊戲程序。原插件 0.5.30 是 Editor module，現有 standalone 視窗不能視為已連線；需 Editor PIE。

- [x] 原 MCP runtime_report 60 秒逾時；工具清單不等於 bridge 連線。
- [x] 專屬 worktree 建立並同步主工作區非秘密設定；橋接、啟動器與 PCG 連結修正已獨立安全來源審查。
- [x] 採用既有插件：單一 loopback 埠、臨時授權、缺授權不監聽，允許的操作與參數限於本次 PIE 演示；同使用者惡意程序不在防護保證內。
- [x] UE 5.8 插件建置成功；實測未握手、缺／錯授權、Python／反射／subAction／多餘欄位及未開始時輸入均拒絕。MCP play、遊戲輸入和截圖成功。
- [x] Mixed A 對 Aggressive Classic 實玩一局：36.89 秒落敗，傷害 0，打斷成功 1／空打 1，資源消耗 460／回復 400。截圖及隔離日誌位於 `.local/`。
- [ ] 此啟動器目前綁定本次 worktree 和證據檔名，仍須改成可重複使用、完成適用 CI／交付流程，不能當作已合併的通用橋接；保留 worktree 與證據。

## Handoff Note

第二次啟動先遇到 Editor 初始化競態，保留原日誌，等 Editor startup marker 後認證通過。PIE 背景節流為 3 FPS，觸發遊戲 250ms stall 保護；僅本次 Editor 用命令列覆寫背景節流後正常對練，未更改遊戲保護門檻。最終 token audit 35 files／matches 0／skipped 0，session close listenerGone；非整機全域秘密掃描。MCP 測試會話已關閉，原 standalone 遊戲保留。未執行人耳／FPS 與 CI、未建 PR／合併；不接正式獎勵保存。

---

# Previous Task: 法師戰術對練入口與戰後復盤（2026-10-27）

## Objective / Plan / Context

使用者接受建議，依[GDD31](gdd/31_mage_practice_and_recap.md)實作玩家可選混合A/B與法師對手五策略、合法手動對練、關鍵事件復盤與同設定重開。獨立worktree／單一PR／背景真實UE無前景；獨立審查、CI及完整還原後合併並保全清理。正式獎勵保存、XP、裝備卡片與戰鬥公式不接。

- [x] PR19合併後main `2bc245084bcc2ef8dde0560a49ac2f61f730d084`；新建`D:\agyGame\.worktrees\mage-training-20261027`／`codex/mage-training-20261027`，共享既有修改與依賴保留，非秘密repo config同步hash一致。
- [x] 未改DLL regression02原生47項基線PASS；獨立規格預審ACCEPT。regression01為較窄selector，獨立保留不當完整基線。
- [x] 採用既有RuleBook／混合資料／SetAI／Feedback，完成戰前入口與被動復盤；build06成功、regression06原生50/50、Web242／tools71／Web build PASS。
- [x] background02背景GPU完成10設定、手動對練／兩局復盤／同設定重開及StatComparison回歸2/2；background03舊Feedback回歸1/1。來源／DLL／事件／截圖綁定見本片QA。
- [ ] 精確候選獨立審查、三CI／完整還原與審查、正常合併main／CI核對、完整備份後非force清理。

## Handoff Note

主控唯一writer；獨立唯讀architecture reviewer審規格、來源及runtime，必要安全reviewer審還原／清理。外部證據`.local/mage-training-delivery-20261027`；本片[QA](qa/unreal-mage-practice-20261027/README.md)與delivery-binding.json固定來源／原始事件／畫面。最終DLL `F5D136B02C436E1CA25F50B0E5CFA5D7182E995A93EB384A54DA1AF8FABC260B`。保留所有編譯／fixture失敗與auto-review重審紀錄。manual原因、敵方可見打斷、摘要設定guard已修；config9手動實玩burstMain0／unfilled1照實保留。背景Node MCP／RenderOffScreen與自然OS／人耳／FPS分列NOT_RUN；合併後外部delivery-final.json記錄實際PR／main／CI與清理，下方checkbox只代表歷史提交時狀態。

---

# Previous Task: 法師混合配點策略對照（2026-10-27）

## Objective / Plan / Context

依使用者本次要求及[GDD30](gdd/30_mage_strategy_comparison.md)，實作可選法師策略，比較打斷資源保留、回復時機與burst後續施法。獨立worktree／單一PR、背景真實UE無前景；獨立審查、同head CI、完整還原後合併並保全清理。正式獎勵保存與戰鬥公式不接。

- [x] PR18已合併；fresh origin/main `1ecd1c697c926b2e607258caea89c24f7112329c`，建立`D:\agyGame\.worktrees\mage-strategy-20261027`／`codex/mage-strategy-20261027`，共享修改與依賴保留。
- [x] 原生未改基線45項／規格獨立預審ACCEPT；沿用既有配置、RuleBook／Classic Brain／Training與分析器，非秘密MCP設定同步hash一致。
- [x] 可選策略與原生邊界／合法行動測試：build07、regression03原生47項、Web242、tools71及Web build PASS；來源P1 metadata／P2停步guard獨立複審閉合。
- [x] matrix02：360局＋360次137ms重播、72歷史control八欄相同／72設定288配對報告PASS。followup擊殺46但死亡20（control36／12），reserve空打斷0但死亡28，保留退步不調預設；詳[QA](qa/unreal-mage-strategy-20261027/README.md)。
- [x] background02背景GPU兩混合配置8操作階段、實際資源／core／trace及8張PNG通過；background03既有MageTiming／StatComparison／Exercises三回歸PASS，無前景。
- [ ] 獨立完整來源／runtime／固定候選審查。
- [ ] 同head三CI／完整獨立還原與審查、正常合併／main核對，完整備份後非force清理。

## Handoff Note

主控唯一writer，獨立唯讀architecture reviewer審設計／來源／報告／runtime；安全reviewer審清理與還原。五策略中control為不傳策略的舊Classic，單因子與combined分開，預設產品行為不變。外部證據`.local/mage-strategy-delivery-20261027`；最終DLL `CC90BA119E18CA4C177E979BDEE230CB678A0EB62DDB9534F7E3BAF760267309`。GPU01第二配點fixture過去時間失敗與build06舊matrix鎖DLL失敗均保留；matrix01停止，不作PASS，最終matrix02另跑。fixture透過同SetAI開player策略，HUD的enemy AI toggle非新策略selector。PR18最終收據見`.local/mage-window-delivery-20261027/delivery-final.json`；下方checkbox為歷史提交時狀態。

---

# Previous Task: 法師混合配點時機與資源平衡診斷（2026-10-27）

## Objective / Plan / Context

依使用者本次要求及[GDD29](gdd/29_mage_timing_balance.md)，驗證法師混合配點的擊殺／反擊窗口、資源管理與回復／打斷時機。一個隔離worktree、一片一PR，背景真實UE無前景；獨立審查與CI後正常合併並保全／清理。正式獎勵保存、XP與裝備卡片不接。

- [x] PR17已合併，fresh origin/main `5fc71c96ab3c16923edda8d82dceff0d7674a4b3`；新worktree `D:\agyGame\.worktrees\mage-window-balance-20261027`，分支`codex/mage-window-balance-20261027`。共享既有修改、依賴及其他worktree保留。
- [x] 未改原生baseline 44項成功、獨立規格與修正版來源審查ACCEPT；最終build03／regression02原生45項、Web242、tools66及Web build PASS。
- [x] matrix01：108局有probe／108次無probe重播及歷史九欄完全相同；36 contexts／72配對、914反制窗、資源／窗口／時機報告PASS。詳[QA](qa/unreal-mage-timing-20261027/README.md)；規則與AI策略未調整。
- [x] background02真實Apply／施法／回復／打斷兩混合配點、八PNG及18邊界情境獨立ACCEPT；background03既有StatComparison／Exercises兩場景PASS。Node MCP／RenderOffScreen，不啟動前景。
- [ ] 精確head三CI／完整獨立還原、正常PR合併main／CI核對，保全後非force清理。

## Handoff Note

主控唯一writer、獨立唯讀architecture reviewer。使用既有RuleBook／Training／probe／分析器，沒有證實缺陷不調公式／AI。外部證據`.local/mage-window-delivery-20261027`，沿用明確批准的獨立還原clone。背景Node MCP／RenderOffScreen與自然OS／人耳／FPS分列。PR17已完成合併與清理，舊checkbox只記提交時狀態，最終收據見`.local/equal-cost-balance-delivery-20261027/delivery-final.json`。

---

# Previous Task: 自訂六素質同成本比較與戰鬥平衡驗證（2026-10-27）

## Objective / Plan / Context

使用者要求本片依序完成：獨立worktree／單一PR、背景真實UE（無前景）、獨立審查與CI後合併main並清理。本片依[GDD28](gdd/28_custom_equal_cost_balance.md)，增加編輯器Pin A及同成本差異，固定360局矩陣驗證原有規則護欄，正式獎勵與保存先不接。

- [x] PR16已MERGED，fresh main `6236b38db436a7b201382179088d60928ace1827`；新worktree `D:\agyGame\.worktrees\equal-cost-balance-20261027`，分支`codex/equal-cost-balance-20261027`。共享既有修改與舊worktree保留。
- [x] 未改原生基線42項、規格及修正版來源獨立審查ACCEPT；Pin A／精確成本標籤與核發差；build03、原生44／Web242／tools61／Web build PASS。
- [x] Node MCP背景GPU StatComparison及既有CustomStats回歸PASS，雙職業10張比較／實戰圖、四次核發→消耗／施法／傷害核對；獨立限定QA ACCEPT，沒有前景啟動。完整360局＋360次重播、72 contexts／288配對、原始事件重算與63項來源綁定PASS；詳[QA](qa/unreal-custom-balance-20261027/README.md)。不宣稱全流派等強或人類PvP平衡。
- [ ] 完整矩陣／精確候選獨立審查。
- [ ] 同head三CI／完整遠端還原／正常合併及main核對；證據保全後非force清理本片worktree。

## Handoff Note

主控唯一writer，獨立唯讀architecture reviewer作規格／來源／runtime與交付審查。現有RuleBook／StatDraft／Training／Comparison為唯一規則來源，矩陣另版且不改舊396契約。固定Classic，描述有限條件配對差，不宣稱全域平衡或人類勝率。背景使用Node MCP／RenderOffScreen，不重啟Unreal bridge或全域設定。外部證據`.local/equal-cost-balance-delivery-20261027`，既有明確核准還原clone續用前核對乾淨和獨立cache。舊PR16的最終合併／清理收據已在`.local/custom-stats-delivery-20261027`，下方歷史checkbox是提交當時狀態，不是目前遠端狀態。

---

# Previous Task: Free 對練自訂六素質配點（2026-10-27）

## Objective / Plan / Context

使用者要求下一片規劃並實作，一片一PR、獨立worktree、背景真實驗收、獨立審查／CI後合併main並清理本片worktree。依[GDD27](gdd/27_custom_stat_allocation.md)，以既有RuleBook核發玩家自訂六素質，接入Free對練；固定Base20／Job10，不接正式獎勵保存、升級XP或裝備卡片。

- [x] PR15已MERGED；fresh origin/main為 `a9d7a910ba18d75c1324be157fa4c09e1bf7f571`。新專屬worktree `D:\agyGame\.worktrees\custom-stats-20261027`，分支 `codex/custom-stats-20261027`，初始乾淨。主區AGENTS.md、交接.html、共享依賴及舊worktree保留。
- [x] 基線原生build及38/38測試PASS，規格獨立預審ACCEPT；四項追蹤專案配置與前一有效引擎worktree相同。共享main尚無UE檔案，第一次比對缺檔原樣保留。
- [x] 自訂draft／Apply／Cancel與同issued實戰接合；build02成功，42原生／Web242／tools52／Web build PASS。MCP背景GPU CustomStats、BuildSelection、Exercises、Feedback各1 Success及exit0，零test warnings／failed／notRun。四攻擊及摘要帳另核對PASS，來源及新片runtime獨立ACCEPT，完整精確版本交付待封存核對。
- [ ] 精確head三CI／完整獨立還原與核對、正常PR合併main／版本及CI讀回；保全證據後清理本片worktree。

## Handoff Note

主控唯一writer，獨立唯讀reviewer負責設計／來源／QA及交付sign-off。沿用已驗Node MCP背景native啟動與task-local可寫DDC；不啟動前景、不宣稱OS自然鍵鼠／人耳／FPS。本輪未新增Unreal MCP連線主張，也不繞過既有全域config內容讀取拒絕；沿用已載入工具、追蹤專案Config及引擎路徑。完整還原沿用明確核准clone；本片外部證據根目錄 `D:\agyGame\.local\custom-stats-delivery-20261027` 在worktree外，合併及保全後只清理這次新建worktree。採safe-repo-cleanup固定路徑盤點／保全／非force清理；其他舊工作保留。

---

# Previous Task: 戰後戰術摘要與配點回饋（2026-10-26）

## Objective / Plan / Context

使用者要求「執行切片」，執行 [GDD26](gdd/26_post_duel_feedback_plan.md)。PR14 已 MERGED，最新 origin/main 為 `ea3951de6cfe93ae4f2244b3b8a5015b9c2ebf66`。目標是 Free 終局可查看至多兩局的唯讀摘要，理解實際支付、可見傷害與成功／空打斷；不加入正式成長、XP、裝備卡片、掉落、獎勵或保存。

- [x] 核對最新 main，沿用本 session 專屬 worktree，建立 `feat/post-duel-feedback-20261026`；共享 main 的 AGENTS.md、交接.html、依賴及未追蹤 QA 保留。
- [x] schema／事件來源／UNKNOWN／操作設計獨立預審 ACCEPT；修改前14原生 baseline PASS。
- [x] 唯讀累計器、最多兩局記憶體歷史與終局 HUD；不影響戰鬥／固定演練。新6項原生測試PASS，visible01摘要事件帳獨立核對PASS；F1線框衝突已修正來源，最終runtime仍待重驗。
- [x] 最終DLL的38原生、背景GPU Feedback／九流派／三演練各1 PASS，兩解析度與事件帳核對；依最新要求採MCP背景離屏，沒有前景視窗。來源／Feedback runtime獨立ACCEPT，整體精確版本審查隨封存完成。
- [ ] 同 head CI、已核准獨立 clone 完整還原與獨立核對、正常 PR 合併及 main 驗證。

## Handoff Note

主控單一 writer，獨立唯讀 reviewer 作必要技術 sign-off。既有 config 內容讀取拒絕保留，不繞過或改設定；不影響現有引擎。還原沿用明確核准 `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0`，先確認乾淨、獨立 .git／LFS cache。Free 摘要不得宣稱配點因果改善，不讀敵人隱藏資源／CD。完成本片後停止，不開始其他候選。

2026-10-27最新使用者改要求MCP背景驗收，不再啟動前景。Unreal MCP runtime_report60秒逾時，不能冒稱已連線；ComputerUse輸入會activate，不用於背景。Node MCP背景native啟動先因引號exit1、再因sandbox無可寫預設DDC exit3，原始證據保留並獨立診斷；每程序改用支援的task-local cache後Writable及38/38測試確認，未改權限、全域或bridge。build07及最終測試／審查狀態詳[QA](qa/unreal-post-duel-feedback-20261026/README.md)。一般OS背景視窗與自然鍵鼠、人耳、FPS未驗。此提交記錄本機候選，最終remote gate／MERGED與main可達性以本session `.local/post-duel-feedback-delivery-20261026` receipt及PR讀回為準。

---

# Previous Task: 九流派遊戲內選擇與下一片規劃（2026-10-26）

## Objective / Plan / Context

使用者要求「執行此切片，同時並規劃下個切片」。執行GDD23片3，具體契約見[GDD25](gdd/25_equal_cost_build_selection.md)；下一片僅規劃[GDD26](gdd/26_post_duel_feedback_plan.md)。正式成長、XP、裝備卡片、獎勵、掉落與保存仍排除。

- [x] PR13已MERGED；main `13eb5a93a9d61c811bef5953f5220919f1e6d0f1` tree與已驗head相同，PR及main三CI SUCCESS、獨立還原／審查ACCEPT。最新遠端main已核對相同。
- [x] 沿用本session專屬worktree，從origin/main建立`feat/build-selection-20261026`；共享checkout與未追蹤QA保留。先前config讀取拒絕不繞過，不改設定／權限。
- [x] GDD25與下一片規劃獨立預審ACCEPT；重用comparison九配置、RuleBook核發及既有HUD／操作／驗收runner。
- [x] 九格／F7選擇、精確profile預覽與實際開始一致、局中／固定演練鎖定、雙職業四場實際技能結算及兩解析度回歸。可見BuildSelection與舊三演練各1 PASS。
- [x] 最後DLL `A1BB62CD9100B0A6481C8C82CBB29AEA0EDC21CA458ADF6DF1FBA48767534534`，Unreal32／Web242／tools52 PASS及build PASS；詳[QA](qa/unreal-build-selection-20261026/README.md)。
- [ ] 最終獨立審查、同head三CI與完整還原、正常PR合併及main確認。候選提交時遠端gate尚待本輪完成，最終結果依PR及`.local/build-selection-delivery-20261026`receipt確認。

## Handoff Note

主控單一writer，唯讀reviewer獨立審查。新slice先做最小baseline，保留舊六集中索引0–5，三混合接6–8，不改公式或策略。自然OS、人耳、FPS分列。沿用已明確核准的clone `D:\agyGame\.local\combat-exercises-restore-20261024-0f80bc0`，每次先核對乾淨與自有cache。先完成本片交付；GDD26只規劃不實作。

---

# Previous Task: 反制後的有效反擊診斷（2026-10-25）

## Objective / Plan / Context

最新使用者要求「可push,合併，開始下一個切片」。規劃PR12已正常合併至main `6effceec24b9ea0c0f698c8f612a52f7f5ba2ddb`，同head三CI、獨立還原與文件審查ACCEPT，合併tree與驗證head一致。現在依[GDD24](gdd/24_counter_window_diagnosis_plan.md)執行片2，正式成長、XP、裝備卡片、獎勵和保存排除。

- [x] 沿用本session專屬worktree，從已核對origin/main建立 `feat/counter-window-diagnosis-20261025`；共享checkout及既有未追蹤內容保留。
- [x] 固定72局v4輸入，重現219反制窗／82次shift，分開198完整與21截尾窗口。
- [x] 補足最小唯讀觀測及因果時間表；probed／unprobed及歷史九欄完全一致，完整原始case／manifest保留。
- [x] 證據不足以證明可合法持續反擊卻錯失的策略缺陷；交付診斷，Classic／v4與公式／成本／反應時間不變，不新增v5。
- [x] 最終DLL的31原生測試、72完整重現、52工具與Web build PASS；可見Unreal CounterWindows／三演練／劍士V2各1 Success，獨立最終來源及runtime ACCEPT。
- [x] 精確內容head `afe81699b5023e3dd6fd8a296d764faac8998403` 276檔逐blob獨立ACCEPT，[PR13](https://github.com/monkey1sai/runehaven-ro/pull/13)三CI SUCCESS（run40203504707），完整3589 tracked／748 LFS／2378 raw／732003138 bytes還原及獨立重算PASS。
- [ ] 本提交封存內容版本證據；最終文件head的CI／還原／獨立核對、正常合併與main可達性仍須讀回，完成前不進入片3。

## Handoff Note

片2內容已通過精確版本審查、CI與還原，完整證據見[交付結果](qa/unreal-counter-window-20261025/delivery.md)及[獨立審查](qa/unreal-counter-window-20261025/review.md)。正式成長、獎勵與保存仍排除；Classic／v4未改，未證實持續合法的候選錯失。自然OS輸入、人耳、FPS仍NOT_RUN。既有配置內容讀取拒絕未繞過，有效配置一致性未重新核實；沿用已載入工具及隔離引擎環境。PR12已合併；PR13最終文件head與MERGED／main可達性須fresh讀回，收據保存在本session `.local/counter-window-delivery-20261025`。已核准還原目錄續用且無共享cache。共享main、未追蹤QA與依賴保留；沒有本輪破壞性清理授權，worktree保留由主控管理。先完成片2交付才開始片3。

---

# Previous Task: PR11 合併與下一片規劃（2026-10-25）

## Objective / Plan / Context

最新使用者要求為「可合併，在規劃下一個切片」，並明確批准指定新目錄完整clone／LFS還原。本輪完成PR11正常合併與片2規劃，不開始片2程式實作；正式成長、XP、裝備卡片、獎勵與保存仍排除。

- [x] PR11最終head `ad8ec7eabb7aaa7fbea983789b04c4d7ad5c7fd8` 獨立ACCEPT，同head三CI SUCCESS（run40188036743），完整還原及獨立重算3315tracked／729LFS／2128raw／682808608bytes PASS。
- [x] 正常squash合併PR11，main `ec7f467aa0f73d6cdba2191a13cf29fa2e1a42c5` 可達；合併tree與驗證head一致。完整收據見[合併核對](qa/unreal-combat-exercises-20261024/postmerge.md)。
- [x] 從此origin/main建立本機文件分支 `docs/counter-window-plan-20261025`，沿用本session專屬worktree；既有未追蹤檔與共享checkout未改。
- [x] 第二片[GDD24：反制後的有效反擊](gdd/24_counter_window_diagnosis_plan.md)已完成獨立預審與修正版ACCEPT，正式整理到任務入口。
- 片2實作／新runtime：NOT_RUN。先完整診斷219個反制窗與82次shift，再依因果證據判定是否需要單一EXP策略修改，不能預先承諾v5；片3同成本九流派入口仍在片2交付後。

## Handoff Note

本輪完成條件是PR11合併及下一片規劃，沒有增加片2實作。下一個執行單位是GDD24步驟1–3：固定版本、重用事件帳、建立反擊時間表與原因分類。198為完整5秒窗、總數219，21個截尾另列；兩個完整空窗的179資源是打斷前，扣費後79不足主攻技能。own-ready、完整施法資格、窗口內完成與實際傷害須分層，資訊不足記UNKNOWN。現有配置內容讀取拒絕未被繞過，有效配置一致性本輪仍未重新核實。worktree及restore保留原因、證據／清理條件見postmerge；本機文件尚未隨新PR推送，不能說它們已在遠端main。

---

# Previous Task: 玩家演練、反擊診斷與流派入口（2026-10-24）

## Objective / Plan / Context

使用者同意依建議順序執行第 1–3 片；第 4–6 片仍為後續候選。依 [GDD23](gdd/23_combat_practice_slices.md)，每片必須完成獨立審查、可見 Unreal 驗收、同 head CI／完整遠端還原、正常合併 main 後，才開始下一片。正式成長、XP、裝備卡片、獎勵與保存排除。

- [x] PR10 已確認 MERGED，main `cda8a040e3e31da5ab16fdd0524f018e3f57eb74`；最終 head `54fa4709cd08ba4c5aa216509c3afa34a0cef489` 的三 CI、獨立審查、完整還原 PASS，合併 tree 相同。
- [x] 沿用本 session 專屬 worktree，從 origin/main 建立 `feat/combat-exercises-20261024`；shared main 既有變更與未追蹤檔保留。
- 配置比對：兩份config檔案hash不同；完整內容讀取被自動核准審查拒絕（未證明無秘密），停止該操作，不改設定／不繞過。本輪有效配置一致性未重新核實；沿用既有引擎、隔離環境與已載入工具完成不受影響工作。
- [ ] 片 1：規格獨立預審、可重玩演練／戰後摘要、確定性與可見驗收、交付合併。
- 片1本機進度：GDD23／source及最終本機交付獨立ACCEPT；28確定性測試與Web build PASS；最終visible09三演練、未完成／重玩／暫停／縮放入口PASS；舊逃生visible05、法師visible07、V2 visible08 PASS。visible01/02/04/06失敗保全並獨立診斷；55來源／136產物及164 staged檔逐byte獨立核對通過。遠端gate最新狀態見下，不開始片2實作。
- [x] 片1內容head `0f80bc07ad8188c436cb5126b0d0d0dd934e113b` 精確內容獨立ACCEPT、PR11同head三CI SUCCESS（run40086842738）；使用者明確核准指定目錄後完成全新完整clone，729LFS／2126raw／682117370bytes核對PASS，收據見 `docs/qa/unreal-combat-exercises-20261024/remote-restore-content.json`。
- 本提交只封存還原／交付文件，最終文件head的CI／還原獨立複核及MERGED／main可達性仍待讀回。2026-10-25最新範圍為「可合併，在規劃下一個切片」：合併後整理片2已獨立ACCEPT的規劃，不開始片2程式實作。先前新clone的自動審批拒絕在明確指定路徑許可後解除，未繞過限制。
- [ ] 片 2：依實際反制窗口先診斷；有證據才修改單一策略原因，完成對照與交付合併。
- [ ] 片 3：重用九個合法同成本配置，接上遊戲內選擇與收益說明，驗收交付合併。

## Handoff Note

本輪片1已完成內容及遠端還原候選，封存文件後完成最終gate再正常合併。沿用DuelTraining、DuelScene、規則事件及既有HUD，不另建戰鬥模型。獨立reviewer負責設計／內容及證據審查，主控單一writer。新版演練只由合法核心事件與實際空間結果判定；自然OS操作、人耳與FPS分別記錄，未驗不能算PASS。片2規劃已獨立ACCEPT；219總反制窗／198完整／21截尾與82次shift須分清，own-ready不等於完整施法資格，不強迫新增AI版本。PR11合併後才更新正式計畫；本輪止於規劃。授權與停止條件見GDD23及最新使用者指示。

---

# Previous Task: 掩體與逃生依序交付（2026-10-24）

## Objective / Plan / Context

使用者要求「按照順序執行每一個切片」。依 GDD21 的實測缺口及 [GDD22](gdd/22_mage_cover_and_escape_slices.md)，先 A 實際遮蔽掩體，再 B 逃生資源／距離收益；各片獨立實作、審查、可見 Unreal 驗收、CI／LFS 還原、PR 合併 main 後才開始下一片。正式升級、裝備卡片、獎勵保存仍排除。

- [x] PR8 已確認 MERGED，main `577c29f361d2750443d667df2e6510c75adde59d`；最終 head `aba29bfde2082b1edc96b7db880decb177541d79` 的三項 CI PASS，main 可達性已核對。
- [x] 沿用 session 專屬 worktree，從該 main 建立 `feat/mage-cover-20261024`；主區既有修改保留，非秘密有效專案設定相符。
- [x] A 規格與source獨立ACCEPT、實作及確定性回歸；144完整重播、72歷史v2一致、1002掩體計畫稽核，矩陣獨立ACCEPT。
- [x] A 固定比較、可見 Unreal三項含六場對練、獨立本機sign-off ACCEPT；內容head cadd7af完整遠端520LFS／1913raw還原PASS。
- [x] A PR9已MERGED，最終head be7de6e0c7f731c115f8ac195729d3544813695e／同head三CI PASS（run40058696848），合併main 03fcc685c657ee09d6dca43704954d7eaa668e50可達。最終520LFS／1914raw／571410348bytes還原全符並獨立重算ACCEPT。
- [x] A 合併後從main建立 `feat/mage-escape-20261024`，補齊 GDD22 B 門檻與驗收。
- [x] B 獨立預審／核心source與報表稽核ACCEPT，build05、25原生回歸、45工具與Web build PASS；visible03四項含三個逃生情境與六場v4對練Success。失敗兩輪完整保留，未改門檻。
- [x] B 同DLL固定144局與72歷史v3完全一致、2009掩體／82逃生逐筆稽核；46來源／33可見產物綁定PASS。v4成本下降但勝場10→8，保留EXP，不宣稱平衡改善。
- [x] B 內容 head `aadde0bc27e759029d8304d89b316b3a9d4172b7` 獨立交付／逐 blob 審查 ACCEPT；同 head 三項 CI PASS（run40061724117）。
- [x] 使用者明確核准新還原目的地後完成空 cache clone／LFS：3152 tracked、701 LFS／2005 raw、642846845 bytes 全符，fsck OK；證據 `docs/qa/unreal-mage-escape-20261024/remote-restore-content.json`。
- 本提交封存 B 合併前證據；最終文件 head 的獨立核對、CI、同一 clone 還原與 MERGED／main 可達性，以 [PR10](https://github.com/monkey1sai/runehaven-ro/pull/10) 最終讀回為準。完成後本輪 GDD22 A／B 即結束，不新增玩法切片。

## Handoff Note

本輪不宣稱 AI 或平衡已改善；Classic 維持預設，歷史負面結果保留。A 已完成並合併；B 程式、可見驗收、固定對照、內容獨立審查、CI 與完整遠端還原完成，PR10 封存本輪證據後正常合併。交付與保留原因見 `docs/qa/unreal-mage-escape-20261024/delivery.md`；授權目的地與停止條件見 GDD22。

---

# Previous Task: 逐片實機驗收與 main 交付（2026-10-23）

## 本片續行
PR7 已 MERGED 到 main `b29b437beb64ddb62d2973141ddece4ffe15f0bd`，精確head8dc16d2獨立ACCEPT、三CI PASS、可見UE與遠端LFS還原PASS。其後才開始 GDD21 法師壓力／技能資格切片，沿用此session專屬worktree，分支 `feat/mage-pressure-20261023` 由該main建立。HUD已完成；144局顯示v2退步，因此Classic維持預設，F11選用Pressure EXP。21原生回歸、39工具、144重播／36歷史一致、最終可見三項含六場EXP皆PASS；build05、43來源／21產物綁定、獨立sign-off ACCEPT與空cache遠端還原完成。交付PR為 https://github.com/monkey1sai/runehaven-ro/pull/8 ，最終CI／MERGED狀態以PR讀回為準；下一片必須等本PR合併確認。主工作區既有修改及本機周邊檔保留。

## Objective / Authorization
使用者要求「執行下個切片，每個切片都要啟動遊戲真實驗收後合併至主線，才啟動下一個切片」。本輪先交付既有、已完成本機技術驗收的 Web／Unreal 基底，再實作法師近戰壓力戰術與技能可用性提示。每片順序固定為實作／必要測試 → 獨立審查 → 啟動可見 Unreal 實際驗收 → 同 head CI／正常 PR 合併 main → 下一片。正式升級、裝備卡片、獎勵保存維持排除。

## Plan / Context
- [x] 核對專屬 worktree、歷史證據、宿主 jacks 身分；沒有修改 ACL 或 safe.directory。主工作區 AGENTS.md／交接.html 既有修改保留。
- [x] fetch 確認 origin/main 為 410ffff40cb4185ee66ade2facb69a2dd39eb0d9（PR6 已合併），本 worktree 仍基於 bd6e2b6，先處理整合落差。
- [x] 已完成基底的檔案／來源／證據盤點、保存及獨立交付審查；保留 PR6 的研究入口與工具。4167946獨立ACCEPT，13項可見UE測試與空cache遠端還原PASS。
- [x] 啟動整合後 Unreal 驗收，完成必要 CI、正常 PR7 合併並讀回 main；完成前未啟動新玩法切片。
- [x] 法師策略與技能資格提示：規格、實作、固定比較及可見遊戲驗收；策略退步保留EXP，Classic預設。
- [x] 本片最終獨立交付審查、空cache遠端還原（365LFS／1874raw，538110350 bytes）。
- [ ] PR8最終同head CI、正常合併及main讀回；此commit封存合併前證據，遠端狀態以PR8為準。

## Handoff Note
交付入口 `docs/qa/unreal-baseline-delivery-20261023/README.md`。既有來源／QA／失敗紀錄原樣保留；不把之前的歷史測試當作整合 head 的新 runtime 證據。GitHub 目的地限 private `monkey1sai/runehaven-ro`，base=main；本次授權涵蓋必要 commit/push/PR/merge，沒有遠端刪除、公開切換、保護變更、付費或部署授權。

PR7已合併；首輪Linux只有完整18局＋重播的5000ms timeout，無數值assertion失敗；該case改15000ms後本機22項及同head三CI PASS。最新入口 `docs/qa/unreal-mage-pressure-20261023/README.md` 保留v2負面結果、兩輪HUD harness失敗及修正後visible03。遠端保護讀回403，未改方案或公開狀態。原生automation測試報告0warnings不等於整份引擎啟動log零warning。

---

# Previous Task: Unreal 120 秒資源循環與反制窗口（2026-10-23）

## Objective / Authorization
使用者同意「繼續下個切片」，承接上一片建議：沿用劍士／法師、三種 AI 與同成本流派，驗證 120 秒長局的資源循環與反制後追擊。沿用本 session 專屬 worktree；正式升級、裝備卡片、獎勵保存及外部 Git mutation 不納入。

## Plan / Context
- [x] 核對既有來源與 30 秒全數 396 局結果，保留原始結果與已核定規則。
- [x] GDD20 診斷與驗收規格、獨立技術預審 ACCEPT；明定事件帳、同刻順序、死亡截尾及六局可見樣本。
- [x] 同一396局延長至死亡或120秒，完整回放、來源綁定及原30秒四trace前綴全數一致；獨立重算ACCEPT。
- [x] 資源／HP帳、有效傷害及5秒窗口全數核對；132玩家死、245敵死、19超時，平衡分析已記錄，保留原玩法與AI數值。
- [x] 可見原生UE六局長對練Success、0errors／0warnings，20張截圖及完整事件封存；最終獨立技術sign-off ACCEPT，互動視窗已恢復並讀回。

## Handoff Note
本片完成，最終獨立技術sign-off ACCEPT；不宣稱平衡通過。入口 `docs/qa/unreal-long-duel-20261023/README.md`，分析 `balance-findings.md`。396封存manifest為A63468DA0A81D2FCE7759200387F4EBE313EA240819A122344E77F5650528BF9，原49檔與DLL保留。automation01兩項Success、0errors及33個UE背景連線timeout warnings。automation02零執行與build02型別錯誤保留；ProjectFiles重生及build03修復後，automation03六局Success、0errors／0warnings，50檔新source-visible及20PNG另封存。可見六局ms為116493／120000／92191／31602／41002／27008；保守法師內戰超時，其餘對手死亡。互動UE已恢復PID65952，Responding=true、無automation參數；讀回見interactive-restored.json。原生scripted不替代自然OS鍵鼠、人耳／新舒適度，FPS本輪未重測。worktree保留因尚未提交／合併；沒有新增writer worktree需清理。下一建議為版本化法師拉距／掩體恢復／反制後資源保留與Ready資格提示，尚未實作；正式升級、裝備卡片、獎勵保存仍不接。

---

# Previous Task: Unreal v2 攻防、戰術 AI 與流派比較（2026-10-23）

## Objective / Authorization
使用者要求依 GDD18 規格規劃切片並依序進行。完成 3B v2 迴避／招架與場景回饋、3C 三種戰術 AI、3D 同成本流派比較；沿用此 session 專屬 worktree。正式升級、技能學習、裝備卡片、獎勵保存與外部 Git mutation 仍排除。

## Plan / Context
- [x] 核對來源、baseline 與17檔保全，GDD19計畫獨立預審ACCEPT，已修清有效輸入朝向與暫停凍結契約。
- [x] 3B-1 v2規則：TS手算4項、新5460 fixtures、UE Rules 7/7 PASS（含原4項），build02與Web build PASS；Data Asset匯入讀回，獨立最終審查ACCEPT，12檔封存。
- [x] 3B-2 場景朝向、攻防回饋及可見引擎 scripted 驗證；13項規則／場景通過，30/60/144實際導航一致，死亡位置缺陷修正後限定回歸PASS，獨立ACCEPT、34檔最終封存。
- [x] 3C-1 三風格純決策：build12成功、automation08 4/4 PASS、獨立ACCEPT，四檔封存。
- [x] 3C-2 公開觀測 adapter、導航／合法 kit；automation17/18/19共12項PASS，43檔封存，獨立最終signoff ACCEPT。
- [x] 3D 固定396局（72基線＋36混合＋72換位＋216多seed）全數通過／回放一致；60秒可見連續對練效能PASS，獨立最終ACCEPT，48檔來源及396份完整回放封存；互動UE已恢復。

## Handoff Note
3B／3C／3D本機技術切片完成、各必要獨立審查ACCEPT。導航修復及所有失敗保留；證據入口 `docs/qa/unreal-duel-v2-20261023/README.md`，流派結果 `comparison-396/report.md`，分析與下一片建議 `balance-notes.md`。48檔交付manifest為361D791A53F98371E6481C437649D1BDF976DAD00DE3510E4086F21635F49505，396回放封存manifest為E2DB81D84A025BB37952979D5AE80C8443F9034C88D8FE93E31B3B57E32294B2。原run header漏cpp已用完整source-binding補足，未改原結果。新效能60.0000986381FPS／p95 17.8621001542ms通過，歷史FAIL保留。自然OS鍵鼠、人耳音效／新舒適度仍NOT_RUN。互動UE由同worktree恢復PID20784，無automation；worktree保留，因成果尚未提交／合併，不清除。後續120秒資源循環／擊殺窗口為建議，尚未實作；正式升級、裝備卡片、獎勵保存不納入本輪。

---

# Previous Task: 三系戰鬥與成長驗收補充（2026-10-23）

## Objective / Authorization
使用者強調混合 WoW／RO／天堂時須納入戰鬥機制、平衡與升級。此輪核對既有來源並補充下一切片設計與驗收；不更改公式或開始正式升級、裝備卡片、獎勵保存。沿用本 session 專屬 worktree，保留原有成果與互動引擎。

## Plan / Context
- [x] 核對固定 Base20／Job10、同成本模板、既有 v2 設計與完整成長候選；辨明原始來源、本作映射及未驗範圍。
- [x] 新增 `docs/gdd/18_three_foundation_balance_growth.md`，記錄 DEX 多重收益、AGI 對局差異、成長飽和、解鎖順序與裝備疊加風險；分開同成本、逐步成長及養成差距測試。
- [x] 獨立唯讀設計審查 ACCEPT；GDD18 的 5 個本機連結有效、無尾端空白，current_task 的 Git diff 空白檢查通過。原核定對練設計 hash 未變；文件範圍不重跑引擎。

## Handoff Note
本次只有設計補充，3B v2／三種戰術 AI／成長比較仍未實作。3A 本機功能與獨立審查結果沿用原證據，strict FPS 失敗與人工操作／音效缺口保留；不重啟引擎、不改來源或歷史 QA。下一個程式切片先做 3B v2 攻擊結果，再接 AI 與比較，新增驗收不能預記 PASS。詳見 GDD18。

獨立 reviewer `/root/unreal_forest_review`（唯讀 architecture_reviewer，未參與本候選編寫）核對 GDD18、任務入口與既有設計／source 後判定 ACCEPT、無阻斷；僅支持文件一致性與範圍，不代表平衡、升級或 runtime 已通過。核定 GDD18 SHA256：`BA29094C5A003826B7BDC91C9124F2E92DF0E127C534F5FB9729CD782D9A4940`。各成長階段、解鎖順序、裝備疊加與可接受的對局差異仍待後續設計及實測。

---

# Previous Task: Unreal 場景接合 3A（2026-10-22）

## Objective / Authorization
使用者以「好」接受下一切片：滑鼠／Tab選敵、技能列與讀條、射程／LOS／移動限制及可見攻防回饋。沿用本session專屬worktree與既有2A/2B規則。加入可重開的雙職業訓練模式及固定出招練習對手；不實作三種AI、v2招架、正式獎勵／保存或外部mutation。

## Plan / Context
- [x] 核對來源、worktree與現有規則／移動／鏡頭；重用而不重寫2A/2B。
- [x] GDD17及獨立架構預審；明示新場景adapter與未納入完整設計的界線。
- [x] 角色／HUD／輸入接合，訓練生命週期、目標與資格、事件回饋。
- [x] 功能／規則及引擎回歸、可見原生引擎畫面、效能原值、獨立審查與證據保全；strict FPS失敗及真人操作／人耳音效缺口分列，不宣稱全品質門檻PASS。

## Handoff Note
原生OS鍵鼠控制未開放，使用引擎輸入與截圖的scripted驗證必須如實標示；真人自然操作／可聽音效不能冒稱通過。原有Chrome恢復預算不使用。所有規則由2B唯一核心結算，UI不寫HP。先前控制與2B來源副本保全，再修改場景整合點；未合併worktree保持。

2026-10-23完成：automation04規則四項及其他適用檢查PASS；05 MouseControls通過；06 Terminal通過；最後build11與07 Interaction／Visuals 2/2 PASS。修正獨立review提出的HUD隱形禁點、致命回饋、持續攻防色環，以及初始化Delta、測試JSON生命週期／截圖污染、新局held input與恢復提示。獨立最終審查ACCEPT、13檔source manifest及binary hash核對通過。

性能原樣本59.999163FPS、p95=17.7817ms、60秒全focus，strict>=60仍FAIL，獨立review列非阻斷cap邊界；build11未重測效能。不調上限、不改斷言、不重跑挑值。保全32項全匹配。已恢復互動Unreal視窗PID7852，真人操作／人耳音效問題已提出，未收到回覆前NOT_RUN。BURST字低對比與一次未再現、未定位的277ms停頓保留於報告。本次功能切片完成，完整人工體驗尚未驗收；下一未執行範圍為後續AI／v2，正式獎勵保存仍排除。證據入口：`docs/qa/unreal-scene-combat-3a-20261022/README.md`；獨立簽核：同目錄 `review.md`。

---

# Previous Task: Unreal 規則移植第二部分 2B（2026-10-22）

## Objective / Authorization
使用者明確要求「接下來做第二部分」。完成既有 v1 戰鬥時序核心的 C++ 移植：資源、GCD／CD、DR／解控、打斷／學派鎖、攻防倍率與死亡事件，接入2A核發的profile／技能及舊版傷害策略，以TS逐步輸出對照。此輪不接場景選敵、v2招架、AI、正式獎勵或保存，也無外部mutation。

## Plan / Context
- [x] 核對專屬worktree、來源及2A交接；TS相關6檔141 tests baseline PASS。
- [x] GDD16與獨立架構預審ACCEPT；15份TS來源、65情境／1578步及39非法config已固定。
- [x] C++核心與v1傷害策略、2A接合；完整event/snapshot/query/RNG精確對照與拒絕護欄PASS。
- [x] 最終build-03成功；Rules automation-02共4/4 PASS、0 errors/warnings/notRun。獨立審查發現catalog混用P2後已補齊兩角色完整重新核發比較及變異回歸，最終重審ACCEPT。

## Handoff Note
沿用本session唯一writer worktree；2A與滑鼠操作來源／證據保持。純規則測試不冒稱玩家實玩。必要編譯前只核對並關閉本任務自己的既有遊戲預覽，完成後恢復。時間戳以int64毫秒；傷害量值維持JS double與最後一次round。既有Chrome恢復額度不使用。

本輪狀態 `LOCAL_RULES_2B_VERIFIED`。交付／重現／限制見 `docs/qa/unreal-rules-2b-20261022/README.md` 與 `review.md`；7檔候選manifest固定。原滑鼠控制12檔、2A10檔及15份TS原檔／副本hash一致；主工作區AGENTS／交接／Codex配置保持。本輪無新writer worktree，既有worktree承載未合併成果須保留。下一切片為場景接合（選敵、技能列／讀條、距離與LOS、攻防回饋），尚未執行；v2攻防與三AI依後續範圍，正式獎勵和保存仍不接。

---

# Previous Task: Unreal 滑鼠操作與下一規則切片（2026-10-22）

## Objective / Authorization
使用者要求保留 WASD，新增左鍵移動、右鍵 360 度視角旋轉、滾輪遠近，完成後再進下一切片。沿用本 session 隔離 worktree。新操作明確取代原先固定 yaw／禁止點地移動的設計；維持已確認舒適的 55 度俯角與初始 32m 視寬。正式獎勵、保存不接。

## Plan / Context
- [x] 更新操作規格、獨立架構預審；重用 UE CharacterMovement、Recast 尋路及既有鏡頭／暫停。
- [x] 左鍵點地尋路、WASD 接管、右鍵環繞與有限縮放；失焦／暫停清除滑鼠狀態。
- [x] UE 編譯與完整森林 3/3 引擎測試 PASS，原生近／遠／導航畫面已封存，獨立程式審查 ACCEPT；真人鼠標捕捉／手感及可聽音效仍 NOT_RUN。證據見 `docs/qa/unreal-controls-20261022/README.md`。
- [x] 已進入並完成第 8 節規則移植 2A：合法 profile／完整技能資料、生成 Data Asset、229組 TS／C++ 逐欄對照（187接受、42拒絕）、103項相關TS回歸及UE Rules 2/2 PASS。獨立審查發現的衍生量值上限已補回，最終重審 ACCEPT、10/10來源hash相符。
- [ ] 2B 的資源／GCD／DR／打斷等事件核心仍待接續；不宣稱完整戰鬥移植或場景對練完成。

## Handoff Note
原生 OS 桌面自動操作未開放；使用引擎 API 的輸入／畫面驗證須如實標記，不當作真人鍵鼠驗收。既有森林基底 QA 與 manifest 保留為歷史版本，不覆寫。本輪不執行外部 mutation，也不恢復 Chrome。

操作入口 `tools/terrain/launch_unreal_forest.ps1`；WASD／左鍵點地、右鍵水平拖曳360度、滾輪16–48m、Home還原。新增旋轉舒適度／OS捕捉仍待使用者回饋。控制與規則QA分別在 `docs/qa/unreal-controls-20261022/`、`docs/qa/unreal-rules-2a-20261022/`。唯一主控worktree仍承載未合併成果，保留續接；本輪沒有建立額外writer worktree或修改共享依賴。

---

# Previous Task: Unreal 可玩林緣基底（2026-10-22）

## Objective / Authorization
使用者要求「回到遊戲開發」。接續已確認 Unreal 對練設計的第一步：在本機建立可執行專案，匯入既有原創林緣資產，實作固定斜俯視／畫面方向 WASD／碰撞／暫停及低干擾流光。以實際 UE 編譯、匯入量測、程式驗證與引擎畫面驗收；真人手感／舒適度另記未驗，不冒稱已完成。雙職業戰鬥與六素質下一切片接合；正式獎勵及保存不接。

## Plan / Context
- [x] 沿用專屬 worktree，主工作區配置已同步。UE5.8.4、MSVC實際14.44.35222、SDK可用；原始美術與舊Web原型保留。
- [x] 獨立架構預審 ACCEPT：先做森林基底符合已確認規格第11節順序。須驗非對稱資產軸向／旋轉、100cm尺度、樹幹岩石邊界碰撞與失焦清鍵。
- [x] 建立 unreal/Runehaven 原生 C++ 專案及既有 FBX／atlas 匯入工具，建立明亮林緣地圖；9模組尺度／UCX／軸映射／旋轉驗證通過。
- [x] 實作畫面方向等速移動、角色辨識、固定正交鏡頭、Esc／失焦暫停及可關閉的流光；修正F2引擎熱鍵衝突、水平視寬與樹冠排序。
- [x] UE編譯PASS、原生automation-04兩項PASS、正常與樹冠遮擋截圖、獨立交付審查ACCEPT。排序後60秒前景靜止場景平均60.0FPS、p95 17.92ms。
- [x] 使用者在可玩視窗開啟後回覆「目前舒服，可以沿用」；初次短玩鏡頭舒適度與角色大小已確認，沿用55度固定斜俯視及32m水平視寬。
- [ ] 完整真人WASD操作清單／真OS失焦回焦／人耳音效仍未確認，不由舒適度回覆推定通過。

## Handoff Note
原生桌面操作工具未開放；自動化與渲染不算真人鍵鼠實玩或舒適度驗收。此輪使用 Unreal 內建 C++／Python Editor Scripting 建置與匯入，可獨立於尚未安全接通的 MCP bridge 推進；不啟用原版未認證橋接或修改全域設定。沒有 push／PR／merge／付費生成或正式存檔發獎。現有僅供Web驗收的Chrome硬上限不外推為UE建置次數限制，也不進行Chrome恢復。

本切片狀態：`LOCAL_PLAYABLE / INITIAL_COMFORT_USER_CONFIRMED`。入口`tools/terrain/launch_unreal_forest.ps1`；專案`unreal/Runehaven/Runehaven.uproject`；交付與失敗歷史`docs/qa/unreal-forest-foundation-20261022/README.md`；40檔候選由source-manifest固定並經reviewer重算一致。此worktree仍含前輪與本輪未提交成果，必須保留。下一切片為劍士／法師選取目標與技能攻防接合，沿用既有六素質規則及已確認鏡頭；正式獎勵與保存仍排除。

---

# Previous Task: Worktree 自動對齊主工作區配置（2026-10-22）

## Objective / Authorization
使用者明確要求「開發的時候建立worktree，不用我說應該與主工作區的配置相同」。將主工作區非秘密的專案配置同步／驗證列為開發環境的必要步驟，並補齊本 session worktree 的 Codex 專案設定。沿用專屬 worktree，不修改主 checkout 的 AGENTS.md／交接.html／配置或其他 session 的工作區。

## Plan / Context
- [x] 主工作區 .codex/config.toml 包含 Playwright、REA、Unreal MCP、CUA/code-review 插件啟用與 REA 的 Ghidra/Java 工具路徑；前輪 worktree 只有 Unreal 啟用，確有遺漏。
- [x] 已將上述非秘密配置補齊到本 worktree，並在 AGENTS.md／docs/agents/git-workflow.md 明訂自動同步與原生讀回步驟；不複製憑證、可寫執行狀態或主工作區既有程式修改。
- [x] 主工作區／worktree 的所有非空非註解設定行完全相同；兩個位置的 Playwright／REA／Unreal 原生讀回均 enabled=true，runtime／env 相符。主工作區 AGENTS.md／交接.html／配置 hash 不變；獨立安全審查 ACCEPT，收據見 docs/qa/worktree-config-sync-20261022/。

## Handoff Note
這是本 repo 的開發前置流程；不擴大到全域治理、其他 session 或所有歷史 worktree。本機 .codex 配置被 Git 忽略；工作流程文件目前是本分支候選，尚未合入 main。原生 CUA 桌面能力仍依宿主實際開放值；配置啟用不會解除平台限制或既有 Chrome 恢復硬上限。Unreal Editor bridge 仍待專案及安全接合，不將本次配置同步當成引擎已連線。

---

# Previous Task: Unreal MCP 專案範圍啟用（2026-10-22）

## Objective / Authorization
使用者要求「可以裝mcp，預設為repo內打開」。沿用已安裝的 Unreal MCP 0.5.30，在 Runehaven repo／本 session worktree 預設啟用，repo 外維持既有停用預設；驗證 Codex 設定讀回、實際 MCP 初始化及工具呼叫。MCP 安裝／啟用與 Unreal Editor 專案橋接分別回報，不把工具清單當成引擎已連線。

## Plan / Context
- [x] 已核對 Unreal Engine 5.8.4／CL58902052 安裝完成，實際位置 D:/Epic Games/UE_5.8/UE_5.8；Epic manifest incomplete=false，Editor exe 簽章 Valid。
- [x] 安裝套件沿用 C:/Users/IOT/.local/share/unreal-mcp/0.5.30；全域 unreal-engine enabled=false，D:/agyGame/.codex/config.toml enabled=true，無須重裝或改寫這兩個既有設定。
- [x] 原生 Codex 讀回發現本 session worktree 不繼承主 checkout 的 .codex/config.toml，已新增本 worktree 的最小 enabled=true 覆寫。
- [x] 本對話實際呼叫 manage_tools/get_status 成功，23/23 工具啟用；此呼叫不依賴 Unreal Editor。
- [x] 新增 worktree 設定的原生讀回 PASS；repo／worktree enabled=true、repo 外預設 false。stdio initialize/listTools PASS（0.5.30、23 tools、server stderr 空）；獨立安全審查 ACCEPT，證據見 docs/qa/unreal-repo-mcp-20261022/。
- [x] 最後查核發現全域 config 整檔 hash 在期間漂移；本任務未寫該檔。保留前後 hash，重新讀回三個 scope 的 Unreal runtime/env 完全一致且啟用旗標符合預期，沒有覆寫或回退其他設定。

## Handoff Note
本輪僅修改主控專屬 worktree；沒有改 root main、全域設定、trust／ACL 或已有憑證。既有 MCP runtime 使用獨立空 cwd，bridge 與 metrics 仍停用。尚無 .uproject，Editor bridge 尚未接通。獨立原始碼檢查指出原版插件不支援從環境變數讀 capability token，且預設不要求認證；未將此不安全預設啟用。建立 Unreal 專案、橋接插件的安全接合與實機驗證須另作明確的整合成果，不混成已完成的 MCP 安裝證據。正式獎勵與保存仍未接。

---

# Previous Task: Unreal Engine 安裝盤點與官方安裝（2026-10-22）

## Objective / Authorization
使用者要求「先檢查安裝了嗎，如果沒有協助我安裝」，授權必要的 Unreal／官方 Launcher 本機安裝。先核對現有安裝，使用官方來源與有效簽章；保留既有工具／專案，不更改安全權限或讀取登入憑證。官方帳號登入由使用者操作；MCP配置／專案接合另按既有安全條件驗證，不以Launcher安裝當成引擎已連線。

## Plan / Context
- [x] 主機唯讀核對：Unreal登錄、LauncherInstalled.dat／manifests、常見C/D位置沒有引擎；Epic Launcher卸載登錄與winget installed清單無結果。ProgramData/Epic只有Exporter，沒有可用Launcher。
- [x] 硬體64GiB RAM／RTX4060Ti；C槽約242GiB、D槽約454GiB可用；已存在VS2022 Professional17.14.22及C++工具、WindowsSDK，沒有重裝。
- [x] 官方安裝文件要求Launcher登入才可下載引擎。已下載Microsoft winget所列官方Epic MSI 20.3.3（package version1.3.210.0），264237056bytes，SHA256及Epic Games Inc.有效簽章吻合；暫存在本worktree .local/unreal-install-20261022/。
- [x] 官方Launcher安裝成功，退出碼0，未重啟；註冊version1.3.210.0，位置C:/Program Files/Epic Games/。獨立安全方案／腳本審查ACCEPT，MSI與安裝後exe均Epic有效簽章。
- [x] 已啟動Launcher供使用者登入；首次自動更新至20.3.5-0+UE5，簽章Valid、視窗Responding=true。這不證明登入完成；已請使用者回覆登入狀態。
- [ ] Unreal仍待下載：建議Launcher選5.8最新正式修補版、D:/Epic Games/UE_5.8、Core＋Templates／FeaturePacks。原生桌面控制不可用，登入及選擇Install需使用者在Launcher完成；主控再核對安裝與Editor。MCP runtime尚未驗證。

## Handoff Note
本次明確新增引擎安裝授權；沒有新增付費購買、讀取token／密碼、修改ACL／TLS、重啟電腦或開放網路bridge。Chrome歷史恢復仍5／5／0，不改名重試。下載首次sandbox TLS authentication failed，host正常TLS下載成功，沒有跳過憑證驗證。安裝前檢查與後續收據見 docs/qa/unreal-install-20261022/。

---

# Previous Task: 林緣預覽明亮流光美術變體（2026-10-22）

## Objective / Authorization
使用者指定 forest-edge-preview.png，要求「用uiux技能設計添加現代美術創的流光流體畫面明亮」。以 UI/UX Pro Max 的視覺層次／清晰度原則與 imagegen 編輯原圖，製作明亮、半透明流光／流體感的原創靜態美術變體。保留固定斜俯視、主要道路與角色辨識；存為新版本。這次是圖像設計，不是流體模擬、動畫或 Unreal shader 接合。

## Plan / Context
- [x] 已讀 UI/UX Pro Max、imagegen；檢視原圖並確認專屬 worktree／Git 狀態。原 png 後綴依現有檔案補全。
- [x] 以原圖作 edit target，完成1672×941明亮森林與青金流光變體，保留主要構圖／道路／角色清楚度，存於 assets_raw/terrain-study/forest-edge-20261022/art-direction/forest-edge-luminous-fluid-v2.png。
- [x] 提示詞、來源／結果hash與實際技能使用記錄已保存於同目錄；原圖hash與前輪相符，未修改原有 Blender／FBX／驗收證據。
- [x] `/root/unreal_duel_preplan` 獨立唯讀查看兩圖與核對hash，ACCEPT／無阻斷。本輪靜態美術要求完成。兩側光流／葉片高光仍須在未來戰鬥動畫中驗注意力與舒適度，不宣稱Unreal材質或流體動畫已接入。
- [x] 使用者後續回覆「可以」，確認採用 V2 美術方向：明亮森林、青金半透明流光、固定斜俯視與清楚道路／角色。後續地形與特效以此為視覺基準；這次確認不代表動態效果或Unreal實機已驗收。引擎接合仍待實際 UnrealEditor.exe／.uproject 路徑。

---

# Previous Task: 原創草地／土路／林緣地形小樣（2026-10-22）

## Objective / Authorization
使用者「採用建議」，採 classic 規則研究＋L1MapViewer 分層研究＋Unreal 原創重建。先製作固定斜俯視的草地、土路與樹林邊緣小樣，完成本機材質、模型、分層、匯出及獨立審查。這是原創美術，不是從 server maps 恢復原版像素；正式獎勵與保存不接。本機可回復工作已授權，沒有新增引擎安裝、全域配置、付費 API、push／PR／merge 授權。

## Plan / Context
- [x] 沿用主控專屬 worktree，保留既有遊戲候選；載入 REA、search-first 與 Blender／等角場景／Unreal 匯出流程。
- [x] 本機 Blender 5.2 已定位；本對話已載入 Unreal MCP 工具，但 inspect runtime_report 一次唯讀查詢 60 秒逾時。常見位置與登錄未定位引擎／uproject，已詢問自訂路徑；沒有重試或啟用 bridge。
- [x] 製作 32m × 32m 原創林緣場景、原創1254px材質、分離碰撞及1m通行網格，依 docs/gdd/12_terrain_art_sample.md。資產在 assets_raw/terrain-study/forest-edge-20261022/。
- [x] Blender 母檔、1920×1080實際渲染、9個FBX模組、placement／navigation已輸出；173實例／46,472三角形。建置與獨立Blender程序重匯入9模組PASS，0.4m角色網格通路與至少3m通道PASS。QA見 docs/qa/terrain-study-20261022/。
- [x] 獨立唯讀設計、候選及最終有界複核全部ACCEPT，無阻斷；主控補正1.8m QA標尺底端後重新建置／驗證PASS。23個資產／工具／規格／執行收據hash已封存並讀回相符。靜態美術小樣不等於最終美術或引擎實玩完成。
- [ ] Unreal 匯入與實機視覺／效能仍 HELD，待定位引擎及專案後續接，不以 Blender 預覽替代。

## Handoff Note
主控唯一 writer；新素材、重建／驗證腳本與QA在本 worktree 的獨立 terrain-study 與 tools/terrain 目錄。來源邊界維持原創重建；主控與reviewer已看過實際預覽，樹冠輪廓／路肩過渡仍屬第一版小樣。Chrome 恢復仍 5／5／0；本次沒有瀏覽器恢復。Unreal 本次只有 baseline 查詢失敗，沒有維修／重啟／配置操作。可獨立完成的離線工作已完成；下一步待定位引擎與專案後驗100cm尺度、材質／UCX、固定鏡頭及WASD／遮擋／效能。無引擎路徑不能冒稱實機PASS，不安裝引擎或重試MCP掩蓋前置缺口。既有天堂來源盤點與 Unreal 對練設計保留如下。

---

# Previous Task: 天堂地形美術來源與 REA 復刻（2026-10-22）

## Objective / Authorization
使用者要求「用 REA MCP 復刻天堂的地形美術」，後續詢問能否從單機版 fork repo 取得可復刻基底。先依既定原版 PC 天堂／固定斜俯視方向核對來源，不混用天堂 II／M／W。允許本機必要研究與成果準備；沒有新增引擎安裝、外部寫入、付費生成或正式發獎／保存操作。

## Plan / Context
- [x] 載入 reverse-engineer-anything；實際呼叫 REA MCP binary_session，server 6.4.0／170 tools，Ghidra provider 可用，open=false。這是工具連線／可用性證據，不是天堂圖像已分析。
- [x] 核對既有資料：先前 classic 是伺服器 XP／掉落研究，沒有指定本次客戶端素材；本次有界安裝登錄／目錄查找未定位天堂客戶端，不宣稱整台電腦都沒有。
- [x] GitHub 唯讀核對 monkey1sai/classic @103e6f6c9dd83545959d8e87d3f59f8de1f40ef0 的 README、完整 tree、TextMapReader／L1V1Map；maps 為數值通行資料，不能代替地表圖像。
- [x] 平行唯讀來源研究與主控補證：tony1223/L1MapViewer @364fcff15ea019e5a9329170aaf7e245404ebba6 可解析 S32 圖層、抽 tile／匯出 PNG；完整 tree 只有一份 S32 測試檔與圖示，未附 Tile.idx／Tile.pak。PakViewer 為補充資源檢視工具。
- [x] 研究與可重用邊界記錄於 docs/research/lineage-terrain-20261022.md。完整 source 採直接閱讀，依 REA skill 分流，不把 source 研究標成 binary REA。
- [ ] 原樣地形美術復刻 HELD：缺少相容版本的客戶端地圖／tile 圖像來源。現有 fork 可支持規則與格式研究，不能從純通行資料恢復原版草地、石路與樹木圖像。取得目標版本及 Tile.idx／Tile.pak／map 後才可驗實際讀圖與 Unreal 重建；若改採原創風格重建則須明示為原創結果。

## Handoff Note
主控仍用自己的 codex/combat-greybox-20261021 worktree，保留所有先前候選。沒有下載或執行不明客戶端／viewer binary，沒有建立假的 REA Evidence ID、啟動 Unreal 或 Chrome；Chrome 恢復仍 5／5／0。下一步依來源報告處理素材缺口，不重裝已可連線的 REA，也不重做先前 Unreal 設計。正式獎勵與保存仍在後續階段。

---

# Previous Task: PR #6 合併與 Unreal 架構討論（2026-10-22）

## Objective / Authorization
使用者已選定 Unreal，要求先合併 PR #6，再使用 Superpowers 討論後續遊戲開發。本輪另明確核准從 private repo 完整 clone（含 LFS）到 `D:/agyGame/.local/pr6-merge-restore-20261022-01a15d50`。PR 合併與還原已完成；設計討論現已形成書面規格並通過獨立一致性審查，沒有新增移植實作或引擎安裝授權。正式獎勵與保存仍留下一階段。

## Plan / Context
- [x] exact base/head 的獨立原生唯讀 review ACCEPT，覆蓋 68 files，無阻斷問題；PR CI 三項 SUCCESS。
- [x] 使用者指定 clone 核准後完成獨立空 LFS cache 還原：67 封存檔、3 LFS 美術檔的 bytes/SHA256 全符，Git/LFS fsck PASS。
- [x] 刷新 head/base/checks/threads/protection 後正常 squash 合併；PR #6 MERGED，commit `410ffff40cb4185ee66ade2facb69a2dd39eb0d9`，fetched origin/main 可到達，tree 與已審 head 完全相同。收據見 `docs/qa/pr6-merge-20261022/README.md`。
- [x] main 的 AGENTS.md／交接.html 雜湊不變，既有本機候選與共享依賴保留。本機 main checkout 未快轉，只有 origin/main 更新。
- [x] 載入已安裝 Superpowers 6.4.1 的 using-superpowers／brainstorming；本次屬 architectural 討論，先共同確定產品方向，再形成規格與計畫。
- [x] 使用者確認 Unreal 原型方向：固定斜俯視、WASD 移動、滑鼠點選／Tab 切換敵人後以快捷鍵施技，依射程／視線／施法條件判定；第一個可玩版本選 A＝玩家對 AI 的劍士／法師對練。RO 六素質、WoW 3.3.5a PvP 節奏、天堂長期成長及遊戲內 AI 的既定分工保留。
- [x] `unreal_duel_preplan` 獨立唯讀方向 checkpoint ACCEPT，無阻斷問題；僅閱讀現有規格／source／tests，沒有執行測試或驗證 Unreal runtime。必要差異：舊單軸移動改為雙軸後須驗等速斜走與碰撞；新增選敵狀態及獨立多目標 Tab QA；角色施法 LOS、鏡頭遮擋與 HUD 可見資訊須分開定義；規則事件順序與 Unreal 實機驗收另行對照。
- [x] 同一獨立 reviewer 完成迴避／招架／增傷範圍增量 checkpoint，ACCEPT 納入討論，未核定係數。指出既有 FLEE 命中對抗不可再疊一次 AGI 迴避；新互斥攻擊結果與 RNG 需版本化；物理技能、控制／打斷、職業資格及增傷乘區須明定。使用者後續已明確選 A＝被動機率招架，保留既有主動防禦；不再重問此選擇。
- [x] 使用者「符合」確認具資格角色正面被動招架成功時，完整抵消該次可招架的近戰物理傷害。完成書面設計候選 `docs/superpowers/specs/2026-10-22-unreal-duel-design.md`，區分已確認產品方向與工程／數值預設。
- [x] `unreal_duel_preplan` 完成書面設計獨立唯讀 review；修正資源／CD 應在 cast-launched 才承諾的歧義後，有界複核 ACCEPT，無剩餘阻斷。最終 spec SHA256 `E7B6C78E7C23AF3FFE9F86BB7CFC561867ED77F55DC6BFD168AC2493878C92D0`；收據 `docs/qa/unreal-duel-design-20261022/README.md`。這是設計一致性審查，實作／Unreal runtime／平衡／舒適度皆未驗。

## Confirmed Product Decisions
- 使用者自述全 3D 鏡頭會造成頭暈；已確認原版天堂／RO 式固定俯視、隨角色平移可舒適遊玩。這是原型的舒適度依據，尚不是 Unreal 原型試玩結果。採固定斜俯視，原型預設關閉鏡頭旋轉／震動／動態模糊與戰中自動縮放。
- 移動以 WASD 為主，使用者明確希望保留走位技巧；不沿用主控較早的點地移動建議。
- 攻擊採選取目標後施放：滑鼠點選或 Tab 切換敵人，再按技能，仍受射程、視線、施法條件限制。地面範圍技／自由瞄準及最終角色美術形式尚未核定。
- 第一個 Unreal 可玩版本為單人玩家對 AI 的雙職業對練；真人多人連線非本切片完成條件。延續既有技能、六素質與 AI 研究，但 Unreal 的行為、效能及可聽音效需重新驗證。
- 使用者新增第一版需求：六素質須影響迴避、招架與增傷，已選定 A＝素質影響成功率的被動招架，保留既有主動防禦，不新增招架按鍵時窗；最新「符合」確認正面被動招架成功完整抵消該次可招架的近戰物理傷害。現有 TS 切片尚無獨立 dodge/parry 結果，不能當作已完成。書面設計提出劍士職業資格、DEX 招架、一次 AGI/FLEE 對抗、合併 30% 上限與主動物理技適用等可調預設，均為原創候選，尚未實玩證明平衡。舊公式與歷史規格保留。
- 正式獎勵、存檔、長期練功與掉落接合留下一階段。當前目標是完成 Superpowers 設計討論，尚未開工移植。

## Handoff Note
PR #6 是較早的 WotLK 來源工具／研究頁／P2 設計封存，不含本 worktree 後期灰盒、六素質實戰或雙職業對練。這些仍需在 Unreal 移植盤點中明確納入並保留既有測試／未驗缺口。實際 main protected=false，API 因 private 方案回403，沒有更改保護。Chrome 仍5/5/0，本輪沒有瀏覽器恢復。Unreal 引擎實際連線尚未重新驗證；先前 MCP 安裝記錄在下方，不當作連線完成。後續 MCP 新增／調整依使用者最新規範優先專案範圍，不自動搬移既有全域設定。

主控沿用自己的 `codex/combat-greybox-20261021` worktree。合併分支／delivery worktree 未獲刪除授權且屬另一交付 session；本 worktree 承載未提交候選，新還原 clone 保留驗證證據，均不清理。本輪書面設計已完成；後續開發順序為環境核對與鏡頭／WASD 舒適度小樣 → 基線規則移植 → 新操作與迴避／招架 → 三 AI／比較／實機驗收。尚無新 implementation plan 或遊戲實作；沒有新增 commit／push／PR／部署／引擎安裝動作。

---

# Previous Task: Unreal MCP 安裝（2026-10-21）

## Objective / Authorization
使用者最新要求改以 Unreal 作為遊戲引擎，先安裝 MCP。本輪僅完成本機 MCP 安裝／Codex 註冊與可獨立執行的連線協定驗證；遊戲移植、引擎下載、正式獎勵／保存與外部交付沒有執行。

## Plan / Context
- [x] Search-first：未找到適用的已安裝插件，採用社群 ChiR24/Unreal_mcp 0.5.30，固定 commit `b20b257cd771ce37fb6251a8f058a974baa4e851`；獨立安全審查 ACCEPT 本次離線啟動界線。
- [x] 安裝於 `C:\Users\IOT\.local\share\unreal-mcp\0.5.30`，保留 lockfile，禁用 lifecycle scripts；npm 完整性與 408 個 dist 檔案比對 PASS，npm audit 0 vulnerabilities。
- [x] 備份並原子新增 Codex `unreal-engine` 設定；隔離 cwd，bridge／metrics 停用，無 UE project。原設定語意與 ACL 保留；host doctor 0 fail，既有 warnings 保留。
- [x] 實際 MCP initialize／tools-list PASS，版本 0.5.30／23 工具／0 工具操作；原生 Codex 讀回與測試設定相符。完整紀錄見 `docs/qa/unreal-mcp-20261021/README.md`。
- [ ] 引擎連線 HELD：常見位置與有界專案搜尋未發現 Unreal／.uproject，已詢問自訂路徑；插件原始碼已備妥但未編譯／載入。現有 App 對話工具清單尚無 Unreal，不以 CLI 註冊冒稱會話已載入。

## Handoff Note
下一步先確認 Unreal Engine 版本／安裝路徑與 C++ 專案，必要時另行安裝引擎；插件啟用前必須設定 token 驗證、保持 loopback 並驗證未授權請求拒絕，才開啟 bridge。原瀏覽器遊戲候選與證據全部保留，Chrome 恢復仍 5／5／0，這次沒有瀏覽器操作。原 current_task bytes 保存於新 QA 的 inputs/current-task-before.md。主控沿用專屬 worktree，未建立新 worktree；既有未提交遊戲候選仍需保留。

---

# Previous Task: 雙職業攻防對練（2026-10-21）

## Objective / Authorization
依使用者最新明確委託，先更新入口與規格，再完成劍士／法師技能組、進攻／保守／誘騙三種AI對手及同成本六素質流派比較；完成確定性測試、獨立審查與可見Chrome實玩驗收。正式獎勵、保存、裝備卡片、連線對戰不在本輪。沒有push／PR／merge／部署／付費API授權。

## Plan / Context
- [x] 沿用本session專屬 `codex/combat-greybox-20261021` worktree，HEAD `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`；主控唯一writer，reviewer唯讀。214 tests基線PASS，入口與共用待修改檔bytes保存於 `docs/qa/duel-training-20261021/inputs/`。
- [x] Search-first：Extend PvpCombat self-resource效果、SpatialStudy swept位移；Compose既有profile、SixStatPolicy、frame clock，新增獨立DuelWorld／AI／session／UI，保留舊頁語意。
- [x] 獨立架構方向checkpoint ACCEPT，詳細規格 `docs/gdd/11_duel_training.md`；數值均明示本作original-design。
- [x] 唯一writer完成劍士8技能／法師9技能（各另有普攻）、三種AI與18局同成本比較；新增duel入口。236 tests／14files、build PASS。CLI四種職業配對共72局的完整事件已保存。
- [x] 獨立候選審查 ACCEPT；修正保守型柱側撤退及劍士佯退反打。保守撤退第2輪補到點停止，真空間6000ms測試及獨立三組位置重現PASS；該問題2輪已用完。
- [ ] 可見Chrome整體HELD：劍士控制／爆發／普攻／真實打斷／防禦／突進／集氣被反制／暫停繼續有部分操作證據；法師、其他AI、比較表與Console未完成。180樣本8.1FPS、p951016.5ms FAIL；隨後DOMSnapshot讀取逾時，已停止瀏覽器操作。
- [x] 候選、測試、原始觀察與先前證據保存於 `docs/qa/duel-training-20261021/`。正式獎勵與保存仍未接入。

## Handoff Note
先前效能失敗保留。使用者指出同時執行很多程序，仍僅為資源競爭假設；Chrome恢復總5／已用5／剩0，本次故障後未重試／重開tab／換工具／重啟服務。最後第09次讀畫面逾時，按鍵是否生效UNKNOWN；第10份stop紀錄保全錯誤。畫面證據在AI審查修正之前，最終候選不冒稱runtime PASS。音效可聽性、真正失焦自動暫停仍UNVERIFIED。恢復條件：使用者明確增加Chrome診斷／恢復範圍與額度，或接手提供相同候選的可見操作證據；主控接續法師、其他AI、比較表、Console、效能與音效。新增對練不是整份F1／M1核定；舊來源研究、manifest與測試不改寫。worktree仍承載未提交候選，未合併且驗收未完，保留由主控負責；未建立新worktree，未執行外部交付。

---

# Previous Task: 六素質接入實際 PvP 練習（2026-10-21）

## Objective / Authorization
依使用者最新要求，將 STR／AGI／VIT／INT／DEX／LUK 接入可操作 PvP，主控先操作測試，完成獨立審查與可見 Chrome 驗收。正式獎勵及保存不接。沿用本 session 專屬 `codex/combat-greybox-20261021` worktree；其他代理唯讀。無新增 push／PR／merge／部署授權。

## Plan / Context
- [x] 保全前輪入口 bytes 至 `docs/qa/six-stat-pvp-20261021/inputs/current-task-before.md`；最小基線 198 tests PASS。
- [x] Search-first：重用 RO adapter、合法配點帳本、StudyWorld、PvpCombat 與既有 Canvas UI；採用 v2 SPEC 11.2 的原創映射候選，獨立模式，不改來源研究身份。
- [x] `sixstat_review` 唯讀架構 checkpoint ACCEPT；新規格 `docs/gdd/10_six_stat_pvp.md`。
- [x] 主控實作新 opt-in policy、實際普攻／施法／傷害效果、配點預覽與戰外套用；有界純函式與整合回歸。
- [x] 最終214 tests／13files與build PASS；獨立程式及定向複審 ACCEPT、P3普攻LOS fixture已修；主控是唯一writer。
- [x] 可見Chrome STR／DEX、破擊普攻、防禦、夥伴及手動打斷、取消／移動與LOS拒絕已有AX／截圖證據。
- [x] 使用者再追加1輪：不傳visibility參數，可見Chrome新tab1345573796已成功開啟並保留；恢復總額5／已用5／剩0。
- [x] 本輪AGI／VIT／INT／LUK有界操作完成：普攻1458ms／VIT生命2568與受擊98／INT寒冰224與法力扣200／LUK普通101及暴擊152；最終Console error/warn讀回0。
- [ ] 效能FAIL／整體HELD：AGI、VIT、INT各180樣本60.0FPS/p9516.8ms；LUK同頁再現7.4FPS/p951000.1ms/180樣本，仍顯示visible/focused。根因未驗，已保全並停止恢復。音效仍UNVERIFIED。
- [x] 獨立唯讀QA審查ACCEPT：14候選＋35證據共49項、前輪37項均零漂移；接受有界功能結果及完整驗收HELD，沒有解除效能阻斷。收據見新QA的review.md。

## Handoff Note
既有來源實驗與歷史 QA 不改寫；新模式是 Runehaven 原創映射練習，不宣稱完整 F1／原作 runtime／多人連線。前一輪visibility失敗保留；本次追加1輪成功開頁，總5／已用5／剩0。功能操作補完但LUK局再次低FPS，依使用者要求已停止恢復，未改遊戲候選。頁籤1345573796保留，暫停於10.4秒；沒有人為重開／修改種子隱藏失敗。根因UNVERIFIED，不能歸因LUK、主機或Chrome。前輪manifest37項核對零漂移；其current_task歷史bytes對應 `docs/qa/six-stat-chrome-final-20261021/inputs/current-task-before.md`。本輪報告及原始證據見該目錄README；音效UNVERIFIED。worktree含未提交候選與必要證據，尚未合併故保留，主控負責；後續需新的明確診斷／恢復範圍及額度或使用者接手證據，不自動續試。正式獎勵保存仍不接。

---

# Previous Task: 來源復刻沙盒、六素質與 Jev 圖片驗收（2026-10-21）

## Objective / Authorization
使用者要求承接研究結果復刻到沙盒，以 Jev 作 AI 驗收並允許遊戲圖片；追加研究六大素質對物理／魔法等影響，以及 Jev 1.14 圖片／Box 能力與現有專案用途。保留 RO 六素質成長、WoW PvP 節奏的分工；正式獎勵與保存下一階段。使用既有隔離 worktree，無新 push／PR／merge／deploy／全域 Jev 設定授權。

## Plan / Context
- [x] 使用者授權建立空白 `.local/jev/.env`，已確認 Git ignore；使用者告知已填 key。只由 provider 內部載入，不印出、不讀回內容。
- [x] TypeSafe skill 已安裝；核對官方 images、box、Jev 1.14 release、HTTP API。圖片 header 固定 `TypeSafe-Danger-Zone-Images: true`，Box 固定使用 `jev-1.14.0`。
- [x] rAthena Pre-RE 六素質來源矩陣／邊界 fixtures：`docs/research/six-stats-20261021.md`；skill.cpp完整LF Gitblob補驗吻合。
- [x] `reconstruction_plan`獨立架構 checkpoint 後實作有界來源切片；採獨立frozen探針，不冒充FrostNova光環；RO六素質不自動混入WoW時鐘。
- [x] 最終198 Vitest、9 Node工具測試、build PASS；合法高素質+職業bonus缺陷已修並獨立複審ACCEPT；Jev client安全審查ACCEPT。
- [x] 可見Chrome恢復與本輪操作PASS：新tab1345573774，戰士打斷／防禦／攻擊、法師取消／反制、六素質邊界、冰凍組合、跨級餘額；可見DOM斷言和截圖保存。恢復總額3、已用3、剩餘0，本輪恢復成功。
- [x] Jev1.14真實圖片呼叫2/3次成功（435ms歷史、383ms新頁），辨識ready與開始按鈕Box；是MODEL_OBSERVATION_ONLY，不等於完整遊戲AI通關。

## Handoff Note
修改前任務入口 bytes 已保存於 `docs/qa/source-sandbox-20261021/inputs/current-task-before.md`。既有 WoW 研究與灰盒 QA 為歷史證據；新候選需新 hashes。Jev 僅給限定操作建議／視覺判斷，不執行模型程式、不替代規則判定。圖片外傳限本任務遊戲畫面；其他專案只研究建議，不傳其資料。產品／效能／可聽音效不得以 AI 信心或 source tests 冒稱 PASS。

本輪有界切片驗證完成，入口`http://127.0.0.1:5186/source-study.html`。尚未完成整體產品：六素質全部實際PvP映射、完整effectiveSpellInfo/資格/FrostNova破控、60fps與可聽音效、正式獎勵保存；原灰盒的歷史效能FAIL不因本輪新頁操作PASS而消失。新QA見`docs/qa/source-sandbox-20261021/README.md`；Jev能力與專案建議見`docs/research/jev-images-20261021.md`。

---

# Previous Task: WoW 戰鬥平衡、技能組合與升級研究（2026-10-21）

## Objective / Authorization
使用者明確指定 `reverse-engineer-anything`，並確認研究「戰鬥平衡、技能組合與升級」。沿用 WotLK 3.3.5a／AzerothCore commit `1b4717c9310a1e686064e63ebed1e80f1c61ced7`，完成可追溯來源規則、Runehaven 灰盒差距與後續驗證建議；此輪不修改玩法或接合正式獎勵／保存，不恢復前輪已耗盡預算的 Chrome 問題。

## Plan / Context
- [x] 核對 pinned source、既有 locks、主工作區與隔離候選；研究前任務入口 bytes 保存在 `docs/research/wow-balance-skills-leveling-20261021/inputs/current-task-before.md`。
- [x] 分工唯讀研究：`wow_balance_research` 查戰鬥平衡規則，`wow_skills_research` 查技能組合與天賦門檻，主控查升級並整合。
- [x] 對照來源、資料與灰盒，形成 `docs/research/wow-balance-skills-leveling-20261021/README.md` 與來源／天賦摘錄；10個完整source Git blob吻合、7個灰盒候選檔未變、歷史任務入口hash保全。
- [x] 獨立 `wow_research_review` 抽核來源與天賦資料；LearnTalent的command=false條件提醒已修正，最終有界研究交付ACCEPT。研究報告SHA256=`DA52CACB181A4F4CF7AC7831DDAE5B8CE3E35C6DAD14FF35EFF4C98D5D046CC4`。

## Handoff Note
適用 REA 技能明定完整 source 分析使用正常 repository 工具；本輪沒有使用者指定的 WoW client／server binary，原生 REA、原作 runtime 與勝率平衡仍未驗。既有 7 檔灰盒候選保持不變。前輪 QA manifest 的 `docs/current_task.md` hash 現對應本輪 `inputs/current-task-before.md`，不改寫歷史收據。前輪 Chrome/CDP 問題仍為 2 輪已用、0 輪剩餘；此次來源研究不增加其額度。

本輪來源研究交付完成；三主題的規則、範例與成長門檻已有有界答案，完整職業、有效DB覆寫、trainer學習與原生／平衡實玩仍依報告列為PARTIAL／未驗。建議後續固定一組合法角色技能依賴與平衡矩陣；未自動啟用技能、改升級制度或接合正式獎勵／保存。

---

# Previous Task: 可操作戰鬥灰盒（2026-10-21）

## Objective / Authorization
使用者要求「先更新任務入口，再完成可操作的戰鬥灰盒；做完獨立審查與可見 Chrome 實玩驗收，正式獎勵與保存接合留到下一階段」。本輪在 `codex/combat-greybox-20261021` 隔離 worktree，以 main `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f` 為基線實作本機可玩入口；不延伸成正式 C0、D01–D06 核定、獎勵／保存接合或新的 push／PR／merge／部署。

## Plan / Context
- [x] 核對 main 既有 `AGENTS.md`、`交接.html`，建立隔離 worktree；共享依賴保留。
- [x] 封存本次修改前入口於 `docs/qa/combat-greybox-20261021/inputs/current-task-before.md`；舊 QA 收據與歷史內容不改寫。
- [x] 重用 StudyWorld／RO profile／固定步進／程序音效，接角色選擇、移動繞柱、施法／取消／打斷／防禦、HUD 與 InterruptPriority。
- [x] 182 Vitest（新增10個接合測試）／3 tools／多頁 build PASS。
- [x] 架構 checkpoint 與獨立 source/session review ACCEPT；reviewer 獨立重跑新增10 tests PASS，候選7檔hash一致。
- [x] 可見 Chrome 以實際按鍵／滑鼠驗到主要功能，7張截圖與QA保全；失焦／恢復、碰撞、120秒終止已驗。
- [ ] 整體實玩驗收：60 FPS未達，音訊人耳證據未驗；不可宣告完整里程碑PASS。正式獎勵與保存留到下一階段。

## Handoff Note
驗收契約見 `docs/gdd/08_combat_greybox.md`，實際結果與限制見 `docs/qa/combat-greybox-20261021/README.md`。目前功能已實作、獨審ACCEPT，整體驗收 HELD：running rAF mean68.77ms／p95 216.8ms，paused對照33.33ms；未符合60FPS。CUA量測逾時/reset後，原target首次恢復失敗，獨立debugger診斷後最後一次同target恢復成功，但後續3秒Runtime.evaluate再次逾時，恢復預算已耗盡。無遊戲迴圈對照與最終效能樣本未取得，不可歸因或填PASS。診斷instrumentation已移除，7個source/test候選hash還原一致。下一步需恢復健康Chrome控制與明確新增本問題重試額度，再依同條件短測隔離效能原因／補音訊證據；沒有授權外部交付。

先前 PR #5 已合併及本機清理完成，後續結果見主工作區 `.local/early-validation-cleanup-20261021/result.json` 與該目錄 archive；以下為歷史提交時的快照，不把未勾選舊項目視為本輪仍未完成。
---

# Previous Task: PvP 來源工具、研究頁與 P2 設計交付（2026-10-22）

## Objective / Authorization
使用者明確要求「先commit push openPR」；交付目的地為既有 private `monkey1sai/runehaven-ro`，以最新 `origin/main` 為 PR base。授權包含本任務成果的本機整合、必要檢查、獨立審查、commit、普通 push 與建立 PR；不包含 merge、deploy、公開切換、付費、新來源 ZIP 取回或 P2 產品方案核定。

## Plan / Context / Handoff
- [x] 確認 main／遠端 base `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`，另建專屬 `feat/wotlk-pvp-source-delivery-20261022` worktree。原 detached 候選與 main 的 `AGENTS.md`／其他未追蹤檔保持原狀。
- [x] 比對舊候選與 main；保留 main 已採用的 PvP core eligibility／movement 擴充、A0／S0、Vite 6.4.5 及來源檔 bytes 保護。補入缺少的研究頁、工具閉包、GDD 與原始 QA 證據，納入使用者先前要求的產品定位。
- [x] 整合版本 174 Vitest／23 tools／10 Python／三入口 build PASS；607 份既有離線來源核對 PASS、無新增來源取回；67 個封存輸入 byte-identical，三個 main 保留輸入已記錄。`git lfs fsck` PASS。
- [ ] 獨立完整 diff review、完成 commit／push／open PR，讀回完整 SHA／PR 與 checks 狀態。

歷史 P1／P1b runtime 與 P2 設計 review 保留其原始版本與狀態；本次 commit／PR 授權不將 P2 `ownerApproval=PENDING` 改成產品核定。原候選任務檔另存 [source-current-task.md](qa/pvp-delivery-20261022/source-current-task.md)，本次檢查與範圍見 [交付紀錄](qa/pvp-delivery-20261022/README.md)。下方完整保留 main 原任務歷史。

---

# Previous Task: A0／S0 PR、CI 與 main 合併（2026-10-21）

## Objective / Authorization
使用者明確要求將 `feat/early-validation-20261021` 建立 PR，確認 CI 通過且無阻斷問題後合併到 `main`。目的地限 `monkey1sai/runehaven-ro`；普通 push／PR／squash merge 已授權。保留其他 worktree 與 main 既有修改；不含部署、分支刪除、權限變更或 C0／D01–D06 核定。

## Plan / Context / Handoff
- [x] 重新核對 origin/main `248031de62c35cafa3611e9de612903ae9e2b3be` 與已推送候選 `cb423d9b02e8a427075ec1e56d746b182a93199f`，writer 乾淨、無同分支既存 PR。
- [x] 沿用同一產品版本的雙軸 ACCEPT、172 Vitest／3 tools／build、Chrome storage 實驗與全新空 LFS cache 還原 PASS；不將技術實驗當成完整遊戲驗收。
- [x] PR #5 已建立；第一輪 Windows／data-repro PASS，Linux 因 Vite 6.4.3 高風險 advisory 在 audit gate 失敗。Vite 固定升至 6.4.5，隔離安裝後 audit 0／172 tests／3 tools／build／Chrome storage PASS，詳見 `docs/qa/early-merge-20261021/README.md`。
- [ ] 修復後精確 PR head 的獨立審查、全部 CI、討論、遠端規則及 mergeability；沿用原始失敗與重試計數，未降低 CI 門檻。
- [ ] 以綁定完整 head 的普通 squash merge 合入 main，讀回 MERGED／base main／merge commit，fetch 後驗證 ancestry。

前輪補充 validation.json 中 `docs/current_task.md` 的歷史 hash 對應 `docs/qa/early-merge-20261021/current-task-before.md`；舊收據不改。最終 PR／CI／合併結果保存在本次對話、PR 及 `.local/early-merge-20261021/`，此提交前入口不預宣稱成功。下方「PR／merge 未授權」為當時歷史，已由本次使用者明確指示取代。

---

# Previous Task: A0／S0獨立審查與已授權分支推送（2026-10-21，Codex接手）

## Objective / Authorization
依使用者指定的 Runehaven handoff 接續：以 base `248031de62c35cafa3611e9de612903ae9e2b3be`、候選 `cf374d97f0a39ac084fe315c2b4e705c33344156` 完成 Standards／Spec 兩路原生唯讀獨審，核實並修正本次範圍內問題，再普通推送 `origin` 的 `feat/early-validation-20261021`。沿用已授權工程、commit／push 與最新 subagent 獨審要求；不含 PR、merge、deploy、C0 或 D01–D06 核定。

## Plan / Context
- [x] writer 分支、exact HEAD、乾淨 index／工作樹與 origin 目的地已核對；保留 main 及其他 worktree。
- [x] fresh-context、唯讀、無 fanout 的 Standards／Spec 初審；由 Codex 原生 collaboration 工具執行，兩軸初判 reject，各自報告保留。
- [x] 主控單一 writer 核實並修正 recovery 競態與 job 型別問題，補事件 ruleRefs／最早合法反制證據；172 Vitest／3 tools／build／實際 headless Chrome storage 檢查 PASS。
- [x] 本輪 disposition 與原始紀錄保全結果另存 `docs/qa/early-review-codex-20261021/`。
- 最終 exact-head 複核、普通 non-force push、遠端 SHA／獨立空 LFS cache 還原及 CI 狀態，依本次對話與 `.local/early-review-codex/delivery.json` 的後續交付收據核對；此提交前記錄不預先宣稱完成。

## Handoff Note / 歷史狀態更正
下方與既有 QA 收據保留原樣。其中 no-new-review 已由使用者最新獨審指示取代；先獨審再推送是最新工作順序，不是額外建立所有 feature branch push 的門檻。先前 Pi 的 native-tool exposure 問題不表示本次 Codex 缺少原生 subagent。本對話已實際呼叫 REA `binary_session`：6.4.0、170 tools／6 prompts、client/catalog aligned；無分析目標，亦不把連線當成 A0/S0 的 REA 分析或 runtime parity。初審後目前為第一批修正；其他候選的歷史失敗／UNKNOWN 預算不重設也不挪用。原作者 tests/runtime 與獨審判定分開；CI 未觸發維持 NOT_RUN。

---

# Current Task: A0／S0本機checkpoint提交；push受獨審門檻暫停（2026-10-21）

## Objective / Authorization
使用者「提交,推送」授權目前feat/early-validation-20261021的本機提交與對origin同名分支推送；不含其他worktree、PR／merge／部署或新review。依現行必要獨審門檻，先形成可回復的本機checkpoint；push仍HELD，不以草稿／備份改名繞過。

## Plan / Context / Handoff
A0、S0程式與QA證據拆開提交；精確結果見docs/qa/early-validation-checkpoint-20261021/README.md與Git歷史。原105個artifact與receipt已核對零漂移、327受保護檔不變，重新164 Vitest／3 tools／build PASS。原作者receipt不改，原current_task bytes另存checkpoint inputs並以preflight記錄對應；下方保留當時未授權commit的歷史敘述。

下一步push缺適用獨立review；既有no-new-review限制與native工具未暴露仍成立，不啟動fallback模型、不重設預算、不要求不存在run的receipt。沒有remote mutation／CI；本機commit不是產品核定或merge-ready。

---

# Previous Task: A0架構／S0保存技術實驗（2026-10-21）

## Objective / Authorization
使用者「依照spec 開工」授權v0.3.1 A0/S0本機實作與驗證；C0及D01–D06不因此核定。新worktree feat/early-validation-20261021，base248031d。不stage/commit/外部Git/deploy/安裝/新review。保存僅study namespace。

## Plan / Context
見docs/superpowers/plans/2026-10-21-early-validation.md；固定輸入docs/qa/early-validation-20261021/inputs/v031。採用15個封存source/tests/lock bytes，原source與main保全327檔；基線134 Vitest/build PASS。
- [x] A0真RO profile/私有book → core/geometry/clock/BT，五案作者證據；direct/30/60/144Hz full snapshot一致。
- [x] S0領域真repository/coordinator、fault/recover/death，四案及stale generation/revision反例。
- [x] S0真IndexedDB/雙頁Web Locks互斥，Chrome155實驗PASS；不代表正式保存採用。
- [x] 164 Vitest／3 tools／build PASS；真LOS及receipt mutation被assertion抓到。原始失敗保留。
- [ ] 必要獨審HELD（新review未授權，native tools未暴露），不能自證整體A0或產品完成。

## Handoff Note
目前實作及本機實驗見docs/qa/early-validation-20261021/README.md及validation.json；所有新檔未提交，產品main入口未接study。下一必要交付步驟是適用獨立唯讀審查，受既有no-new-review／tool exposure限制而HELD；不藉此擴C0。舊classic review HELD/NOT_STARTED與未知budget不重設。不等待完整內容，也不修改來源取消GCD語義。本次local logs與rulings在.local/early/progress.md。以下保留歷史交接，不沿用其已失效外部授權。

---

# Previous Task: A／B 收斂成果 commit／push／PR 交付（2026-10-20）

## Objective / Authorization
使用者回覆「ok」，同意前一則具名提議：commit、push並建立PR；**不包含merge、auto-merge或M1**。沿用隔離分支fix/ab-review-convergence-20261020與base 696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd。保留原A/B、所有原receipt／reviews、main dirty AGENTS與交接.html，不改產品、套件／lock、Actions、安全設定或規格核定。

## Plan / Handoff
- [ ] 重新執行33項Node檢查、main25／3工具／build；新restore重跑199payload、候選136／23工具／source／build，不覆寫原證據。
- [ ] 核對原23個review inputs的SHA不變、原始34 source records／14 logs／16 protected main檔／185 candidate檔；只stage具名docs，讀完整staged diff後commit。
- [ ] 綁定既有雙軸review到完整commit SHA，做有界唯讀交付覆核；不把作者測試當reviewer獨立重跑。
- [ ] 正常push任務分支，開往main的PR；以同head必要CI與實際API讀回報告，另以空LFS cache clone核對資產及可攜檢查。
- [ ] 回報PR／完整head／checks與未完成項，停在PR OPEN，等待另行merge授權。

此段為提交前固定交接；commit後的實際PR URL、head、CI與clone結果以該PR說明／comment及本輪.local/ab-delivery-20261020收據為準。以下收斂文件中的「未commit/push／本地／PENDING_REVIEW」是各自封存當時的狀態，不為了交付改寫已審bytes。owner核定仍PENDING、M0仍PARTIAL、M1未開始。

---

# Previous Task: A／B 本地收斂已完成／雙軸ACCEPT_SCOPE（2026-10-20）

## Objective / Authorization
使用者要求「你對A,B做審查與收斂」。以main `696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd`為固定基線，唯讀凍結A/B實際dirty檔與證據，在本隔離worktree整合／補漏／測試；本輪不自動commit/push/PR/merge、產品實作、來源下載、部署或刪除既有資料。原A/B與B的timeout HELD receipt不改寫。

## Plan
- [x] 建立writer `.worktrees/ab-convergence-20261020` / `fix/ab-review-convergence-20261020`，固定base與具名task-a/task-b。
- [x] 唯讀初審與hash凍結：A核心gate符合GD-T1；B缺receipt／ignored logs為交付阻斷，共用入口是主控整合缺口，原16工具披露正確但留完整套件缺口。詳細Standards／Spec分軸見docs/qa/ab-convergence-20261020/INITIAL-REVIEW.md。
- [x] 本地匯入非重疊A/B檔，補B新receipt、原14個stdout/stderr的非ignored文字副本／原SHA映射，原B的HELD/no-final仍保留。交付檢查先RED 6/6失敗、補完後GREEN 6/6；新verifier正常／負面12/12、A設計15/15，合計33 Node tests PASS。
- [x] 新建自有archive副本與兩個restore，SHA仍c309573535cc6427908bffe9e094ac07b41a750f9f50c7521a7045f618e62a89；199payload／6407408bytes、208members核對。新候選136 Vitest、完整23 tools、6blob8span source check與build PASS；main25／3／build PASS，原資料不動。
- [x] 最終Standards／Spec兩個新唯讀context並行：bundle `251861f4a4e10d8c4ba508a49195dd9d8a11b1a247f3f215cff7e53c388b6905`，兩軸ACCEPT_SCOPE、最終各0 finding；gpt-6.1-sol/xhigh均完整回覆退出0、無逾時／fallback、輸入無漂移。不是整份SPEC或owner核定，也不是reviewer獨立重跑tests。
- [x] 統一入口docs/specs/README.md；完整收斂報告docs/qa/ab-convergence-20261020/FINAL-REVIEW.md、B收據docs/qa/m0-portable-20261020/receipt.json。所有結果只在此worktree，未commit/push/merge；A/B原工作樹與B timeout receipt不改寫。
- [ ] owner D01–D06、天堂版本／合法來源與素材權利、異地目的地／新機restore、F1/DB/rebind runtime仍待；M0仍PARTIAL，M1未開工。

## Ownership / Handoff
本worktree為唯一收斂writer；原A=`spec-rebind-p2-20261020`、B=`m0-portable-20261020`、舊coordinator與其.raw/logs只讀。docs/specs/three-foundation-v1、原reviews bytes、src/tests/tools/package/lock/AGENTS/Actions不改。允許在本輪ignored scratch建立新的測試fixture並使用既有suite對其自行產生的temp fixture做正常teardown；這不授權刪除任何原檔／既有archive／worktree。

---

# Previous Task: v0.2.1 未核定文件存檔交付，merge後兩個並行writer（2026-10-20）

## Objective / Authorization
使用者本chat明確要求「commit push merge之後，開兩個agents並行work」。本輪先交付既有docs候選／審查／M0紀錄：經短期分支PR、同head必要CI、適用獨立唯讀交付審查及正常squash merge至main。不是產品／規格核准，不關GD-T1，也不把CI當runtime。沒有force/admin/auto-merge、公開／付費／部署／刪分支／刪worktree授權。主checkout的AGENTS dirty與交接.html、原候選保留。

## Plan / Handoff
- [ ] 明確stage docs路徑，重新執行文件14測試、main25／3工具與build，讀完整staged diff；commit/push任務分支、建立文件存檔PR。
- [ ] 獨立唯讀exact-head交付審查只判斷「可否保存未核定文件與finding」，不改寫兩職能設計退修；必要CI、threads及遠端實際保護以讀回為準。
- [ ] 條件齊全才正常squash merge，確認PR=MERGED、merge SHA可由origin/main到達；不預填未發生結果。
- [ ] merge確認後才啟動兩個新隔離writer：A修GD-T1（pendingDurableBatch）及新候選身份；B補M0可攜還原證據／來源缺口，檔案ownership不交疊。

## Constraints
兩個writer分開worktree、沿用目前模型／thinking、只收各自具名上下文，不聯絡／resume既有session，不擅自push/merge或修改產品。A只寫新版SPEC文件工作包，B只寫獨立M0保全工作包；主控維護交接並整合。M1產品實作與D01–D06核定仍不在本輪範圍。所有舊檢查與review receipts保留其精確版本與歷史狀態。

---

# Previous Task: SPEC v0.2.1 修訂與 M0 盤點／仍待一項 P2（2026-10-20）

## Objective / Authorization
使用者於本chat同意「SPEC修訂＋M0盤點」。本輪只寫隔離worktree的docs與其ignored scratch；保留v0.1.0與原始findings。沒有產品、package/lock、generated、AGENTS或其他writer修改，沒有commit/push/PR/merge/deploy；沒有核准F1或開始M1。

## Plan / Actual
- [x] 固定main/origin/main `2e78892d8da58ee8dfb0caaf37cae4729045f335`；writer `.worktrees/spec-revision-m0-20261020` / `docs/spec-revision-m0-20261020`。
- [x] 文件計畫與RED→GREEN記錄：初修10項缺口檢查，覆核後增加4項；最終14個設計參考測試PASS、21組文件檢查、56需求／44組AT。它們不是F1／IndexedDB產品測試，且未覆蓋剩餘GD-T1。
- [x] 保留原v0.1七finding，建立v0.2.0；雙職能退修後一次針對性修至v0.2.1，補mode、death、rebind、DR。
- [x] M0作者實測：52檔產品與Q1讀回；185檔4,357,138bytes raw backup＋restore；AC6完整blob／8excerpt；RO ETL本機重現。main 25 Vitest＋3 tools＋build PASS，還原候選136 Vitest＋23 tools＋build PASS；原候選沒跑測試／安裝。
- [x] 兩輪獨立新Pi context沿用gpt-6.1-sol/xhigh，四份完整最終報告、退出0且未逾時。最後精確bundle `38be60c41e35d7c0970c1256ab3dcc921e4a7de6173522a5575b59a289729e4f`：研發ACCEPT_DESIGN_REVISION（針對四缺口），總監CHANGES_REQUESTED。
- [ ] **GD-T1 P2未關閉**：design-checks.mjs的canRebind漏檢pendingDurableBatch，與CONTRACTS要求不一致。已達有界修審額度，本輪不繼續第三回合，也不自證CLOSED。
- [ ] owner指定版本／digest核定D01–D06；天堂來源版本／合法artifact、持久異地保全與M1授權仍待。

## Context / Handoff Note
入口 `docs/specs/three-foundation-v2/README.md`；精確狀態 `REVIEW-STATUS.md`；原報告／session／模型／hash／退出在reviews/round-02及round-03-targeted，receipt為準。作者main/v1／候選hash保全與底座tests不能替代reviewer獨立重跑或runtime。

主checkout AGENTS.md dirty與交接.html、v0.1全14tracked檔及原候選185檔已核對保留；最新產品定位不因新worktree的較舊AGENTS而撤回。本輪backup只在本機ignored .local/m0，未異地備份，無刪除／搬移。瀏覽器、FPS、人耳、候選Python、原作artifact REA、F1/M4 runtime與十萬玩家模擬NOT_RUN。

下一個小工作包先針對GD-T1補RED→GREEN、標新candidate身份，再處理owner核定；不能直接開始M1。規格仍CHANGES_REQUESTED，以下保留歷史紀錄。

---

# Previous Task: SPEC／退修報告提交與 origin/main 文件存檔（2026-10-20）

## Objective / Authorization
Owner在本chat明確要求「commit push to origin main」。本次範圍只包含docs/specs/的完整草案、作者自檢、兩職能退修報告與本交接；不混入主checkout的AGENTS.md或其他writer的產品候選。依既有main＋短期分支＋PR流程交付，不直接push main、不force/admin bypass、不刪分支或worktree、不部署。

這是保存**未核定、CHANGES_REQUESTED**文件，不是修正或核准F1／獎勵／存檔契約；既有P1 finding仍阻擋相應產品實作。只有文件存檔範圍適用審查、必要CI及實際遠端規則均滿足，才正常PR合入main；失敗則保留已push分支與PR並回報，不能藉「存檔」冒充核准規格或略過失敗檢查。

## Plan / Handoff
- [x] 新增docs/specs/入口，明示草案退修狀態與歷史validation的範圍；9個凍結檔及兩份原始報告hash無漂移。
- [x] 明確stage並讀完整diff；15個spec檔的連結／JSON／草案關閉旗標／憑證型態掃描與whitespace PASS。本工作樹npm ci、25 Vitest、3 tools及build PASS；沒有產品或依賴版本變更。
- [ ] 建立docs commit、推任務分支、建立文件存檔PR；同head文件交付審查／CI／threads結果以實際PR和.local/delivery/讀回為準，本提交不預填尚未發生的結果。
- [ ] 條件滿足才正常squash merge至main並讀回；否則具體列HELD。main保護本次GET實際403（private方案限制），branch讀回protected=false；不改public/方案/保護以繞過。主工作區AGENTS dirty保留，沒有實作／規格批准或遠端刪除授權。

---

# Previous Task: 遊戲總監＋研發主管獨立 SPEC 審批（2026-10-20）

## Objective / Plan
使用者明確要求指派兩職能審批前一輪SPEC。凍結 `docs/specs/three-foundation-v1/` 的固定輸入，兩個全新Pi唯讀獨立context並行審查：遊戲總監（producer）檢視產品/三系/PvP決策/長期體驗；研發主管（lead-programmer）檢視狀態/公式/儲存/接口/測試與開發順序。

- [x] 凍結18輸入及授權封套，bundleDigest=8b4e583276975a5ff82d646bf76a00ec1b63d11312dac04eefe89d725884d6d7；期間不修SPEC，結束讀回無漂移。
- [x] 依Pi官方獨立子程序方式並行派發，繼承openai-codex/gpt-6.1-sol及max；首輪read-only讀取逾300秒未出結論，保留HELD。一次有界重審提供同18份完整逐行輸入並禁全部工具，不改模型/範圍；未安裝框架、不改全域設定/憑證、不聯繫既有threads。
- [x] 兩份完整內容均CHANGES_REQUESTED：總監GD-01/02為P1、GD-03為P2；研發RD-01/02/03為P1、RD-04為P2。總監正常退出；研發最終stop及全文已收到，但程序收尾逾420秒，原HELD與退出1完整保留，不冒稱正常完成。
- [x] 原始報告、輸入manifest、receipt與彙整保存docs/specs/three-foundation-v1/reviews/2026-10-20-round-01/。主控另核對反例定位/紙面數值，非新增獨立審查；owner approval仍PENDING，無修稿/實作/遠端授權。

## Context / Handoff
原生define_subagent/invoke_subagent工具未暴露，但本機Pi0.85.1官方subagent示例支持新Pi子程序隔離context；本次使用者已明確授權兩個角色審查。這不是繞過缺少原生跨session傳訊的CLI resume／SDK代送。原遊戲程式與主checkout dirty保留，工具配置前任務仍保留其暫停交接。已收到兩份退修內容；完整摘要見reviews/2026-10-20-round-01/SUMMARY.md。下一步若獲修訂範圍，先關閉跨戰重載成本、reward receipt重試順序、同刻phase與F1對抗驗收等P1，再以新version/digest覆核；不把本次指派審查當作已授權修稿或產品開工。

---

# Previous Task: 三系複合基底完整開發 SPEC（2026-10-20）

## Objective
依本次使用者明確需求，設計可用於後續遊戲開發的完整 SPEC：WotLK 3.3.5a/AzerothCore 負責戰鬥決策與反制；RO 負責六素質、職業/技能/裝備/卡片成長；天堂負責長期練功、常規收益與稀有掉落期待。AI 同時涵蓋開發創新與遊戲內角色/事件。

## Plan
- [x] 讀取 AGENTS、CONTRIBUTING、Git workflow、目前來源與 P2 審查設計，核對遠端 main 與本機固定點。
- [x] 建立唯一文件 writer 隔離工作樹 `.worktrees/three-foundation-spec` / `docs/three-foundation-spec-20261020`，base `82b1644f081dd23d993139a12084dfb1487d86f7`。
- [x] 交付總 SPEC、資料/模組契約、可計算候選配置、驗收矩陣與分期工程計畫：docs/specs/three-foundation-v1/。
- [x] 作者自檢20項PASS：56需求唯一且全部覆蓋34組AT、相對連結、JSON、兩build成本/量值、一次取整、掉落分位、RNG golden、F1時序數學域與跨戰狀態邊界。52產品檔與Q1設計hash只讀核對未漂移；node語法與diff whitespace PASS。

## Context
- 只設計文件；不改 src、tests、package/lockfile、generated、AGENTS、看板或其他 writer 檔案，不做 push/PR/merge/deploy。
- 主 checkout 的 AGENTS.md dirty 修改保留；最新方向以本次 user 與已載入 AGENTS 為準，不因隔離工作樹中的較舊 AGENTS 缺節而捨棄。
- WoW/RO/天堂三系不是全量 REA 已完成；REA 安裝與自製測試檔反編譯通過不代表原遊戲規則已逆向。來源閱讀、資料匯入、artifact REA、runtime、原創映射分列。
- 現有 PvP/P1b/P2 候選在另一個 detached dirty worktree，未進 main。只能引用核對過的文件/manifest，不覆蓋或搬移該候選。
- P2 Q1 仍待核定，不能把本次「要求完整 SPEC」當作既有 Q1 量值、正式 PvP 模式或新係數已批准。
- 此 session 無可用 define/invoke_subagent 或獨立 reviewer 工具；不偽稱多職能代理/獨立審查完成。新公式/存檔契約交實作前仍需獨立唯讀 review。
- Windows 工具配置已完成的測試與剩餘待辦保存在 `C:/Users/IOT/.local/share/pi-workbench/current-task.md`；本次優先切換至使用者新 SPEC 要求，沒有宣稱工具配置全部完成。

## Handoff
本節與 docs/specs/three-foundation-v1/ 為本次唯一 writer 範圍。已完成完整設計草案與自檢；入口README.md，主檔SPEC.md。候選配置SHA256=9dfd4d7085fa4889442cd9ebf4d0025a962113179f5307e68705b8505e8ad708。新增F1/經濟/存檔為未核定原創；下一步是D01–D05核定與適用獨立唯讀review，再依M0–M6拆工，不自動開工程。此設計交付不宣稱產品已實作、全系已平衡、原作REA、multiplayer/runtime/FPS/人耳已驗收。未commit或遠端操作；原main與其他writer未改。

---

# Previous Task: Runehaven RO — Git 規範、初始化與 GitHub 交付

## 本次目標與完成條件（2026-10-16，來源：使用者本次明確授權）
- 名稱：Runehaven RO（盧恩棲地）；GitHub repo：`monkey1sai/runehaven-ro`，預設 private。
- 保存目前底座、資產與校準證據；建立 Git/LFS、開發規範、PR 模板與 CI。
- 初始 main 快照為唯一 bootstrap 直接提交例外；治理變更在隔離 worktree/任務分支整合，經獨立審查與必要 checks 後交付 main。
- 使用既有 gh/provider 認證；本次授權涵蓋新 repo 建立、commit/push/PR/合併與採納建議的 repo 設定。不授權其他 repo 寫入、公開切換、部署、購買、破壞性刪除或全域安全變更。
- 完成以 GitHub 同一 head、CI、設定讀回與乾淨 clone 的 Git/LFS 還原證據判定。主分支保護若受方案/API 限制，須回報實際狀態，不把文件當 enforcement。

## 本次進度
- [x] 確認尚未初始化 Git；gh 登入帳號為 monkey1sai；repo 名稱未存在。
- [x] 盤點美術：3 張 runtime PNG 約 5.15 MB，納入 Git LFS；QA 截圖以一般 Git 保存。
- [x] 建立初始快照 `afb1786a1b454d605b5452384f6d73b47ad49889` 與隔離治理 worktree `.worktrees/github-bootstrap`。
- [x] 完成規範、CI 與固定版本的 rAthena source 下載/雙雜湊換行驗證；24來源檔與3生成檔一致，25 Vitest＋3工具測試、build PASS。
- [x] 獨立審查、本地驗證與GitHub PR/CI/設定讀回；修補head `ad011968b954e975dfb0f0cb842eb540ae698b54` 的三項CI PASS。保護為HELD_PLAN_LIMIT，未冒稱啟用。
- [x] 乾淨clone＋獨立起初為空LFS storage還原三張圖，長度/SHA256全符，共5,147,205 bytes；clean npm ci/build PASS。
- 最終正常合併、main同步與合併後CI由交付末段執行，結果以PR #1事件、GitHub Actions及本機 `.local/github-delivery-final.json` 完整SHA讀回為準；本提交不預填尚未發生的合併結果。

## 本次 Context / Handoff
- 既有 sandbox launcher 啟動前失敗；窄 host fallback 可用，不變更 sandbox/ACL/ownership。
- GitHub 已解析來源 e985006 為完整 SHA `e985006171d2eb320ee512a653f4c83aea3d81b6`；仍須逐檔與舊 manifest 比對，才可宣稱來源內容一致。
- 主控負責唯一 writer 與交付；必要風險審查使用獨立唯讀 reviewer。Jev 工具未在本 session 可用，採 native 靜態角色，不外傳任務給其他路由服務。
- 來源診斷：YAML原始bytes符合manifest；LICENSE/C++在既有Windows來源為CRLF，公開commit為LF。source-lock明記12項upstream LF hashes，下載先驗LF再明示轉CRLF並驗舊manifest。交付LICENSE輸出統一LF；不變更歷史來源雜湊。
- 外部操作的具體範圍見 `docs/agents/github-delivery-authorization.md`。本文件為候選準備checkpoint，後續遠端狀態須讀GitHub PR/Actions與本次最終交付證據，不能由未勾選步驟推定操作完成。
- 新repo已private建立、bootstrap main已推送、治理PR為 `https://github.com/monkey1sai/runehaven-ro/pull/1`；初始CI三項PASS後發現既有依賴告警，已固定Vite6.4.3/Vitest4.1.11並本地重驗25+3/build PASS、audit0，待最後head的CI。
- GitHub protection PUT實際回403（private需要Pro或公開）；保留private且不付費，遠端強制保護未啟用。詳見 `docs/qa/github-setup-status.md`，不可宣稱文件=protection。
- 以下保留先前校準歷史；歷史 PASS 不替代本次 GitHub 交付驗收。

---

# Previous Task: rAthena Pre-Renewal 資料與公式校準

## 本次 Objective / 完成條件（2026-10-16，來源：使用者本次委託）
- 從 `D:\rathena-ref` 實際 YAML 建立可重跑、可查核來源的 ETL；匯入屬性四等級、武器體型、現有代表魔物與七職業資料。
- 校準 HIT/FLEE、VIT 軟防、CRI 抗性與指定五項技能；UI 消耗、戰鬥結算共用規則。
- 執行來源一致性、Vitest、TypeScript/Vite build 與可見瀏覽器互動驗證；缺證明示，不宣稱完整 rAthena 引擎相容。
- 不同來源：rAthena 是開源模擬伺服器，本次為 source/database 對照；不是 REA 逆向，也不把此 fork 等同 Gravity 官方伺服器。

## 本次 Plan
- [x] 盤點目前來源、測試與工作區。`D:\agyGame` 非 Git repository，無 Git head/dirty/worktree 證據。
- [x] 核對 YAML loader、公式與技能 source，保存來源雜湊及 GPL 授權註記。
- [x] 建立 ETL、接入資料與技能/公式規則、加入回歸測試。
- [x] 執行資料重現性、25/25 測試與 TypeScript/Vite 建置，全部 PASS。
- [x] 可見 Chrome 驗證 Canvas、戰鬥、素質/技能/裝備面板、狂擊5→6消耗跳階與車重控制。音訊context running；人耳/FPS/MVP全程平衡未驗，詳見 QA。

## 本次 Context / Handoff
- 交付結果與全部證據範圍：`docs/qa/pre_re_calibration_report.md`、`docs/qa/pre_re_validation.json`；本次校準已實作，不代表完整引擎或60fps驗收完成。
- 來源進一步修正 Prompt：CRI千分率實為 `10+trunc(LUK*10/3)`，Flee2千分率=`10+LUK`；Cart有二次Neutral屬性修正；Pre-RE暴擊不乘1.4。
- 最終 checks 因 sandbox啟動器故障，以窄host fallback PASS；未改全域保護。獨立QA修正後僅覆核主控提供的實際片段，未重新全檔讀取或獨立重跑。
- 本次啟動的Vite保留在 `127.0.0.1:5173`。後續若擴大至全量魔法/精煉/卡片/AI或MVP平衡，需另行定義可觀察驗收；不把它們默認為本次已完成。
- `D:\rathena-ref` 可唯讀；Git version 查核被 dubious ownership 保護阻擋，保留保護，不採用 safe.directory 例外。使用者提供的 commit `e985006` 暫為未驗證版本標籤，以 source SHA256 為本次可定位證據。
- 工作分工：主控單一 writer 負責公式/技能/應用整合；lead-programmer 子任務只寫 ETL/generated 與對應測試；game-designer 唯讀核對 source。
- 以下保留先前交接紀錄，歷史完成勾選不代表本次校準已完成。

---

## Objective
針對目前 `D:\agyGame` 建立的 RO 單機基礎底座進行全面性源碼級真偽查核（比對 `D:\rathena-ref` / `monkey1sai/rathena`），整理核心差異並生成給 Codex 接手的專業交接 Prompt，確保底座數值與邏輯完全對齊正統 rAthena Pre-Renewal 規範。

## Plan
- [x] 初始化 7 大遊戲開發創作團隊 Subagents 與專案目錄結構
- [x] 建立 RO 單機原型系統與 UI/沙盒介面
- [x] 拉取 `monkey1sai/rathena` 原始碼 (`D:\rathena-ref`) 進行真實架構對照
- [x] 查核並釐清「REA 逆向」之誤稱（確認當前版本為手工模擬與近似值，而非 REA 反編譯產物）
- [x] 完成核心差異對比分析（素質、公式、魔物血量、屬性修正、技能倍率）
- [x] 產出專案交接 Prompt 給 Codex CLI / Codex Agent

## Context & Thoughts
### 查核與對比核心發現：
1. **逆向事實釐清**：
   - 專案未曾對 RO 執行檔進行 REA 逆向，現存檔案為手寫 TS 近似值。
   - rAthena 為開源 C++ 伺服器，標準做法應為「資料庫提取與解析器對接 (ETL)」，而非逆向工程。
2. **公式混用 (Pre-RE vs Renewal)**：
   - 目前 `roFormula.ts` 混入了 Renewal 的 HIT / FLEE 計算基數（+175 / +100）及 LUK 影響，正統 Pre-RE 公式為 `HIT = BaseLv + DEX`、`FLEE = BaseLv + AGI`。
   - `def2` (軟防) Pre-RE 僅受 VIT 影響，目前混雜了複雜計算。
3. **數值與資料庫規模落差**：
   - **魔物 HP**：手寫巴風特為 22,000 HP，rAthena Pre-RE 官方設定為 668,000 HP。
   - **屬性表 (`attr_fix.yml`)**：水打火、水打風等相剋倍率與官方矩陣有出入。
   - **技能倍率**：二連矢、箭雨、手推車攻擊等與 rAthena 原始碼 (`src/map/skills/`) 存在係數差異。

## Handoff Note
- 後續交接給 Codex 的首要任務為：撰寫轉換腳本將 `D:\rathena-ref\db\pre-re` 中的 YAML/TXT 資料自動轉換為專案 TypeScript 型別定義與 JSON 配置，使數值與公式達到 100% 正統對齊。
