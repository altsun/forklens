# ForkLens merge-gate bootstrap (offline source candidate)

Risk L3: privileged GitHub check producer after future default-branch
registration, not an application/runtime feature. **Unregistered and
unauthorized for live activation at preparation time.** This is only an
offline source candidate; no native protection, live check, actual auto-CD,
merge or real cleanup implied. No production or paid operation.

Exact ForkLens base 4f5da4e74de7daaebeb773864d7aed0269a4fbe6, tree
e13177275dec35dd764718e7ae53ddcb71ba1d1d, repo ID1513733717,
public main. External contributor #26 HEAD
eec0a15ae6ff211d44eb5d576a47ff6eab8106ad remains untouched;
its own exact integration/browser/CI gate remains separate HOLD.
Canonical Agent Ops signed accepted merged #312
85c9561369e841708362ba57c0680a4589c43b77, profile blob
7930b35c8d971cab6a97d71f835e3b27b8fdb1f8 and reusable workflow
blob 7d94c7db33f0941885d7331cff3e56b5819109ba. Local canonical
checker exact blob79fe6bb5c3fd2be5ff3bfa95f4175e23c94587dc.
Shared Git rule canonical blobd7c3cc5ebf3db68f9d466c8846d085e8c331758b
and verification06fae4a94d1b0ddbc283c118c0c4c504e635e9a5 reviewed;
existing AGENTS/old historical rule pins are unchanged. Separate Phase1
merge-method/auto-delete adoption must be independently verified/authorized.

## Invariants and source binding

- Existing Tests workflow id470313304, exact path .github/workflows/ci.yml,
  blob b07f3b5d37c64ec6044360c5883d496eefe479af, SHA256
  d850840e358972a5b61aee35f74ba1217589fa4f06b38d71901d6759d84fc01d,
  sole required job offline; existing npm test/npm run verify.
  No changes to application, Tests, advisory CodeQL/ScanCode or Pages
  manual-only release workflow. No new dependency or workflow dispatch.
- Exact public bridge adapted from accepted Mirror #19 merge4f492cab
  blob97799cccf83f3fd51d3016c33f1dd7fb46ee4aec: Tests completed
  workflow_run (only PR events with exact workflow ID) or issue_comment
  created/edited/deleted on PR with OWNER/MEMBER/COLLABORATOR association.
  Adds exact ForkLens repository name and numeric ID guard, exact Tests workflow
  ID, fixed shell repo; removes unreachable pull_request_target admission and
  unrelated HEAD fallback. No pull_request_target trigger, checkout of PR,
  downloaded PR artifacts, environment, secrets inheritance or external route.
  Only required contents/actions/issues/PR metadata reads plus checks write;
  resolver narrower. Calls reusable policy immutable merged SHA and exact
  resolved HEAD after resolver success, same per-repo/head concurrency.
  The resolver retains accepted in-progress posting with maximum three attempts;
  uncertainty may create duplicate remote check records and is NOT durable CAS.
  Existing canonical #285 same-app producer provenance and #286 lifecycle/liveness
  are still open limitations; source compatibility does not prove native refusal.
- Exact canonical profile mirrored at .github/merge-gate/canonical-profile.v1.json;
  .github/merge-gate/check.py is byte-identical canonical checker. Local profile
  exactly one required job and existing commands, no coverage invention.
- Additional strict checker validates exact parsed YAML event/permissions/pin/HEAD,
  duplicate keys, exact canonical blob bytes and CI digest; no broader trigger.
  Bounded independent literal admission model 640 worlds, 22 admits, FP/FN0/0
  (not execution of GitHub's expression engine). Actual extracted resolver
  Bash invoked only with inert local fake gh and sleep, exact PATH check ensures
  no real gh fallback, no inherited credentials; 7 explicit controls including
  valid required workflow and trusted-comment resolution, wrong repo/invalid
  SHA/PR number/malformed readback, and 3 failed in-progress posts with no
  resolved output. 14 killed mutations (9 YAML policy, 2 inventory, 3 shell
  omission) via the actual validator/inert resolver. Models do not prove the
  provider event delivery, actual producer identity, check-write permission,
  inability of other same-app producers to publish a same-name check,
  delivery on PR lifecycle changes, or remote retry atomicity.

## Local receipts

Exact local commands (repo root; existing Python/PyYAML, no install):
- python -I -B .github/merge-gate/check.py --repo-root . --canonical-profile .github/merge-gate/canonical-profile.v1.json
- python -I -B -O .github/merge-gate/check.py --repo-root . --canonical-profile .github/merge-gate/canonical-profile.v1.json
- python -I -B verification/merge-gate-bootstrap/check.py
- python -I -B -O verification/merge-gate-bootstrap/check.py

Native Windows CPython3.12.0, Git Bash selected with BOOTSTRAP_TEST_BASH;
all four exit0. WSL Ubuntu22.04 Python3.10 and /bin/bash all four exit0
using absolute repo/profile paths and BOOTSTRAP_TEST_BASH=/bin/bash; initial
canonical CLI wrong working path exited1, corrected command path only, no source
change. Strict checker normal/-O on both: 640 worlds,22 admits FP/FN0/0,
7 actual inert resolver controls,14 killed mutants. Canonical checker
required_jobs1 and local/canonical normalized SHA256
5e0ffc56a2d20d4fbcdbebdf49f94a374f18bbf2240add566918ccb268159e3d /
df21bb01e1b938106ce34208841e62d0837f1203f28e010df5fba8b387213dce.
Native Windows Node26.13.0 (existing >=22 engine, not hosted exact Node22):
npm test exit0 23/23, npm run verify exit0 existing aggregate proof; Windows
existing Bash Pages deployment recheck explicitly NOT RUN by prior harness.
WSL Node unavailable, JS regression NOT RUN there. No actual hosted CI,
check-writing, browser/production or provider calls for this candidate.

Exact raw SHA256:
- bridge c83f0dd4dfaddfa45602a2e31e14107c5dd4497b35a1fcf0322da24511fbe9c6
- local profile 1d359c7dedc57a610655b2ce76804071fd638fad05c2b74ee4ca792b0e23238c
- canonical profile c1a7d525387a3393cfd8d3058c542208e3c914690ce3d80ef75f3faae6ae324
- canonical checker a9ede3692d24a03ed39a3e9e6dd3735f1a5881a332f9be7b031c740a5a170b1f
- strict checker efed93d33ea6bebe1ea12c105481af34ace7c5a1fe33fe53cbb3f228f82f6888

## Separate activation gates (not authorized here)

GitHub workflow_run and issue_comment trigger only if workflow exists on
default branch. See https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows.
A future separately authorized bootstrap PR can use existing Tests and
CodeQL, no new check writing until default-branch registration. Merge of
this bridge is itself a producer-registration event and requires exact
owner approval, independent current HEAD/base review, ordinary green CI,
existing provider metadata/no deploy drift, and a declared bounded
activation/rehearsal plan. No PR/default-branch mutation performed here.
Actual hosted rehearsal separately approved: one owned benign synthetic
PR, ordinary Tests positive completion, DRAFT/non-ready HOLD; normal Ready
when allowed, missing exact-review HOLD; truthful designated independent
review comment and exact current HEAD/base -> eligible witness. Any
stale/revoked review and failed/skipped Tests controls need separately
approved exact revisions and no fake review or gate bypass. Confirm actual
check producer identity, check-run state/receipt and lifecycle before any
native quality-required status configuration. #285/#286 remain OPEN;
these receipts do not establish full enforcement. No new integration
permission, native ruleset change, auto-delete, manual Pages deployment,
scanner or release activity. Existing external contributor work remains
untouched. Phase1 consumer operational cleanup remains HOLD/#309.
