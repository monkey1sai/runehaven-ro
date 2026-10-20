# A／B 收斂成果：PR交付交接

使用者確認commit／push／PR，**沒有merge或M1授權**。本檔及[檢查收據](precommit-checks.json)在commit前封存；完整head、PR URL、CI、空LFS cache clone與交付覆核，以實際PR說明／comment及本輪ignored `.local/ab-delivery-20261020/`收據為準，不在預提交文件預填結果。

## 本輪fresh verification

- Node設計15＋verifier12＋交付6＝33項PASS；main 25 Vitest、3 tools、build PASS。
- 同固定archive在**另一組全新目錄**還原：199payload／6,407,408bytes、208 regular members；候選136 Vitest、完整23 tools、6blob／8span source check與build PASS。測後199payload無漂移；只在新建TEMP裡做既有測試自身fixture teardown。
- stdout／stderr以非ignored [logs](logs/)逐檔保留；收據含bytes、SHA256、實際命令／cwd／退出碼。原A/B工作樹與原收據不修改。
- [原雙軸審查](../ab-convergence-20261020/FINAL-REVIEW.md)的23個列名輸入保持同bytes，bundle為`251861f4a4e10d8c4ba508a49195dd9d8a11b1a247f3f215cff7e53c388b6905`。commit後另核對Git blob，將靜態advisory綁到精確head；reviewer沒有獨立重跑上述測試。

## Windows byte保全與格式告警

提交前以staged attributes反例確認兩個QA logs目錄原本繼承text=auto，Windows可能CRLF轉換導致SHA不一致。只在兩個新增QA資料夾放局部.gitattributes `logs/*.txt -text`，原log bytes與既有review inputs不變；不改global autocrlf，也不關閉diff／whitespace規則。修後staged屬性檢查與後續空cache clone的33項檢查分別取證。

完整staged whitespace檢查保留5個raw Vitest日誌的既有EOF空行告警（main-tests、candidate vitest、convergence-main-tests、historical-vitest、convergence-replay vitest），以及原Windows失敗log的27行CRLF所呈現的trailing-whitespace告警，共32個，全部在raw logs。停用換行轉換後才完整顯露該CRLF；不trim或改寫原hash，不關閉檢查。排除這兩個raw log目錄後的作者文件／程式whitespace check為零；不能把此例外寫成全樹零告警。

## 歷史狀態與未完成項

[規格索引](../../specs/README.md)、A交付文件、B收斂收據、convergence-evidence及原review中的本地／未commit／PENDING_REVIEW／NOT_AUTHORIZED_THIS_TASK是**各自封存時刻**的狀態。本輪操作授權只由目前使用者「ok」產生，後續進度由本PR記錄；不為了消除歷史文字改寫已審輸入或冒用舊版本批准。

B原程序仍600秒timeout／HELD、無final；本輪完成的是後續具名封存／文件驗證，不冒充B正常退出。原封存SHA256仍`c309573535cc6427908bffe9e094ac07b41a750f9f50c7521a7045f618e62a89`。

M0仍PARTIAL：天堂版本／合法artifact、素材權利、owner D01–D06、異地目的地／新機restore及F1/DB/rebind runtime仍待。封存只含LFS pointers，不含圖像本體；PR後Git/LFS clone只驗Git追蹤資產，不補稱完整PvP候選或異地保全。原作REA、瀏覽器／FPS／音效／產品完成度未驗。

## 交付邊界

只改docs／參考模型／QA腳本與證據；src、tests、tools、package／lock、Actions、AGENTS、原v0.1及原review bytes不動。main保留原dirty檔，所有既有worktree／archive／失敗證據保留，不做reset／clean／stash、force／admin bypass、公開切換、付費升級、部署或刪除。

GitHub main保護以本次API讀回為準；先前及本輪preflight看到protected=false，不會稱保護已生效。必要CI仍須確認本PR同head的Linux／Windows build-test及data-repro，不用本地PASS或Actions設定取代實際結果。PR最終保持OPEN，等待另行merge授權。
