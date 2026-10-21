# Independent initial reviews

Both reviews targeted base `248031de62c35cafa3611e9de612903ae9e2b3be` through exact head `cf374d97f0a39ac084fe315c2b4e705c33344156`. Each was a fresh-context, read-only native Codex collaboration child, depth one with no fanout. They did not implement these repairs. The parent is the only writer.

## Standards / correctness and storage risk

- Agent: `/root/early_standards`; fixed role `reviewer`.
- Requested/configured model: `gpt-6-astra`, effort `high`; independently observed model/effort: **UNKNOWN** (not inferred from the requested role).
- Verdict: **REJECT**, pending repair and follow-up.
- Evidence: read changed TypeScript source/tests and fixed rules; verified Git identity; ran minimal Node/TypeScript in-memory assertions. Did not independently repeat full browser/IndexedDB checks.
- P1, `src/systems/saveStudy/coordinator.ts:7`: at revision 1, starting recovery then a potion commit with post-commit uncertainty produced durable revision 2 / HP 900 / potion 0 but active revision 1 / HP 700 / potion 1, pending=false; retry failed with `No pending batch`. Recovery cleared a later commit's pending ownership. Violates S0-02/03 and AI-SAVE unknown-outcome/latest-carry requirements.
- P2, `src/systems/archStudy/profile.ts:22`: `job:["swordsman"]` passed coercion, derived swordsman stats but issued magician skills with prevention none, and froze caller's array. Violates A0-01 malformed-input and caller-state requirements.

## Spec / A0-S0 conformance

- Agent: `/root/early_spec`; fixed role `requirements_reviewer`.
- Requested/configured model: `gpt-6-astra`, effort `high`; independently observed model/effort: **UNKNOWN**.
- Verdict: **REJECT** for A0; no additional S0 blocker found on this axis. This does not supersede the other reviewer's storage finding.
- Evidence: source/tests, GDD/plan, fixed EARLY-VALIDATION and related contracts; source confirms actual RO derivation, private book, geometry, companion, IndexedDB/Web Locks implementations. Fresh tests/browser/runtime **NOT_RUN**; author logs were not counted as reviewer execution.
- Medium, `src/systems/archStudy/profile.ts:22`: boxed/coercible job accepted and wrong book/caller freezing, overlapping the Standards P2.
- Medium, original `a0-driver.mjs:10` and `CombatEvent` schema: the replay comparison lacked ruleRefs required by EARLY-VALIDATION line 53. A thin evidence projection is sufficient; a core rewrite is unnecessary.
- Low, original `a0-driver.mjs:9`: sampled interrupt at 100 ms and guard at 1999 ms did not prove the earliest legal response or preceding damage required by EARLY-VALIDATION line 38.

## Follow-up scope

One correction batch addresses the confirmed findings. Reviewers receive the resulting exact head and compare its repairs, tests and new evidence without rewriting historical receipts or expanding C0. Final recommendations are separate axis-specific responses bound to that head, retained in the conversation and local delivery receipt. This review is technical evidence, not GitHub counted approval or new operation authorization.
