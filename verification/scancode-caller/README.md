# Advisory ScanCode caller: scoped offline integration

Consumer: altsun/forklens, exact reviewed base `fff6d2f523fc1abc11ba4d690b9a5c6733629358`.
Central reusable workflow: `altsun/agent-ops/.github/workflows/scancode-license-receipt.yml@8a64412ac41cac519ae7e539f43aa3b157868b11`.
Root must independently verify that exact merged central SHA, signature, workflow identity, existing main CI and owner authority before publication; this generator cannot establish them.

L2 local caller identity and admission model. The exact caller exposes only default-main push and workflow_dispatch (no inputs), a fixed owned/public/nonfork repository identity, default branch and exact ref; permissions contents:read, no caller steps, secrets or options. The central workflow must independently enforce the same boundary. No raw scanner output or artifacts are authorized by this caller. Existing CD scope remains separately governed.

Exactly three added paths: the workflow, check.py and this evidence. In-repo check uses independently specified literal caller bytes, exact pre-existing base, added path set, literal finite expected tuples and typed Boolean guard projection. It compares 13,122 worlds, two admitted events, FP/FN=0 expected, ten modeled guard mutants and 13 source-byte/path negative controls. This is not a proof of GitHub expression semantics, hosted execution, actual content/license results, scanner correctness, vulnerability or legal compliance. No UI change.

Replay after staging (and again at signed HEAD):
- `python -I -B verification/scancode-caller/check.py --staged`
- `python -I -B -O verification/scancode-caller/check.py --staged` (expected exit 1)
- `python -I -B verification/scancode-caller/check.py HEAD`

## Actual staged native receipt

- Read-only GitHub metadata: active, public, owned nonfork default main; exact consumer base above. Existing AGENTS has pinned shared Git policy 375b4d6 and verification policy 28ce57b; no changes to existing guidance. Open contributor #26 affects only UI/browser files and no caller paths.
- Central merged Verified signature, exact tree `0bf66a842b00f75d2e0fd1488b4bd2a7daa4aa2b`, workflow blob `e74e829a7c11ba440c31d5d4c376e33b23ede005`. Reusable workflow has workflow_call only, contents:read, independent strict event/scope validation before checkout. Central ordinary main [CI 52314212274](https://github.com/altsun/agent-ops/actions/runs/52314212274) was in progress at staging; publication must await success and exact current source verification.
- Native Windows Python 3.12.0: staged normal command exit 0, optimized exit 1 with explicit expected reason `caller verifier requires assertions enabled` (not traceback), staged diff whitespace check exit 0. Receipt below.
- Existing ForkLens local offline checks on native Node v24.22.1: npm test exit 0 (23/23), npm run verify exit 0. Local Bash deployment recheck NOT RUN (Linux-runner scope). Existing Tests workflow PR/main applies; existing Pages workflow manual-only, no dispatch. Caller has no PR trigger, only default-main push or guarded manual dispatch. No scanner, provider, deployment, actual hosted workflow or UI test executed.

```json
{"admitted": 2, "base": "fff6d2f523fc1abc11ba4d690b9a5c6733629358", "central_file": "scancode-license-receipt.yml", "central_pin": "8a64412ac41cac519ae7e539f43aa3b157868b11", "changed_paths": [".github/workflows/scancode-license-inventory.yml", "verification/scancode-caller/README.md", "verification/scancode-caller/check.py"], "fn": 0, "fp": 0, "modeled_mutation_detections": {"default": 4, "event": 4, "fork": 4, "loose-fork": 2, "loose-private": 2, "owner": 4, "payload": 4, "private": 4, "ref": 4, "repo": 4}, "negative": 13, "negative_controls": ["arbitrary-input", "extra-trigger", "missing-fork-guard", "missing-public-guard", "mutable-pin", "raw-artifact-step", "secret-inheritance", "write-permission", "wrong-branch", "wrong-pin", "wrong-repository", "missing-path", "extra-path"], "positive": 1, "repo": "forklens", "scope": "exact local caller bytes and finite model; no workflow execution", "status": "PASS", "workflow_sha256": "a225816de28f93c3ff13a8c75e81dd5f5bd769d5db3a352f0fbe9c2de1e12a0b", "worlds": 13122}
```
