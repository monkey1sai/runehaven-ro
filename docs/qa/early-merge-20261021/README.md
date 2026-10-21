# PR #5 CI repair and merge evidence

PR: https://github.com/monkey1sai/runehaven-ro/pull/5. Base `248031de62c35cafa3611e9de612903ae9e2b3be`; first PR head `e5400569f655c67d75dfb27fc15cf0385d1fce67`. The user authorized ordinary PR/CI repair and squash merge to main once checks and applicable review pass. Product acceptance remains bounded to the A0/S0 study.

## Confirmed CI failure and scoped repair

The first [CI run](https://github.com/monkey1sai/runehaven-ro/actions/runs/39566991790) passed Windows build/test and data-repro. Linux failed at the unchanged `npm audit --audit-level=high` gate. Local `npm audit --json` reproduced one high-severity vulnerable dependency, Vite 6.4.3. `audit-before.json` preserves the exact advisory set.

The maintainer's [6.4.5 changelog](https://github.com/vitejs/vite/blob/v6.4.5/packages/vite/CHANGELOG.md) records the launch-editor patch in 6.4.4 and an additional filesystem-check fix in 6.4.5. The [high-severity advisory](https://github.com/advisories/GHSA-587h-7wmj-h5pm) affects Vite <=6.4.3 through its bundled editor launcher on Windows. Registry metadata and npm audit identify 6.4.5 as a compatible patch update. No exploit or editor command was executed during this task.

The dependency diff is limited to the exact Vite pin and its lock entry version/registry URL/integrity. All other lock entries, application source/tests, CI policy and security settings remain unchanged. This is CI repair cycle 1; earlier code-review and checkout-restore correction counts remain preserved separately. A dependency audit supplies the regression signal, so no test that merely repeats the version pin was added.

## Isolated verification

The writer's node_modules is a pre-existing junction into the main checkout. It was preserved. Verification used a new task-owned directory exported from the exact first PR head, with the repaired package/lock files, separately installed dependencies and the existing three asset bytes. Commands used `npm ci --ignore-scripts`, followed by the checks below; remote CI retains its ordinary `npm ci`.

| Check | Result |
| --- | --- |
| Installed Vite | 6.4.5; Vitest dependency deduped to the same version |
| npm audit --audit-level=high --json | PASS: zero vulnerabilities; `audit-after.json` |
| npm test -- --maxWorkers=2 | PASS: 172 tests / 10 files |
| npm run test:tools | PASS: 3 tests |
| npm run build | PASS: TypeScript and Vite 6.4.5 |
| Existing A0/S0 runtime harness under patched Vite | PASS: three response cases, full direct/30/60/144 Hz snapshots, Chrome 155.0.8059.80, real IndexedDB and two-page locks, zero page errors |

The first runtime retry failed before the assertions because another service owned port 5173. Inspection of Vite 6's startServer showed that port 0 falls back to its default. A scoped copy of the existing driver now uses Vite's normal next-free-port behavior on 127.0.0.1; no existing service was stopped and no filesystem/network security option was weakened. The failed attempt remains in `logs/runtime-port-conflict.txt`. The successful driver and outputs are in this directory; the prior QA runtime and screenshot were not overwritten.

`validation.json` binds the exact package/lock, installed Vite identity, driver, source hashes and raw evidence. The reused runtime's `originalCandidate` field retains the study's historical origin; this supplement's package/source bindings identify this executed environment. This is headless technical verification, not visible gameplay, audio, FPS, power-loss durability, formal saves or official-server parity.

The pre-push Git-byte check caught LF normalization of the two raw audit JSON reports. Exact-file `-text` attributes preserve those original bytes; all manifest entries are checked against the staged blobs before delivery. The first packaging mismatch and pre-correction manifest are retained task-locally. This correction does not change the dependency or executed-test result.

## Review, history and remote gates

`current-task-before.md` preserves the previous supplement's bound current_task bytes (`9400e18690a9d02dca95293824176f95f86f9f23492e7568601447f24b82ad4b`). Older original author receipt snapshots remain unchanged. Prior dual-axis ACCEPTs are retained; the new dependency/harness diff receives exact-head follow-up before merge.

Remote main reports protected=false. Protection/rules endpoints returned 403 with a private-repository plan limitation; no protections, public visibility or permissions were changed. The task checks all three repository-required jobs, current PR head/base, discussions, auto-merge state and mergeability before requesting a normal squash merge with an expected-head guard.

This pre-merge artifact does not predeclare repaired CI or merge success. Final exact-head review, CI URLs, remote restore, merged state, merge SHA and fetched-main ancestry are retained in the PR/current conversation and `.local/early-merge-20261021/`. No deployment or branch deletion is included.
