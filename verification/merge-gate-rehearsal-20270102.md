# Synthetic merge-gate producer rehearsal (documentation only)

This unique owned PR is a non-operational rehearsal of the existing
protected-default-branch merge-gate bridge. It is intentionally not a product
feature or request to merge. No application, workflow, local profile, baseline
rule, deploy, data, or provider-test change is proposed.

Exact base: `9e9dfd4d91fa574d240033060dd55c9b74adcce9`. Existing canonical
policy: `85c9561369e841708362ba57c0680a4589c43b77`; required Tests workflow
470313304 and job `offline`. Existing bridge workflow 477547973 should observe
ordinary PR Tests completion. The independently observed gate must remain HOLD
on Draft and, after a normal Ready transition, on missing required review.
Only the designated independent reviewer on this exact HEAD can supply the
required attestation. Verify actual check IDs, conclusions, exact observed
revision, producer identity and review evidence before considering eligibility.
No native required-rule activation, branch cleanup, merge, close, or deployment
is authorized by this document. Contributor PR #26 is out of scope. The
same-application producer identity limitation and Draft-to-Ready re-evaluation
limit remain open (Agent Ops #285/#286). No actual check result is asserted.

## Source-scope check

Risk L1, inert documentation only. On the exact candidate revision:

    git diff --check 9e9dfd4d91fa574d240033060dd55c9b74adcce9 HEAD
    git diff --name-status 9e9dfd4d91fa574d240033060dd55c9b74adcce9 HEAD
    npm test
    npm run verify

The Git diff must contain exactly one new ordinary document:
`verification/merge-gate-rehearsal-20270102.md`. All pre-existing tracked Git
entries and executable behavior remain unchanged. No UI change; browser
screenshot acceptance is not applicable. Hosted workflow and native producer
observations are separate evidence, not implied by these source checks.
