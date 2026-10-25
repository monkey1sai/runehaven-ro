# 精確內容版本獨立審查與遠端門檻

內容head：`afe81699b5023e3dd6fd8a296d764faac8998403`；base：`6effceec24b9ea0c0f698c8f612a52f7f5ba2ddb`；[PR13](https://github.com/monkey1sai/runehaven-ro/pull/13)。

未參與實作的唯讀architecture reviewer分別完成設計、修正、最終runtime、精確commit與獨立還原核對，結論皆ACCEPT，沒有阻斷問題。主控單一writer，沒有以builder自審替代。

- 逐commit blob／LFS pointer：276檔＝11 source／246 raw／19 LFS，48,689,693 bytes全部符合stage收據與工作檔。
- 重新雜湊59來源、257產物及矩陣header的48項來源綁定，與最終DLL相符；解壓全部72局、重算57,540樣本、歷史九欄、219窗與82 shift分類一致。
- 最終matrix02 31 Success及visible03／04／05各1 Success，0 failed／notRun／succeededWithWarnings。反擊、回能因果索引、三演練事件、V2 dodge／parry與原Saved產物核對相符。
- 原始QA保留不改；來源whitespace檢查PASS，10條原始引擎尾空白警告另列，不冒稱全樹PASS。
- [CI run40203504707](https://github.com/monkey1sai/runehaven-ro/actions/runs/40203504707)精確內容head的Ubuntu、Windows build-test及data-repro三項SUCCESS。Ubuntu audit執行成功；Windows audit依現有workflow skipped，不作已執行主張。
- 獨立clone完整重算3,589 tracked／748 LFS／2,378 raw／732,003,138 bytes，全部符合commit；含19張新圖及全部748筆自有LFS cache物件。無alternates／reference，clean及fsck PASS。收據見`remote-restore-content.json`，SHA-256 `f742d7d1600bc06f9d0e365ced0f04d4f329552d4fe33e3167f71733628ff9bf`。
- 實際main protected=false，不能宣稱GitHub protection已生效；沿用repo單維護者required approving reviews=0，不偽造counted approval。合併前仍須fresh head／base／checks／threads／mergeability。

此提交只封存內容版本的審查及還原證據，未改59來源或257原始產物。最終文件head仍須另驗CI、同clone還原與精確版本審查，才可正常合併。所有可見驗收僅支持scripted引擎操作；自然OS輸入、人耳、FPS仍NOT_RUN，沒有真人平衡或策略最優主張。
