# Contributor recognition L1 evidence

Exact base: `6760e880f3406b6d8eaa15cfd877a452a5e29901`. Maintained main branch; GitHub pull metadata read through authenticated connector, confirmed merged=true, author @hdphuc201, base=main, merge commit as listed. Literal independent receipt:

- [#30](https://github.com/altsun/forklens/pull/30) — `90a395a37c693b3461b6b18c03daf39dacf86657`
- [#31](https://github.com/altsun/forklens/pull/31) — `b555bad79e84132b5abd65c95376180a906a3d74`
- [#33](https://github.com/altsun/forklens/pull/33) — `d173933e78e971748713011a0e55d41b94de274b`
- [#34](https://github.com/altsun/forklens/pull/34) — `fff6d2f523fc1abc11ba4d690b9a5c6733629358`

The checker verifies exact path set, reversible insertion and unchanged README bytes, one contributor identity per README and exact PR links against the frozen literal receipt; local merge ancestry is checked separately. Other tracked paths/modes are preserved. Positive/negative controls check actual predicate. This is scoped L1 documentation evidence, not an authentication or live GitHub verification claim. No avatar request, live workflow, runtime test or release authority.

Existing Tests runs on PR and main push; ScanCode caller is main-push/dispatch only. Pages is manual exact-source dispatch, not requested.

Native Windows CPython 3.12.0: `python -I -B verification/contributor-recognition-20261229/check.py --staged` exit 0; one positive candidate, six named refusal controls (extra/missing paths, duplicate/wrong contributor, wrong PR, unrelated edit), all merged commit ancestry checks pass. Optimized `python -I -B -O verification/contributor-recognition-20261229/check.py --staged` explicit refusal exit 1. `git diff --cached --check` exit 0. After signing, replay checker with `HEAD`. No runtime or provider execution, live avatar fetching or deployment.
