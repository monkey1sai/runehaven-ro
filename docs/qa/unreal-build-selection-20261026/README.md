# 九種同成本流派入口驗收

2026-10-26，基線main `13eb5a93a9d61c811bef5953f5220919f1e6d0f1`，分支`feat/build-selection-20261026`。範圍依GDD25，GDD26只有規劃。此報告描述合併前候選的本機驗證；遠端CI、獨立還原及merge各自確認，不由本報告推定。

## 實作與操作

Free戰前／終局有六集中與三混合的九個流派格，滑鼠點格或F7循環；F4切自己職業、F5切對手、F9策略、F11 Classic／v4 EXP、F3開始、F8結束。新預覽取既有RuleBook核發的不可變profile，開戰使用同一份。九組兩職業皆spent135／budget139／remaining4；畫面使用實際resourceMax與attackMs。主攻顯示目標減傷／buff前的名義值與實際castMs／cost，不承諾勝率或固定迴避。

局中禁止重配，固定演練仍INT法師。新metadata／模板不可用時只保留舊六集中，非法混合索引正規化為INT40並顯示錯誤；底層Rules不可用仍走既有fault，不捏造profile。缺檔反例由loader測試，場景失效由記憶體BuildBook移除模擬，沒有實際破壞磁碟資料。

## 結果與版本

- baseline01：舊DLL `ED5B96D9DB864A6BFFC53BEF1B8DBA685FB537F79ACBE24D35241BD9AB79CD0C`，30 PASS。
- build01–04均Succeeded；審查在正式驗收前找出截圖後F4/F7時序、演練終局關鍵事件行遺漏，修正後最後build04。
- 最終DLL `A1BB62CD9100B0A6481C8C82CBB29AEA0EDC21CA458ADF6DF1FBA48767534534`；automation01＝32 PASS，visible01 BuildSelection＝1 PASS，visible02 Exercises＝1 PASS，三程序均無failed／notRun／warnings。來源與原始artifact SHA256見delivery-binding.json。
- visible01：18個雙職業選擇、九格與F7 wrap、1280×720／1024×768邊界與空白點擊、局中／固定演練鎖定、正規化及舊六fallback開局、結束重玩。沒有直接寫Preset冒充點選。
- 四場合法主攻：劍士STR與STR/AGI/DEX各Break；法師INT與VIT/INT/DEX各Frost。保存preview／實際issued、成功command、開始／完成／傷害事件及資源前後帳；場景只在開局後固定擺位，沒有改資源、冷卻、傷害或隨機結果。實際傷害不能等同名義值或配點因果改善。
- visible02：原打斷／拉距反擊／掩體回能三演練PASS，手動停止incomplete、重玩、縮放、Free回歸PASS。終局畫面保留原因、時間與一行關鍵事件，對照exercise-*-result.png。
- npm test：16檔／242 PASS；npm run test:tools：52 PASS；npm run build：pvp-data／tsc／Vite PASS。npm既有proxy實驗警告保留。正式規則、attack、tactics、comparison及歷史診斷未修改。

## 證據界線

可見Unreal視窗透過原生InputKey與玩家同一HUD click handler操作；不是自然OS鍵鼠。新visible01每次截圖Pause、驗clock不動、一次Resume；沿用的visible02截圖程序保持原樣，不能擴稱每張皆經新增freeze斷言。人耳喇叭輸出、自然OS操作與本片FPS均NOT_RUN；不宣稱完整戰鬥平衡改善。

沒有正式成長、XP、裝備卡片、掉落、獎勵、保存、付費生成或全域設定變更。共享main的AGENTS.md、交接.html、依賴及既有未追蹤QA保留。工作樹仍含既有／本機原生build與驗證資料，依Git契約保留，不做破壞性清理。

遠端交付採同一完整head三CI、已核准clone獨立Git／LFS完整性與零未解阻斷，再正常squash merge。候選與main的最終版本／CI／還原receipt存於`.local/build-selection-delivery-20261026`並在本次完成回覆／PR確認；這些獨立gate不能由本機PASS替代。
