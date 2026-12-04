# PR #6 merge and remote restore — 2026-10-22

Historical QA record. The Git identities and tree equality were rechecked on 2026-12-04. The CI and restoration results below are the 2026-10-22 observations. [Current project handoff](../../current_task.md)

## Merge evidence

- Base: `bd6e2b6a1ae2eff1020298e1d4195d3c4077e12f`.
- Reviewed head: `3a88691df676182c757a92357616621699ca7a16`.
- Independent read-only review: ACCEPT, no blocking issues. Covered all 68 changed files, including tools, entry points, tests, configuration, design and archived evidence. No candidate edits occurred after review.
- PR CI run `39715792831`: `build-test (ubuntu-latest)`, `build-test (windows-latest)` and `data-repro` all SUCCESS. [CI run](https://github.com/monkey1sai/runehaven-ro/actions/runs/39715792831)
- Pre-merge state: OPEN, non-draft, CLEAN, MERGEABLE, exact base/head unchanged, zero unresolved review threads, no changes-requested reviews.
- Main protection readback on 2026-10-22: `protected=false`. Protection API returned HTTP 403.
- Post-merge readback: MERGED, base `main`, merged at `2026-10-22T04:06:52Z`. [PR #6](https://github.com/monkey1sai/runehaven-ro/pull/6)
- Merge commit: `410ffff40cb4185ee66ade2facb69a2dd39eb0d9`.
- Reviewed-head tree and merged tree both equal `ec4ca1e49eb9365aea8ccb1cdb49c35c844754e6`.

## Independent remote restoration

A remote, non-shallow, single-branch clone was created without checkout, then configured with its own empty Git LFS storage. The pinned checkout and LFS pull ran without a local alternate or cache.

- Pinned checkout HEAD: `3a88691df676182c757a92357616621699ca7a16`, clean status.
- `git lfs fsck` and `git fsck --full`: PASS.
- All 67 archived files matched their recorded size and SHA-256.
- All three restored LFS payloads matched their Git LFS pointer size and SHA-256, totaling 5,147,205 bytes.

| File | Bytes | SHA-256 |
|---|---:|---|
| `public/assets/illustrations/key_art/ro_prontera_keyart.png` | 1916970 | `2c8d7a9f3fbf4a6c5e847d06b0e186887b6789d83baff6eacf1d49153d020bf4` |
| `public/assets/illustrations/portraits/baphomet_mvp.png` | 1915242 | `c254f7fcb6c6ad92a375611c57b0a2d4b9d437f4362e43ca386f73fd7a71bac7` |
| `public/assets/illustrations/portraits/kafra_portrait.png` | 1314993 | `e448131a9835a6e2a4931ca396801075ef52c00928d96646ab740c4b6eca3b44` |

The restoration checked repository contents. Browser gameplay, frame times and audio were outside that run.
