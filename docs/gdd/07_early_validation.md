# A0/S0工程接點

依固定v0.3.1 EARLY-VALIDATION實作；數據是原創研究，不是來源資格或正式F1。

- A0兩種RO job，Base20/Job10、all1+48、固定grant、裸裝。只有物理/魔法unit與HP/mana被消費，其他RO欄位保留診斷。
- StudyWorld封閉core，新增PvpCombat optional eligibility callback，start/launch皆問位置/LOS/敵我/私有book；default undefined保持原core及SourceDuel行為。
- geometry的20ms邊界先移動/取消自身讀條，再core.advanceTo該時點，最後100ms BT；外部command在advance到其時間後執行。同刻cast結束優先外部interrupt，與原core相同。
- A0無RNG戰鬥：seed1凍結、combat cursor0，不聲稱hit/crit已驗。snapshot包含全core/events及private-world可重播狀態。
- AI只驗InterruptPriority，模型transport可離線/timeout/invalid且不阻塞。合法action由真BT產生再進同入口；不提供模型改HP/技能的途徑。
- S0與A0刻意獨立：可信測試producer給固定kill/consume/death poststate，不聲稱融合死亡。repository封裝state/receipt/carry原子性；coordinator一次發布與generation檢查。
- S0原生IndexedDB儲存一個版本化study envelope（一個objectStore的整筆put同transaction），不是正式schema/migration；交易reducer包含所有assets與receipts。Web Lock持有期間才可commit，release/revocation拒絕。

參考與不可降門檻：docs/qa/early-validation-20261021/inputs/v031/{EARLY-VALIDATION,SPEC,AI-SAVE,CONTRACTS}.md。架構整體PASS仍需適用獨審；本輪不獨審，結果保持作者證據／HELD。
