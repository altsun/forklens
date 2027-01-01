# Revival Finder configurable upstream inactivity

Risk L3: incomplete source metadata influences a repository shortlist and
ranking, so stale, uncertain and false confirmation must remain distinguishable.
Original reviewed baseline: main 34a6ddfe7f9499eb7c2291070fec00cde814f808.
The original verification and screenshots remain historical evidence; the
existing 145-case oracle now explicitly exercises its original 180-day
configuration rather than the new default.

## Invariants and controls

- Default upstream inactivity = 30 days, allowed values exactly 30, 60, 90,
  180 and 365 days. Invalid value fails closed (no shortlist), not an implicit
  broader period. Non-archived qualifies only for a valid known push strictly
  older than the selected period: exact boundary is active. Explicit archive
  qualifies at every valid selection. Unknown, malformed or future push data
  is not stale. Push metadata is not necessarily commit or maintenance activity.
  Fork recent-push window remains 90 days, non-archived, no stars cutoff;
  prior identity/lineage protection remains.
- A verified default-branch comparison receipt stores bounded observations
  independently of the local upstream inactivity filter, so a comparison
  made while excluded can reappear if the filter lowers later. Receipt
  visibility still requires current threshold eligibility and exact identity,
  default branch, exploration time, and recent unique ahead commit date
  evidence. Unknown/future/old-only/partial dates remain explicit. An
  unsuccessful new compare or identity conflict clears affected receipts as
  before. No extra comparison, auto GET, poll, retry or persistence.
- Native select is shown/enabled only under Revival Finder, retains its value
  during mode switches, and changes local projection only. Cache keys include
  threshold; list page resets on threshold change. Promising remains the initial
  default, ordinary comparison/export/handoff unchanged. No new API,
  dependencies, deployment architecture or global repository search.

Independent literal oracle (revival-threshold-check.mjs): each allowed period
at -1ms, exact, +1ms and missing/future/archived cases; invalid types/values;
age ~70d fixture; lowering/raising/reselecting with prior verified receipt;
explicit current identity/branch/time mismatch and blocked-mode controls.
Expected statuses, eligibility and ordering are literal test data, not derived
from production functions. Actual 164 bounded worlds/controls, 23 Boolean
positive admits, misses/FP/FN 0/0/0, 11/11 non-equivalent actual source
mutations rejected. One redundant outer-gate 30-day mutant was equivalent
because the inner exact candidate gate constrained every valid 30+ selection,
so the negative control uses a materially incorrect 365-day outer gate.
Original 145-case/15-mutant suite remains non-vacuous.

## Reproduce and results

- Windows Node 26.13.0: npm test 23/23, npm run verify exit 0, both Revival
  suites pass; existing Bash-only Pages recheck expected not run.
- WSL Ubuntu 22.04 Node 22.24.0: both commands exit 0, 23/23, all verifiers
  including existing Bash recheck and both Revival suites pass.
- node verification/revival-threshold-check.mjs exact results as above.
- Existing Windows Chrome/Playwright synthetic revival-smoke.py (historical
  pre-Revival base) still passes desktop/mobile first-page, rate and identity
  controls, each before 5 and after 13 intercepted GETs, no unexpected external
  or page errors.
- Windows Python 3.12:
  python verification/revival-threshold-smoke.py --chrome <existing-Chrome>
  --base <clean-main-34a6ddfe-checkout> --screenshot-dir <isolated-output>.
  Actual desktop1280x900/mobile390x844. Fictional acme/widgets older push
  2026-10-22, clock 2027-01-01 09:00 UTC, direct quiet/widgets zero stars
  with recent push and default fork-main. Before 180-day excluded; after
  30/60 lists candidate, 90/180/365 excludes. Compare quiet while threshold90
  in Promising, explicitly switch back and lower via keyboard Home to30:
  receipt appears first (25 ahead, 1 behind, 20 partial dates), keyboard
  focus retained; reselect, invalid DOM value fail-closed and recovery, no
  automatic requests. Each before and after exactly 5 synthetic GETs (2
  exploration, 3 explicit compare), zero unexpected external or page errors;
  no body horizontal overflow at tested viewports. Eight paired screenshots
  (before/after shortlist and compared, desktop/mobile) versioned under verification/revival-threshold-screenshots/ after owner
  approval; manifest records byte lengths and
  hashes. Original screenshots not changed.

## Limits

Finite model and browser controls only; no provider honesty/maintenance,
complete fork network, date authenticity, real production, global search,
release lookup, native mobile OS or Linux browser claim. No live provider
request, purchased tool, dependency acquisition, remote push, PR, CI or
deployment. No separate performance benchmark; existing memo and 200-row
DOM cap reused. Comparison date evidence bounded to first-page snapshots.