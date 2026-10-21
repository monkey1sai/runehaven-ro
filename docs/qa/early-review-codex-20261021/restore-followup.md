# Independent restore follow-up

The first normal push of `336c5d5070fab80411d17a703e5040e225c346a5` succeeded and remote SHA matched. A new full remote clone began with zero objects in its private `.git/lfs/objects` and no Git alternates. All three LFS asset SHA-256 checks and all 21 supplement artifact checks passed.

The subsequent historical-artifact check found exactly one checkout mismatch: `tools/azerothcore/LICENSE.azerothcore`. Its Git blob still matched the original receipt (`f9c375a1be4a41f7b70301dd83c91cb89e41567478859b77eef375a52d782505`), but the Windows worktree was CRLF (`11c4a8b414a534365f02da7dad9dc3e471d35b15ed31df9d4006fb2a144c4443`). A diagnostic-only CRLF-to-LF comparison matched the expected hash. The original license file was not rewritten. The raw diagnostic is [restore-initial-failure.json](restore-initial-failure.json).

Classification: checkout reproducibility defect, not lost remote content or a product/runtime regression. The scoped correction adds `LICENSE.azerothcore -text` beside the existing archived source-lock rule. This preserves the committed license bytes across checkout without changing global autocrlf or any source bytes. This is the first correction cycle for the restore issue; the original failed clone and evidence remain intact.

This added commit receives a bounded, exact-head follow-up on both existing review axes. Product source/tests, the 172-test/3-tool/build results, and all 17 runtime source bindings remain unchanged. The final normal push and a second independent full remote clone with its own initially empty LFS cache are recorded in the task-local delivery receipt and current conversation. This pre-delivery note does not predeclare their outcome.

CI boundary: the committed workflow triggers only main pushes and PRs. The connected GitHub status read for `336c5d5` returned no statuses. The separate CLI workflow-list request returned HTTP 404; it does not establish that every possible workflow run is absent. No workflow was triggered, rerun, or changed by this task; CI acceptance remains NOT_RUN. PR, merge, deployment and product adoption remain outside this handoff.
