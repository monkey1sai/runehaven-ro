# WotLK SQL export / spell / DR implementation

> Use Superpowers subagent-driven-development for the independent importer task; tightly coupled catalog/profile/UI integration stays with the main owner. Test production behavior first. Spec review precedes quality review. No commit or remote operations are authorized.

**Goal:** Pin the approved AC_SQL_EXPORT, retain original values and overlays separately, classify source-based DR, and expose only whole skills whose constrained prerequisites/effects are proven supported.

**Verified inputs:** ZIP `.cache/azerothcore-data/dbc_sql_v1/source.zip`, 8,409,274 bytes, SHA256 `2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d`. 102 entries; 308,329,460 declared expanded bytes. `spell_dbc.sql` is 277,103,833 bytes and contains multi-line quoted SQL strings. Its INSERTs have an explicit 232-column list. Duration/cast/range tables use positional INSERTs. Never execute SQL. Two extra acquisition attempts are consumed; all further work on this ZIP is offline.

**Reuse:** Existing `PvpCombat`, frame clock, Vitest, Vite and Python stdlib. No ZIP/SQL dependency, database service or new asset download. Synthetic mode and RO entry retain their existing regressions. Original 19-file product has an independently restored backup receipt.

## Task 1 — Bounded offline SQL importer (one scoped worker)

Ownership: `tools/azerothcore/import_sql.py`, `tools/azerothcore/test_import_sql.py`, `tools/azerothcore/data-lock.json`, `src/data/pvp/generated/ac-sql.json`. No other product writer.

- [x] RED: unit tests for multi-line/double-quoted/backslash-escaped strings, positional vs named columns, duplicate IDs/columns, wrong field count, unsupported syntax, missing referenced rows, archive path/duplicate/symlink/size/hash rejection, signed zero/sentinel retention, deterministic output and read-only `--check` drift failure.
- [x] Implement streaming, bounded statement parsing; read complete relevant members to hash/CRC and detect duplicate IDs, without full archive inflation. Strict numeric parsing and explicit supported SQL syntax; no eval/SQL execution. Ignore only documented DDL/comments as data-unrelated text. Bound statement size, table bytes, total used bytes and member count.
- [x] Pin selected spell IDs `118,12824,12825,12826,853,5588,5589,10308,1766,6552`, source member/schema hashes, column names and required reference tables. Preserve numeric fields plus enUS name/rank; omit description/localized prose. Preserve SQL raw numeric semantics; do not normalize anomalous durations.
- [x] Join duration/cast/range and nonzero category/radius/difficulty/trigger dependencies actually referenced; fail on missing inputs. Unknown necessary semantics remain explicit catalog blockers for the later adapter. Missing/unsupported/zero/negative values must not be collapsed.
- [x] Generate sorted selected raw rows and reference rows with input member SHA256/schema evidence and canonical digest. Generation validates everything before atomic replacement; `--check` never writes. Mutated input never overwrites a valid prior artifact.
- [x] GREEN tool tests, two generation byte comparisons, offline check. Report exact command/count and TDD RED witness.
- [x] Independent spec review, then quality review; address findings within original retry budget.

## Task 2 — Effective-source audit and DR mapping (main + read-only research)

Ownership: main `src/systems/pvp/dr.ts`, `tests/unit/pvpMapping.test.ts`, source lock/audit docs. Researcher has no write ownership.

- [x] Independently extract selected raw rows and verify pinned `DBCStores`, DB loader and selected base/update/code corrections. Record immutable file hashes, actual overlay order and coverage gaps. Never treat missing connector body as empty DB.
- [x] RED then GREEN DR classifier from pinned `SpellMgr.cpp`: positivity/taunt, family exceptions before mechanic fallback, triggered stun/root, group type, duration cap and max level. Unknown input returns unsupported. Source fields have explicit units and signedness.
- [x] Hand-audited golden ranks/control/interrupt inputs, family precedence, cap before multiplier, NONE/LIMITONLY not normal DR, taunt unsupported for player profiles; retain core 14999/15000/15001ms/refcount tests.

## Task 3 — Catalog and constrained executable profiles (main)

Ownership: `src/data/pvp/catalog.ts`, `src/systems/pvp/profiles.ts`, related tests. Reuse core API; change it only for necessary source-backed behavior with regression tests.

- [x] RED then GREEN explicit raw -> effective/trace -> catalog -> adapter separation. Known zero, absent, sentinel and unsupported values stay distinct; enforce class/learned rank/resource type, fixed range/LOS/equipment/stance and no talent/glyph/haste assumptions before casting.
- [x] Whole-skill eligibility is fail closed. Polymorph remains catalog-only while damage break and regeneration are absent. Any unknown overlay chain/necessary condition/effect blocks execution. Generic probes are labeled synthetic and never renamed as real damage or trinkets.
- [x] Enable HoJ/Kick/Pummel only after complete constrained evidence. Test actual costs/CD/GCD/lock, invalid class/rank/target/context, same-group/caster/rank DR, other-group/target isolation, reset and synthetic regression.

## Task 4 — Visible integration and evidence (main)

Ownership: `pvp-data.html`, `src/pvp-data-lab.ts`, `src/ui/pvp-data.css`, Vite input config, QA/tracking/attribution docs.

- [x] Show source identity, raw/effective values, executable vs catalog-only blockers and fixed profile assumptions. Controls must call the same validated adapter. Preserve old `pvp.html` and RO entry.
- [x] Required affected/full Vitest, Python importer tests, existing source tools, TypeScript/Vite build and offline generation check on a frozen manifest.
- [x] Independent spec then code-quality/final architecture review; preserve original risk/source/acquisition limitations.
- [x] Reserve shared Chrome/Vite, validate real-skill control/interrupt timing, unsupported rejection, reset and RO entry; save screenshots/state/Console on the final identity. Release only this task's tabs/services.
- [x] Report exact coverage and missing conditions. All skills catalog-only means playable replacement is HELD. Native REA/original WoW runtime/performance/human audio remain separate NOT_RUN claims.
