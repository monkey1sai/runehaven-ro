# A／B 初步唯讀審查

固定base=`696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd`；來源是兩個未提交工作樹的實際tracked diff＋untracked owned檔，不使用空的HEAD...HEAD冒充已審差異。輸入逐檔hash與原patch保存本輪.local/ab-convergence/input-manifest.json、a.patch、b.patch。原A/B不修改。

## Standards

- **S-B-01／P1（交付阻斷）**：B `README.md:11`引用receipt.json，但檔不存在；`README.md:56`聲稱可攜非ignored logs/*.txt，實際輸出是受.gitignore排除的.log。CONTRIBUTING要求證據可定位、忽略不代表備份；缺收據與漏入版本的log使後人不能核對聲稱的命令結果。修正須保存原bytes與SHA映射，不能改寫原timeout狀態或冒稱當時完成。
- **S-I-01／P2（整合缺口，不歸咎A越權）**：共用docs/specs/README與current_task仍指舊版／先前任務狀態。A明確被禁止改這些主控owned檔，需由本輪整合者更新入口，不擴張A權限。
- A最小gate、ownership與版本界線未見硬性違反。版本文字測例屬身份防護、不是runtime證據；不把它當主要行為覆蓋。未要求為少量文件模型建立抽象層或做風格重寫。

## Spec

- **A：GD-T1設計參考修正已有實作**。canRebind加pendingDurableBatch；測例涵蓋active/created pending拒絕、安全F1允許、source active與finished/closed拒絕。需本輪重跑並以新hash覆核；不是產品rebind已完成。
- **P-B-01／P1（B任務未完成）**：task-b明列README/manifest/receipt/source-gap交付，最後receipt缺失，原程序600秒timeout無final。199檔還原與既有log可以另行核對，但不能以產物PASS改寫原程序COMPLETED。本輪應建立新收斂receipt並保留原HELD receipt。
- **P-B-02／P2（驗收缺口）**：B只在原禁刪約束下選跑16工具，完整23為HELD；其披露本身正確，不是造假。本輪已讀既有工具測試，rm/teardown只觸及mkdtemp建立的synthetic fixture。可在新worktree／新restore／task-local TEMP內跑完整23，並與原16獨立記錄，不放寬到刪原artifact或worktree。
- B明示LFS pointer／607 cache路徑缺口、原作與異地／owner PENDING，這些不是本輪須憑空補齊的產品需求；不能自行下載、選天堂版本或上傳。

## 收斂範圍

修正交付完整性／可還原性與驗證，保留所有原raw evidence及歷史finding；不開始M1、修改產品、批准D01–D06或自動遠端交付。最終以兩軸新context唯讀覆核精確修後輸入；本初步審查不是修後獨立批准。
