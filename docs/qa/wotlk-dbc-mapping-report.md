# WotLK DBC / spell / DR mapping evidence

Current status: **PASS — approved fixed-source subset, independent review and visible local validation complete**. Authoritative scope is the user-approved A design in `docs/gdd/04_wotlk_dbc_spell_mapping_design.md`. Local development only; no staging, commit, push, PR, merge or deployment. All sections under Historical checkpoints preserve earlier state and are not current acceptance claims.

## Current candidate

- Worktree `C:/Users/IOT/.codex/worktrees/wotlk-pvp-core/agyGame`, base `82b1644f081dd23d993139a12084dfb1487d86f7`, uncommitted. Original D:/agyGame main/AGENTS work retained.
- Product manifest `wotlk-dbc-product-manifest.json`: **52 files**, SHA256 `e09c7c567fb4b33044a52a4b4c036352ba16c7f6026b6429e756507a361f98da`. Includes source/data/tests/tools/config; excludes QA/cache/dist/runtime evidence. Prior19-file backup/independent restoration receipt remains valid for that historical baseline, not a full Git/LFS backup.
- Raw artifact remains76,282bytes, SHA256`37b1450ea13b997905859d2fe0f7a9ab2682a2a44147f9c0052e86110e28b4a8`.
- Effective artifact **49,081bytes**, SHA256 `b92bdc889dca91f0d3a2649623187f4b3c6ec71013fd8c8d8a40d73be5bbdef0`, normalizer `fixed-player-catalog/1`; code/raw/lock/audit/source-set/canonical identities bound.
- Effective source lock SHA256 `8cd9ab83e25b389084c4687d1be01fdff8f261105e2595d5496a02765a6c173b`; **607 source files / 54,891,939bytes**. All949 world updates verified,534 related update bodies cached. SQL never executed. OriginalZIP acquisition extra budget remains0, with actual archive digest/source-kind/client12340 limits preserved below.

Fixed configuration: SCRIPTS=none, all per-script overrides off, MODULES=none, no extra list/include/CMake hooks/dynamic loading, and empty GlobalScript **INSTANCE registry**. Empty loader plus unconditional SmartTrigger/LFG non-GlobalScript types were independently accepted as bounded no-op evidence, not a native server build or current server configuration. Fixed active-spellbook fixture enforces exists/not-removed/active/currentSpec/nonpassive plus class/rank/power/stance/player/3yd/LOS/facing. No native learnability claim; malformed supplementary SkillLineAbility13/14 table remains unused.

Both final-spec blockers were independently rechecked resolved: conditions/spell_area bases and real DBC database loader are now pinned, and generator enforces an independent necessary-source set plus audit bytes/hash/949 coverage/relevant receipt identity. Base14,630 conditions contain0 selected Source17 rows;722 spell_area rows contain0 selected entries.142 conditions updates and **14** spell_area updates do not change selected keys. The final low annotation count warning8->14 was corrected using six already-cached files. Selected raw RequiredAreasID=0 and flying/raid/arena restriction bits are all unset. DBCDatabaseLoader numeric-row replacement/empty-string preservation semantics are fixed; selected-key overlay/correction remains identity. No running DB/migration/runtime claim.

| Supported subset | Actual fixed-profile behavior |
| --- | --- |
| HoJ853/5588/5589/10308 | 3/4/5/6s controlled-stun;300mana at10000base;GCD1500;category32/60000. Rank-chain aura is exclusive across casters; DR calculated before replacement; immune hit preserves live aura. |
| Kick1766 | 25energy;5000ms school lock;category88/10000;GCD0;empty interrupt still costs/CD. |
| Pummel6552 | 100rawrage;4000ms lock;category88/10000;GCD0;fixed Berserker stance19. |
| Poly118/12824/12825/12826 | catalog-only: damage break/transform/regeneration absent; raw duration/cap/DR available only as calculator. |

No RNG/immunity/talent/glyph/haste/equipment/passive-regeneration/world movement is simulated. Mage frost cast is an explicitly synthetic probe. Existing synthetic offense/defense lab and RO remain separate regression entries.

Final architecture review found HoJ cross-caster overlapping auras kept an old control alive until6000 instead of replacement expiry4000. New source-specific exclusion contract follows SpellAuras.cpp:2158-2176 and Unit.cpp:4698-4718. Three new integration cases first RED3/25PASS, then GREEN: same-ID/different-rank replacement, activeCount/resetAt, exact15000/15001 reset and fourth-hit immunity. Generic synthetic different-spell refcount behavior is retained. Original reviewer independently reran these counterexamples, verified all52 manifest files and full-source check, and accepted the repair with no blocking issues before the visible validation below.

Checks observed on current candidate: **136 Vitest / 8 formal files PASS**, **23 Node tools PASS**, **10 unchanged-hash Python importer tests PASS**; effective generation twice identical and full607-source offline check PASS; TypeScript/Vite3-entry build PASS; original6Git blobs/8spans and Git diff-check PASS. Earlier213 tests included80 duplicate preservation-copy cases; vitest.config.ts now confines discovery to formal tests. Raw277MB import generation is unchanged and hash-bound to its earlier two-generation/check evidence. See `wotlk-dbc-validation.json` for commands, provenance and routing limitations.

Visible Chrome PASS at coordinator-assigned `http://127.0.0.1:5188/pvp-data.html` on the same52-file manifest. Original5187 belongs to another repo and was retained. Nineteen checkpoints cover Kick5s/Pummel4s school lock and costs, cooldown rejection, fake/empty interrupts, HoJ same/cross-rank replacement ending4000/2500 instead of old6000,6s/3s/1.5s/immune progression with live aura preserved until3500, unknown spell refusal, reset, realtime clock advancement/pause,2s probe/200damage, and disabledPoly cap-before-half calculator5000ms. RO entry rendered; old synthetic burst/guard/bolt exchange produced150damage/1850HP. Recorded warn/error logs empty across these pages. Layout DOM scrollWidth equals clientWidth at the observed viewport; no responsive/FPS generalization.

Evidence: `wotlk-dbc-runtime/runtime.json`, `ro-smoke.json`, `synthetic-smoke.json`, fourJPEG screenshots and `evidence-manifest.json`. Post-runtime all52 product hashes still match. Own Chrome tab1345573130 closed; own Vite exec session16122 stopped withCtrl+C; host readback listener5188=0 and exact Vite command processes=0, other-repo5187 PID41556 retained. Sandbox CIM denied the attempted pre-stop PID read, so own PID is unavailable; no invented PID or permission change. Coordinator independently checked52 product files,7 evidence files,19 visible records and4JPEGs, then marked both runtime-02 queues **done** at2026-10-19 15:51:37+08:00.

NativeREA, original client/nativeAzerothCore build/DB/runtime, full classes/world/network, RO/Lineage integration,60fps and human audio remain NOT_RUN. Button audio activation was exercised without a captured error; human hearing was not evaluated. This candidate does not claim those stages or release completion.

## Historical checkpoints (superseded states retained)

## Effective-candidate checkpoint (07:15Z)

Candidate source lock includes597 cached source files/53,497,720bytes and949 verified update receipts. Fixed SCRIPTS=none, per-script overrides empty, MODULES=none, no CMake hook/dynamic loading, and empty GlobalScript INSTANCE registry were independently accepted as a bounded source configuration, not a native server build. Built-in SmartTrigger/LFG registrations derive other script types. Fixed exists/not-removed/active/currentSpec/nonpassive spellbook fixture is enforced; no trainer/learnability inference from the malformed supplemental SkillLineAbility 13/14 table.

HoJ four ranks plus Kick/Pummel now have fixed-source skill definitions; Polymorph stays disabled. Whole-row and joined dependency equality fail closed on changes. Candidate checks: full Vitest213, Node tools20, Python importer10, build3entries, original6blobs/8spans PASS. Effective generator twice produced48,793bytes SHA256`cea869dd5462d5fc1aeceb0ee87883f30262f88fbd4fbf256f76d255b2364e5a`; check with full cache verification PASS. These identities/checks precede the following repair and must not be presented as final acceptance.

Independent requirements review found (1) missing pinned base conditions.sql/spell_area.sql plus loader prerequisite evidence (high), and (2) removal of a necessary source receipt still accepted plus update-audit artifact not read/verified (medium). Neither requires a new user decision. Same-scope repair round1/2 is active: source researcher supplements only pinned prerequisites; generator writer adds explicit necessary-source/audit coverage validation and negative tests. No browser/server started. Fresh final quality/architecture review remains required after repair.

## Pinned input and preservation

- Core: `monkey1sai/azerothcore-wotlk@1b4717c9310a1e686064e63ebed1e80f1c61ced7`.
- AC SQL export: `wowgaming/client-data`, tag `dbc_sql_v1`, tag commit `2e12c5ece1820d72b8975fefe0316d5bc09b589a`, asset `35217687`, `AzerothcoreDBCToSQL_INSERT_IGNORE.zip`.
- Observed bytes: **8,409,274**; SHA256 `2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d`. This is a locally observed digest, not a publisher attestation (`digest=null`). Source kind **AC_SQL_EXPORT**, pristine client 12340 **unattested**.
- The original 19-product-file candidate was copied, then independently restored from that backup and hash-checked: `wotlk-dbc-baseline-restoration.json`. This does not claim a complete Git/LFS repository restoration.
- Original `D:/agyGame` main/AGENTS changes retained. All product work stays in the attached `wotlk-pvp-core` worktree, base `82b1644f081dd23d993139a12084dfb1487d86f7`.

The user approved exactly two extra asset attempts. Attempt 1 received the expected ZIP length but rejected declared expanded size before preservation. Attempt 2 preserved the original ZIP, verified its directory (102 entries, 308,329,460 declared expanded bytes), and saved `.local/dbc-acquisition/attempt-2.json`. Remaining extra asset attempts: **0**. No TLS/ACL/sandbox changes, credentials or archive code/SQL execution.

## Offline projection

`tools/azerothcore/import_sql.py` uses stdlib streaming SQL parsing and ZIP reads. `data-lock.json` fixes archive/member byte counts, hashes and schemas. No extraction or database import occurs. It checks complete relevant members for hash/CRC, syntax, schema and duplicate IDs, then validates the selected reference closure. It retains numeric fields and only spell enUS name/rank, omitting descriptions and other localized prose.

Selected spells: `118,12824,12825,12826,853,5588,5589,10308,1766,6552`. Selected trigger and difficulty references are all zero. The source contains an unrelated difficulty record pointing to an absent spell; the first full import correctly refused output. The corrected scope retains only selected difficulty rows, while still hashing/parsing/checking IDs across that entire source table. Selected missing references still fail closed. The source's unusual duration rows 2/7 are preserved in raw data; none of these ten spells reference them.

Current generated file `src/data/pvp/generated/ac-sql.json`: **76,282 bytes**, SHA256 `37b1450ea13b997905859d2fe0f7a9ab2682a2a44147f9c0052e86110e28b4a8`; canonical digest `76806166187b48462c55ed73d7dd7e721e512bdc9294b6473528d5141da73b48`. Importer version `ac-sql-import/1`, implementation SHA256 `04e01932b71179e4129d455cae35bb46833bf9e1c4d025e8aa45818782261c7d`, raw projection `numeric-enUS/1`; effective normalizer **not-applied**. Python source LF is fixed by a scoped `.gitattributes` rule.

| Source rows | Raw cast / duration | Raw cost / cooldown | Current execution |
| --- | --- | --- | --- |
| Polymorph R1–4 | 1500ms / 20000,30000,40000,50000ms | 7% base mana; GCD1500ms | catalog-only; damage break, transformation and regeneration absent |
| Hammer of Justice R1–4 | instant / 3000,4000,5000,6000ms | 3% base mana; category32/60000ms; GCD1500ms | catalog-only pending effective chain |
| Kick1766 | instant / 5000ms interrupt lock | 25 energy; category88/10000ms; GCD0 | catalog-only pending effective chain |
| Pummel6552 | instant / 4000ms interrupt lock | 100 raw rage units; category88/10000ms; GCD0 | catalog-only pending effective chain and stance proof |

## Current implementation and checks

- `src/systems/pvp/dr.ts`: symbolic port of pinned `SpellMgr.cpp:107–398`, with explicit input validation, family priority, triggered root/stun distinctions, type/max-level/cap metadata, and cap before normal DR. NONE/LIMITONLY do not progress normal DR; NPC taunt timing is unsupported.
- `src/data/pvp/catalog.ts`: raw joins and explicit missing/value/sentinel/unsupported states. `drBasis=raw-export`; effective-chain blocker prevents every skill from becoming executable. No generic spell-name inference or silent fallback to a playable skill.
- `src/systems/pvp/profiles.ts`: class/learned rank/power/target/fixed LOS/range/facing/stance gates before core dispatch. Mage knows only rank4 Polymorph, which remains disabled. Synthetic cast probe is separately named. Four-paladin mode prepares cross-caster DR checks after eligibility is proven.
- `pvp-data.html` + page/CSS: source catalog, DR calculator and constrained-duel controls, with separate links to original RO and synthetic lab. Three-entry TypeScript/Vite build PASS. Browser behavior is not yet accepted.

Commands observed PASS: Python importer suite **10 tests**; targeted Vitest DR **37**, catalog **4**, profiles **4**; `npx tsc --noEmit`; `npm run build`. Importer generated twice with byte-identical output, then real CLI `--check` PASS. Full current-stage regression and final product manifest are still pending.

## Independent checkpoints

Requirements reviewer (native Astra/high verified) found one medium issue: missing importer/normalizer version identity. Writer added version/self-hash/raw-projection/not-applied fields, first observed failing test, then 10 tests PASS and two generations/check. Reviewer independently recomputed code/artifact/canonical digests and accepted the repair.

Fresh quality reviewer (native Astra/high verified) accepted the importer/raw catalog/DR scope without blocking issues. It independently ran 10 Python tests and compared the mapper against pinned C++ sources. Its Vitest attempt stopped during config startup on sandbox `.vite-temp` EPERM: **NOT_RUN**, not a test failure or independent PASS. Author-side Vitest/build evidence remains separate. Neither reviewer accepted unfinished effective profiles/UI/runtime.

## Interruption / authorization evidence

App item `exec-71d94d45-aeb4-4a7b-961a-0a65c8d7679e`, original turn `01a152ac-db96-7cc3-9d6e-c44d0e650767`, reports `fileChange status=declined` for the DR stub-to-classifier patch. The item exposes no rejection reason/error. Readable native records in the relevant window only show `exec cell162 notfound` at 06:19:54Z; they do not expose an automatic-review reason. Environment interruption as the cause is **INFERRED**, original reason **UNAVAILABLE**. A resumed standard apply_patch in the same local scope succeeded; no security settings or tools were changed to bypass a denial. These facts do not constitute a security-review-clear claim.

A later coordination-message request was explicitly rejected by automatic review for insufficient destination/content authorization. The owner then explicitly approved sending progress/declined findings and a 15-minute Chrome/Vite request to `建立 Repo Session 協調看板` (`01a15250-01e6-7293-a9d1-3f48c2c647cb`). The same scoped request then succeeded. Browser/service use still waits for the coordinator's resource assignment.

## Remaining acceptance

Effective source audit is inspecting the pinned sparse DB overlay, all 949 migrations, global code/custom-attribute corrections, scripts, learned-class/rank and stance data. Source syntax/identity alone does not prove the effective selected rows. No skill is enabled until its required chain and behavior are supported. Additional dependency projection and final independent integration review may change the current artifact identity.

Visible Chrome, final regression/product identity, native REA/original client runtime, networking, general class/world behavior, FPS and human audio remain **NOT_RUN** for this stage. No deployment is authorized. A raw catalog and build PASS are not playable-replacement PASS.
