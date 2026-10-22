# WotLK source bundle implementation plan

> For agentic workers: use Superpowers subagent-driven-development for independent tasks; tightly coupled acquisition is performed by the main agent. Checkboxes retain the task state. User authorization overrides upstream commit/cleanup examples.

**Goal:** Acquire and pin the approved AC-compatible SQL source, preserve a restorable previous candidate, then derive a concrete mapping implementation plan from verified rows.

**Architecture:** An ignored immutable archive/cache plus a small committed identity/selected-data manifest. Parse source data only; never execute archive content or SQL. Raw data, effective corrections and executable profile coverage remain distinct.

**Tech stack:** Python 3.12 standard library for the one-shot acquisition/ZIP inspection; existing Node 22 tools and TypeScript/Vitest for subsequent data/rules integration.

## Authorization and ordering

- User approved design A and exactly two additional safe acquisition attempts on 2026-10-19. Three earlier failed probes remain recorded. An HTTP redirect chain for the specified asset is one acquisition attempt; no automatic retry loop.
- No TLS weakening, credentials, installation, database imports, commit, remote mutation, deployment or archive removal.
- Baseline preservation is already PASS: `docs/qa/wotlk-dbc-baseline-restoration.json`, 19 source/backup/independently-restored file hashes match.
- The remaining mapping plan must be based on actual archive members and rows. Do not invent their schema, IDs or values while this input is absent.

## Task 1 — Preserve baseline

- [x] Verify original manifest hash `13bfe4dd2c18cb37ba797a0aa770a3f9487bff06fbbf84c2c5657b21b99b29be` and its 19 product files.
- [x] Copy all file bytes plus manifest to `.local/pvp-phase1-preserved` without modifying source.
- [x] Copy from that backup into `.local/pvp-phase1-restore-check`, validate every byte length/SHA256, save the receipt.

## Task 2 — One safe acquisition

Historical execution record: both extra attempts are consumed, remaining0. The ZIP is already pinned and all later work is offline. Do not rerun the acquisition command below; it records the approved acquisition method only.

**Files:** task-local `.local/acquire-approved-dbc.py`, ignored `.cache/azerothcore-data/dbc_sql_v1/`, receipt `.local/dbc-acquisition/attempt-1.json`.

- [x] Inspect the one-shot script before execution. It must use verified HTTPS, no credentials or executable loading, allow only GitHub's asset hosts, bound download/ZIP sizes and reject traversal, duplicate paths or links.
- [x] Execute once:

```powershell
& 'C:/Program Files/Python312/python.exe' -B '.local/acquire-approved-dbc.py'
```

- [x] If successful, verify downloaded bytes=8,409,274; compute SHA256, validate archive structure, preserve original ZIP using exclusive creation and save member sizes/digests for later parsing.
- [x] If unsuccessful, retain sanitized error/attempt evidence and decide whether the remaining one authorized attempt has a new supported hypothesis. Never rename the issue or reset its budget.

## Task 3 — Establish actual row contract before production edits

- [x] Read member headers and only the needed Spell/Duration/CastTimes/Range tables; do not run SQL. Document actual column order and references.
- [x] Independently inspect representative rank/control/interrupt rows and the pinned core's DB/correction paths. Record unresolved prerequisites as blocked/catalog-only.
- [x] Write the next concrete TDD plan with exact modules, row fixtures, independent expectations, checks and disjoint writer ownership. It must include the approved DR priority/cap semantics, typed missing/zero/sentinel values, no output on incomplete input, and constrained whole-skill eligibility.

## Task 4 — Mapping, profiles and delivery (subsequent concrete plan)

- [x] Implement parser/normalizer/DR mapping/profile tasks test-first using the verified input contract; retain synthetic regression mode.
- [x] Spec review then code-quality review for each implemented task; preserve maximum two active children and single writer per file.
- [x] Run affected and full regression/tool/build checks, independent final review and coordinated visible Chrome validation on the same frozen product identity.
- [x] Record actual versus deferred skill coverage, source/runtime/REA limitations, and clean only this task's services/tabs. Preserve worktree and all previous evidence.

Tasks 3/4 are explicit dependency stages, not executable placeholder code. Their detailed implementation plan is written after the real input contract is available; no production code starts from assumed schema.
