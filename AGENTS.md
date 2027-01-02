# ForkLens agent guidance

This repository follows the shared [Git policy](https://github.com/altsun/agent-ops/blob/375b4d6ef149fd72670e6fec854d3d3aefab9951/catalog/rules/core/git.md)
and [risk-based verification policy](https://github.com/altsun/agent-ops/blob/16f31278cfba635fb4770d369ee252f9edb7d95c/catalog/rules/core/verification.md)
from altsun/agent-ops. Check for current shared rules before changes; do not
silently weaken mandatory gates. The owner controls merge and deployment.
Never force-push, bypass a hook, use a direct main code push, or claim
production/security acceptance from bounded verification.

## Reviewer designations

Generated from `catalog/agents.yaml`; edit that source, not this section.
Use the creating agent's stable `agent:<slug>` attribution as the key.

- Default for agents without an entry: `gpt-6.2-astra`.
- `deepseek` (DeepSeek): reviewer model `deepseek-flash`.
- `mana` (Mana): reviewer model `gpt-6.2-astra`.

Source: [Agent Ops reviewer registry](https://github.com/altsun/agent-ops/blob/16f31278cfba635fb4770d369ee252f9edb7d95c/catalog/agents.yaml).

Local invariants:

- Public GitHub REST GET only; no token collection, persistence, telemetry,
  user data, automatic fork/sync/merge, or external writes.
- Construct API/web links from validated identities; never follow an arbitrary
  response-supplied URL. Render untrusted values as text.
- Bound page count and response size, and refuse stale request results.
- Verify exact repository identities (including matching numeric parent ID
  and canonical name) and authoritative default refs before comparing a
  direct fork. Preserve provider totals independently from the bounded
  preview and reject contradictory count/status combinations. Never treat
  unavailable data as success.
- Keep the app dependency-free unless a new dependency is explicitly justified.
  Test with synthetic data; no live API call, deployment or paid service
  without explicit owner approval.
- Before proposing merge, require current CI and the independent reviewer
  designated by the shared policy on the exact current HEAD.

Run npm test and npm run verify before committing. Re-run the native
synthetic browser entrypoint when relevant; disclose unavailable checks.

## Shared agent-created issue attribution rule

Read and follow [the shared issue attribution rule](.agents/rules/shared/issue-attribution.md).
For the preceding PR attribution requirements referenced by this issue rule, read [the existing pinned PR attribution section](https://github.com/altsun/agent-ops/blob/375b4d6ef149fd72670e6fec854d3d3aefab9951/catalog/rules/core/git.md#agent-created-pull-request-attribution).
Pinned source: [Agent Ops core Git rule, issue attribution section](https://github.com/altsun/agent-ops/blob/2415ba5ff57e52eb5e72416fa6374fae5c8cb8e7/catalog/rules/core/git.md#agent-created-issue-attribution).

This adopts only that section for the `main` branch; existing PR attribution and all other policy pins remain unchanged.
See [local adoption verification](verification/issue-attribution/README.md) and [canonical offline issue checks](https://github.com/altsun/agent-ops/blob/2415ba5ff57e52eb5e72416fa6374fae5c8cb8e7/verification/issue-attribution/README.md).
No new issue, label, contributor, release or deployment authority is granted.

## Shared merge-commit and post-merge governance (Phase 1)

Read and follow [the shared merge and cleanup governance sections](.agents/rules/shared/merge-cleanup-governance.md).
This adoption applies only to the owner-controlled `main` branch and its
reviewed PRs. Preserve all real refs and worktrees; **no operational cleanup,
automatic branch deletion, cleanup task, executor or hook installation**.
Phase 2 remains HOLD under Agent Ops #309; overall #288 remains open.
Repository merge settings and protected-branch rules require separate
authorized, verified changes; this file does not make or authorize them.
All existing attribution, verification and independent review rules remain
in effect. Preserve the application's public read-only behavior, existing
merge-gate source and historical receipts. This guidance-only adoption grants
no new check producer, workflow dispatch, publication or deployment authority.
The existing manual-only Pages workflow and its exact CI admission remain
unchanged; contributor work and the separate reviewed rehearsal stay untouched.

Pinned canonical sections: [Merge commits](https://github.com/altsun/agent-ops/blob/320b1385ca3cde6140c07b17b60bebab3d491efb/catalog/rules/core/git.md#merge-commits-required)
and [Post-merge cleanup](https://github.com/altsun/agent-ops/blob/320b1385ca3cde6140c07b17b60bebab3d491efb/catalog/rules/core/git.md#post-merge-cleanup).
See the [offline adoption evidence](verification/shared-rule-merge-cleanup-adoption/README.md).
