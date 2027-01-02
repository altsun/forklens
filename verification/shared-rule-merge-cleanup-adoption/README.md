# Phase 1 merge and cleanup governance adoption — ForkLens

Risk L2: exact policy-text distribution and strict no-operational-authority
boundary; only this owner-controlled main branch and five guidance/proof
paths are in scope. Adopt the canonical "Merge commits (required)" and
"Post-merge cleanup" sections through the final content-line LF, excluding
the single separator blank before "Source code provenance". Preserve old
AGENTS.md byte prefix, all policy pins, historical receipts, application's
public read-only behavior, existing gate bridge and manual Pages workflow.
No application, workflow, scanner, provider, settings or real cleanup change.

Exact base 9e9dfd4d91fa574d240033060dd55c9b74adcce9, signed Verified main
tree16d4ebe4edb7ce7ab92e4859423e01c3552e3f1d (accepted bridge #47), old
AGENTS blob fd0a958d3ed45b14a9ab952f379f14eeec15ccac.
Immutable canonical Agent Ops merged #289
320b1385ca3cde6140c07b17b60bebab3d491efb,
tree94807cef25676eba5d5a0988a5def1d8804041d7, Git source blob
d7c3cc5ebf3db68f9d466c8846d085e8c331758b, SHA256
ad552438bec7f1661040a639dfbf916ac9dcbb29dc763d37a4eb8e6f9c490212.
Full 14,635-byte canonical-git.md is verification input only, not another
adopted rule. Exact 4,446-byte excerpt SHA256
d854889acd1f950a5a92544c06860fb3f37f5723a807c17528c554b3b6b932ed,
Git blob3d56cd44ffcb3ba3b1b69d471dfd4b238d7f5049. Relative links in verbatim
text refer to canonical repository, not a new local runtime. Immutable
links in AGENTS.md bind the authoritative sections. Canonical main ordinary
CI 4/4 and CodeQL 3/3 accepted (runs53246810536 and 53246809964).

## Verification

Reuses accepted Retry Policy Core V2 and Mirror #22 adoption checker with
only exact ForkLens base/prior AGENTS/append/fixture-name substitutions.
V1 review there reproduced wrong index mode and first-parent-only merge
false accepts. V2 requires all five ordinary 100644 stage-0 blobs and
exactly one ordered parent equal to BASE. Old rule pins and all other
evidence preserved; no application changes.

Replay after staging exact five paths:

    python -I -B verification/shared-rule-merge-cleanup-adoption/check.py --staged
    python -I -B -O verification/shared-rule-merge-cleanup-adoption/check.py --staged

For a reviewed exact single-parent candidate commit replace --staged with
its full SHA. BASE and first parent must be present; shallow or missing
history refuses. Explicit failures survive optimized mode. Independent
literal finite oracle: 64 worlds, one reachable valid admission, seven
safety witnesses, 15 reason-specific negatives, six actual predicate
omission mutants. Private index and unreferenced synthetic commit
objects in unique disposable Git repo, read-only alternate object store,
test actual staged/committed metadata: two positives, 25 negatives and
four omission mutants. No actual symlink checkout, real ref mutation or
deletion, user data, provider action or live authority. Tests check scope,
identity and rules, not actual native enforcement or safe deletion.

## Current protection and scope preflight (read-only)

Owner-controlled public nonfork altsun/forklens, main exact above.
Two open PRs are disjoint: external #26 exact HEAD
eec0a15ae6ff211d44eb5d576a47ff6eab8106ad (index.html, src/app.mjs,
styles.css, verification/browser-smoke.py), and owner rehearsal #48
Draft exact HEAD f5800872134caf300d8c8006944ce6c5c6f9f2c6
(verification/merge-gate-rehearsal-20270102.md). Neither touched.

Current native repository settings observed: allow_merge_commit=true,
allow_squash_merge=false, allow_rebase_merge=false, delete_branch_on_merge=false,
allow_auto_merge=false. Baseline active ruleset30976208 exact main,
PR/deletion/non-fast-forward restrictions, bypass=[]; PR allowed methods
still merge/squash/rebase. Separate authorized baseline narrowing to merge
only and full readback needed for final governance gate; no settings change
in this proposal. Strict active native gate31082107 exact main only,
required agent-ops / quality-gate integration15368, strict status checks,
do_not_enforce_on_create=false, bypass=[], unchanged. Existing bridge
newly registered by #47, same-app producer and lifecycle gaps #285/#286
remain explicitly separate; no additional authority/trigger/rehearsal
becomes accepted through this adoption. Native source/actual gate receipts
are separate.

Existing workflow blobs on exact base unchanged: Tests
b07f3b5d37c64ec6044360c5883d496eefe479af, merge-gate bridge
9585bff3ee568a931fc029d45e9b46fd4c23177e, manual Pages
a76670ae7efe7a592981215d2fd80af02769e564, advisory ScanCode
77f948faeda65a4abb4fe61069d653209c18594e. Pages workflow only
workflow_dispatch with exact reviewed main SHA, no automatic deployment on
these five paths. No workflow/pins/runtime/settings changes. Do not manually
dispatch Pages/scanner, alter contributor or rehearsal branches, merge or
delete real refs. Revalidate exact base, disjoint PR scope, protected rule
identity, native settings and deployment limits before publication/merge.

Phase 1 guidance and read-only preview only. Retain all real refs and
worktrees even when decision ELIGIBLE and main CI succeeds. Phase2 (#309)
remains HOLD; overall #288 stays open. No live cleanup, automation/hook
installation or operational authority. No paid, production, manual dispatch
or remote mutation in preparation.

## Actual staged verification receipt

Native Windows CPython3.12.0 / Git2.45.2.windows.1 and WSL Ubuntu22.04
CPython3.10 / Git2.34.1 (existing toolchain) replayed normal and -O
commands above, all four exited 0. Each: 64 worlds / one admission /
FP=0 FN=0, seven safety witnesses, 15 reason-specific negatives, six
content predicate omission mutants, two actual Git positives / 25
actual metadata negatives / four metadata omission mutants, authority
NONE. New AGENTS blob703065ef7525fdf3f4c3b63c5d40d45fee4ce6ce,
checker blobfa48fe93f76051c61a157aaea76e185af13dd4c5. Exact canonical and
excerpt bytes identical to accepted prior consumers. No actual cleanup.

Native Windows Node26.13.0 (existing repo engine >=22, not CI exact 22),
offline npm test exit0 23/23 and npm run verify exit0; existing Linux-only
Bash deployment recheck NOT RUN by Windows harness, WSL Node previously
unavailable and not acquired. No UI/runtime changes, browser capture not
applicable. Staged diff check exit0; no remote CI, deploy or activation.
