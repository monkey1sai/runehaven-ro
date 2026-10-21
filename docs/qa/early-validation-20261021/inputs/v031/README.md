# Runehaven 三系統一規格 v0.3

**RH-FOUNDATION-SPEC/0.3.1-draft — AUTHOR_CHECKED_DRAFT／未獨審／產品核定PENDING。** 這是2026-10-21使用者授權立案及補寫的整合候選，不是整套規格已批准／遊戲完成。releaseEnabled=false，selectedProductProfile=null。

> WoW提供PvP攻防節奏，RO提供六素質與配裝，天堂提供長期累積與稀有追求；來源原規則與本作原創映射分開驗證。

## 從這裡讀

**先看 [第一輪架構與保存實驗](EARLY-VALIDATION.md)**：A0一張遮蔽圖／兩role／真RO→戰鬥／replay／一條夥伴指令；S0極小保存資料、領域／平台分開；C0才驗完整內容與長期體驗。§5的大型內容清單不是第一輪前置。新增早期實驗仍全部NOT_RUN。

1. [最新狀態](STATUS.md)／[機器狀態](status.json)：文件、舊審查、產品政策、實作、驗收分欄。
2. [總SPEC](SPEC.md)：保留56需求與候選係數，補充不變相批准D01–D06。
3. [來源](SOURCES.md)：使用者指定三fork，classic已有固定M10局部研究，不再要求提供repo／原版client。
4. [契約](CONTRACTS.md)／[AI與保存](AI-SAVE.md)／[資料域](DATA-SCHEMAS.md)：順序、所有權、錯誤、過期與故障。
5. [逐欄映射與六build](MAPPING.md)／[內容定義](CONTENT.md)／[候選JSON](slice-fixtures.json)：原創資料disabled，不是src runtime pack。
6. [驗收](ACCEPTANCE.md)／[F1攻防](F1-ACCEPTANCE.md)／[融合](FUSION.md)／[追溯](traceability.json)：原44AT、補充28、F1六、FS六仍NOT_RUN，彼此重疊不可當完成數相加。
7. [決策](DECISIONS.md)／[缺口清單](gaps.json)／[路線](ROADMAP.md)／[差異](CHANGELOG.md)。
8. [作者QA與輸入manifest](../../qa/spec-unification-20261021/README.md)。

## 生效與歷史

v3只作「目前完整候選閱讀入口」，不是已生效正式產品policy。[v2](../three-foundation-v2/README.md)／[v1](../three-foundation-v1/README.md)及原review保持原bytes；其PENDING／未提供來源等字樣是形成時歷史，不覆蓋本頁較新狀態。新整合稿不繼承舊ACCEPT_SCOPE；完整產品核定、公式／保存／新內容適用獨審與runtime仍待。

作者工程選擇：Markdown＋JSON及既有Node，單一writer順序執行；不安裝套件、不啟用新模型／review、不改產品／Actions／安全設定、不commit/push/PR/merge。當前classic程式獨審HELD保留，不當成新稿審查失敗。
