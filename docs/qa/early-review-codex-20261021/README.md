# A0 / S0 independent review follow-up — 2026-10-21

This supplement preserves the initial author receipts and records repairs requested by two native, read-only reviewers. Scope remains the fixed v0.3.1 A0 / S0 study. It does not approve C0, full F1, D01–D06, product save schema, migration, or original-server parity.

- Review base: `248031de62c35cafa3611e9de612903ae9e2b3be`.
- Initial candidate: `cf374d97f0a39ac084fe315c2b4e705c33344156`.
- Writer/authorized push branch: `feat/early-validation-20261021` in `monkey1sai/runehaven-ro`.
- Native reviewer axes remain separate in [initial-review.md](initial-review.md). Their final exact-head responses are retained in the current Codex conversation and task-local delivery receipt; this pre-delivery supplement does not predeclare those verdicts.
- User-directed commit and ordinary push are authorized. PR, merge and deploy are outside scope. The initial checkpoint's no-new-review and push-held statements are historical, superseded by the user's handoff.

## Findings and repair disposition

| Finding | Confirmed trigger and repair | Regression evidence |
| --- | --- | --- |
| Standards P1: recovery/commit race | New commit could enter while recovery awaited an older read; recovery then removed its pending ownership. Coordinator now blocks commits from recovery entry until the current generation recovers successfully. Failed recovery stays blocked and retains pending state. | Committed and outcome-unknown variants; failed recovery and subsequent successful recovery; real IndexedDB recovery barrier. |
| Standards P2 / Spec medium: job coercion | An array, boxed string or coercible object could pass `String(job)` and create a hybrid job/book while freezing caller state. Require primitive string before derivation. | Three malformed job cases reject without freezing the caller's job or stats. |
| Spec medium: event rule references absent | Preserve raw core events and add an evidence projection with atMs, ordinal, kind, actor, target, payload and implementation ruleRefs. No core timing or formula changes. | Full snapshots, including every projected event, compare equal for direct/30/60/144 Hz at 10000 ms. |
| Spec low: earliest legal response/prefix missing | Record observed cast, accepted command order, earliest simulation response at t=0 after the threat event, and zero damage prefix; keep open/interrupt/guard oracles. | Threat ordinal 0 precedes response ordinal 1 at t=0; negative time rejects. This proves command legality, not human reaction time. |

## Executed checks

| Command / evidence | Result |
| --- | --- |
| Targeted new regressions before repair | Expected RED: eight failures, retained in `logs/regression-red.txt`. This is deliberate baseline evidence. |
| `npm test -- --maxWorkers=2` | PASS: 172 tests / 10 files. |
| `npm run test:tools` | PASS: 3 tests. |
| `npm run build` | PASS: TypeScript strict check and Vite build. |
| `node docs/qa/early-review-codex-20261021/verify-runtime.mjs <existing-absolute-playwright-index.mjs>` | PASS: actual source modules, 3 response cases, direct/30/60/144 Hz equal, Chrome 155.0.8059.80, real IndexedDB and two-page Web Locks, zero page errors. |

[runtime.json](runtime.json) binds the actual runtime to source hashes and contains full response/replay/platform state. [platform-summary.png](platform-summary.png) is a headless harness capture, not player-visible gameplay acceptance. The script uses an already installed Playwright module and Chrome, a task-owned isolated browser context and loopback Vite; it closes owned resources. No dependency installation is required or recorded. Logs retain their original bytes, including warnings.

The storage experiment covers concurrent acquisition denial, the new recovery barrier, commit and potion consumption, confirmed death abort without publication, close/reopen equality, idempotent replay, committed death, lease transfer, stale token rejection, and missing-lock read-only behavior. It does not establish power-loss durability, quota behavior or cross-browser support.

## Identity, preservation and delivery boundaries

[validation.json](validation.json) records supplement hashes, current source binding, and historical preservation checks. The original validation receipt remains unchanged. Its historical `docs/current_task.md` hash resolves through the existing checkpoint snapshot override. Repaired source/test paths from the old receipt necessarily have new bytes and are enumerated explicitly; all other original artifacts and 327 protected source files remain checked separately.

Final review and push must bind to the same full commit. The task-local `.local/early-review-codex/delivery.json` is written after those actions so this committed evidence does not manufacture a self-referential commit identity. Independent full clone begins with an empty private LFS cache; actual three asset hashes, remote SHA and CI state are recorded there. Existing CI triggers main pushes/PRs only, so this authorized feature push alone does not produce CI acceptance.

Fresh independent reviewer browser execution, player-visible gameplay/audio/FPS, release, formal owner adoption and official-server parity are not implied by the author checks above.
