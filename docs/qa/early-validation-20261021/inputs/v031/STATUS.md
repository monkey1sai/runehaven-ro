# 最新狀態與證據分層

截至本次文件包2026-10-21，機器狀態見[status.json](status.json)。AUTHOR_CHECKED_DRAFT只指作者文件檢查，既不是獨審也不是產品核定。實際檢查結果以[QA](../../qa/spec-unification-20261021/README.md)為準。

| 層 | 設計／審查 | 實作／驗收 | 身份限制 |
|---|---|---|---|
| 原v0.2.2 | GD-T1參考gate已修，後續A/B具名兩軸接受 | 15項參考模型及保全交付，不是runtime rebind | 全SPEC owner仍PENDING，原文不改 |
| 原來源／保存／AI契約 | 舊精確草稿雙軸接受，spec-01已定點修正，最終0遺留 | 28新情境NOT_RUN | 只支持b6620a8d…原bytes，不能套成v3已審 |
| 本v3整合／新候選內容 | 作者編寫與機器文件檢查；獨審NOT_RUN | 不是可載入pack或新增遊戲模組 | 新的schema／限額／內容／build仍PROPOSED |
| classic研究切片 | 固定14 source/config/data；程式獨審HELD、尚未啟動 | 本地未提交；既有作者57 Vitest／14 tools／build／sourcecheck | 僅三NPC／XP數值；不是F1經濟或融合 |
| RO底座／WoW候選 | 原有來源與獨立測試保留 | 不因本次排版重跑就成整合 | PvP候選尚未合main，Q1 mapper／F1世界仍缺 |
| M0完整保全 | 列名archive／restore等既有證據保留 | 異地目的地／真新機仍未完成 | 同盤archive不是異地備份 |

## 新增的第一輪出口（v0.3.1）

[A0/S0/C0](EARLY-VALIDATION.md)分開：A0五個架構計畫NOT_RUN；S0四個領域／兩個平台計畫NOT_RUN；C0完整內容／長期體驗NOT_RUN。第一輪沒有全部三區／敵裝卡前置；S0不等待A0或完整經濟。這些是規格修訂，不是實驗已執行或產品政策已批准。

初版v0.3.0的作者檢查只對[舊receipt及32份snapshot](../../qa/spec-unification-20261021/revision-01/prior-manifest.json)成立；本版結果另放revision-01，不改寫舊報告。

## 禁止混淆的狀態

- 文審通過≠owner接受D01–D06≠函式存在≠功能案例PASS≠畫面／音訊／性能通過。
- 44 AT、補充28、F1六、FS六都是計畫，不以粒度相加當完成率。classic單元測試不能把SRC/SAV/AI整案標PASS。
- 新worker沒有啟動review，也沒有native status/doctor結果。歷史全域watcher EPERM不能當成這個未啟動review已失敗，亦不能用空index推斷無active job。任何原預算未知都不歸零。
- v2/補充原稿的PAUSED／未獨審／缺來源是時間點描述；後來的receipt與source-lock記錄新事實。v3修正新文，不篡改舊receipt。
- 文件工作已由使用者授權；這不擴張產品工程／外部操作。已授權classic study不被舊檔的「未開工」文字撤回。

## 目前可交付與不可宣稱

可交付：統一候選稿、逐欄映射、候選六build與內容、資料域、決策／缺口及驗收追溯。需獨立review後才可對其適用範圍作接受結論；D決策、實作及runtime仍另行處理。不得標FINAL、全面REA、三系融合完成、全職業／多人／60fps已驗。
