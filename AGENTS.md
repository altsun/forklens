# ForkLens agent guidance

This repository follows the shared [Git policy](https://github.com/altsun/agent-ops/blob/375b4d6ef149fd72670e6fec854d3d3aefab9951/catalog/rules/core/git.md)
and [risk-based verification policy](https://github.com/altsun/agent-ops/blob/c8e697af74d986270fa21459c13625dc611b605c/catalog/rules/core/verification.md)
from altsun/agent-ops. Check for current shared rules before changes; do not
silently weaken mandatory gates. The owner controls merge and deployment.
Never force-push, bypass a hook, use a direct main code push, or claim
production/security acceptance from bounded verification.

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
