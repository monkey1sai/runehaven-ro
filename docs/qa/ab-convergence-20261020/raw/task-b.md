你是本repo全新獨立context的Agent B／qa-playtester writer，不是reviewer。使用者已授權PR #3存檔merge後並行工作；此具名M0任務可直接執行，不用重新問是否開始。

## 身份／固定基線
- 唯一writer worktree D:/agyGame/.worktrees/m0-portable-20261020，branch docs/m0-portable-20261020，base 696cbca1d525bec3fb4c67a3f340ec08e3d1e0cd。
- 先讀本worktree AGENTS.md、CONTRIBUTING.md、docs/agents/git-workflow.md；主checkout D:/agyGame/AGENTS.md 最新產品定位唯讀。
- 不繼承主控歷史、不讀其他sessions/auth/.env、不派子代理／模型。不改原候選或Agent A檔案。

## 唯一目標
把前輪具名raw保全變成可攜archive＋全新目的地restore證據，補一份精確來源／持久保全缺口清單。不能核定天堂版本／owner決策，不下載原作，不上傳／付費／部署；同磁碟archive不叫異地備份，不冒稱M0全完成。

## 允許讀取的具名來源
- 本worktree docs/specs/three-foundation-v2/{M0-INVENTORY.md,m0-evidence.json,SOURCES.md,REVIEW-STATUS.md}。
- D:/agyGame/.worktrees/spec-revision-m0-20261020/.local/m0/{snapshot-manifest.json,protected-files.json,backup/}。
  snapshot-manifest列185個nonignored檔，4,357,138bytes，base82b1644f081dd23d993139a12084dfb1487d86f7；其SHA256在m0-evidence已列。backup另有source-lock具名6個AC cache blobs＋8個excerpt，總可納199檔；只按manifest／source-lock列出的paths，不掃其他ignored／個人資料。
- 原候選 C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame 只在需要確認具名source-lock／manifest時唯讀；不在那裡安裝／跑tests，不改檔。

## Writer ownership
只寫本worktree docs/qa/m0-portable-20261020/、自己的 docs/superpowers/plans/2026-10-20-m0-portable.md，以及 ignored .local/m0-portable/。
禁止修改docs/current_task.md、docs/specs/README.md、整個three-foundation-v2（Agent A／凍結輸入）、v0.1、src/tests/tools/package/lock/AGENTS/Actions、主checkout及其他worktree。

## 操作
1. 自己的短計畫／ledger，固定HEAD與輸入metadata/hash，檢查路徑不得絕對／..／秘密類型，讀取前後hash防漂移；錯誤即HELD，不猜測重建缺失資料。
2. 優先用既有tar／gzip或Node標準庫支援的標準archive；不安裝新套件，不自造產品save格式。先檢查tar版本／可用性；tar產出的archive留ignored .local，不把原始raw產品包塞Git。
3. 在自己的ignored staging按185檔manifest＋source-lock具名6blob/8excerpt複製，保存逐檔bytes/hash與授權檔；產archive及其SHA256，先列目錄確保相對路徑無穿越，再解到全新restore dir，逐199檔驗bytes/hash，source原檔不改。計數以實際為準，不照任務數字假PASS。
4. 在restore內可執行既有tests/tools/build/source-check，依提交lockfile／相同依賴；npm ci只可在自己的scratch/restore或本worktree，不新增版本。不跑原候選或主checkout。避免Vitest把.local副本重複計數；精確記136／23等實際結果，而非沿用歷史。
5. 新docs/qa/m0-portable-20261020/交付README.md、manifest/receipt JSON、source-gap.md。明示是否可由archive單獨還原、缺.git／原作artifact／其餘ignored證據／異地備份等範圍；固定WoW/RO已讀source鎖與天堂尚待版本；owner來源決策與授權保持PENDING。
6. **不要commit/push/PR/merge、刪除或清理**；不啟動dev server／瀏覽器、不改任何安全／ACL／全域設定。原archive與restore失敗log保留，不以清理掩蓋失敗。

## 回覆
繁中<=800字：完成／HELD；實際archive／restore paths、檔數／bytes／sha、tests命令與結果、來源缺口、未驗、Git status。你的自測不是獨立review，也不是M0全部完成或原作REA。外部操作授權不由文件產生。
