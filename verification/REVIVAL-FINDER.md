# Revival Finder verification

Risk L3: user-facing classification and prioritization from incomplete
provider evidence; misleading identity or activity claims can cause bad
repository selection. No operation, token, transport, export, or deployment
authority is added. Existing GitHub transport/identity gates are unchanged.

## Invariants and oracle

- Upstream eligible iff explicitly archived or a valid known push is strictly
  older than 180 days at exploration time. Exactly 180 is not stale.
- Candidate must be a listed non-archived fork, recent known push inclusive
  90 days, distinct identity; omitted parent remains provisional until
  the existing explicit compare proves direct lineage. Unknown/future and
  archived forks do not qualify. No star cutoff.
- Confirmation is only a **recent observed unique commit signal**, not a
  classifier of human maintenance. A client-verified default-branch comparison
  with ahead > 0 and a valid returned author date in the inclusive 90-day
  window at comparison time is required. The latest valid observed date
  excludes missing/future timestamps. The total ahead and date coverage
  are independent; any unknown or unreturned date makes the receipt partial.
  Identical/behind-only, old-only, failed, custom-ref, stale-identity or missing
  receipts cannot confirm continuation. Only the first page is used, including
  when the user explicitly loads later pinned pages. Git author dates are
  user-supplied metadata and not authenticated wall-clock development time.
- Stable order: confirmed signal first, newest observed metadata push, name;
  zero-star candidates are not penalized. Other sort modes and subject search,
  comparison export and handoff are unchanged. No auto requests, additional
  endpoints or retries; generation and lineage invalidation remain authoritative.
  The shortlist is only over retained public metadata, not global discovery.
- Receipt state is in memory and cleared on new exploration, new unsuccessful
  compare for that row, or identity conflict. Observations are historical
  snapshots, not a claim of current tip or ongoing future activity.

The independent oracle in revival-check.mjs uses literal upstream eligibility
and fork date boundary tables, literal expected receipt date/coverage/status
and ordered fixture identities, not implementation output as expectations.
It checks 145 bounded assertions/worlds, 21 boolean positive admits, FP/FN
0/0, 15/15 actual source omission/boundary mutants killed. These are finite
known-answer and cross-product observations, not production precision/recall.
Non-vacuity: positive admits, negatives, exact thresholds, zero-star vs high
stars, old/unknown/future dates, duplicate commits, conflicting identities,
partial first-page, zero ahead, custom refs, and blocked list all exercised.

## Commands and actual results

From the exact isolated changed source:
- Windows Node 26.13.0: npm test 23/23 and npm run verify exit 0, existing
  Bash-only recheck expected not run on Windows.
- WSL Ubuntu 22.04 Node 22.24.0: npm test 23/23 and npm run verify exit 0,
  including actual 14 Bash recheck worlds and 4/4 existing mutants.
- node verification/revival-check.mjs: 145 bounded worlds/controls,
  misses/FP/FN=0/0/0; 15/15 source mutants detected on each runtime.
- Windows Python 3.12 + existing Playwright Chromium/Chrome:
  python verification/revival-smoke.py --chrome <existing-Chrome-path>
  --base <clean-base-checkout> --screenshot-dir <isolated-evidence-dir>.
  Before base 2102e7fdf949675ef09d934e7721ce017df686b6, after changed source.
  Desktop1280x900 and mobile390x844, same public synthetic acme/widgets fixtures,
  fixed UTC time 2026-07-01. 2 initial mocked GETs, mode/filter no requests,
  manual compare 3 GETs, zero-star ahead25/behind1 with first20 partial dates
  outranks 900-star candidate. Identical manual compare gives zero ahead;
  explicit rate failure invalidates old receipt; mode switch causes zero retry.
  Explicit identity drift stops before compare GET, clears receipts and requires
  exploration again. 5 GET total per before, 13 per after, zero unexpected
  external requests and zero page errors. No horizontal body overflow at tested
  viewports. Eight synthetic screenshot files are identified in the manifest
  (shortlist and compared per desktop/mobile, before/after); they are versioned
  under verification/revival-screenshots/ after separate owner approval. Capture preceded only
  the added identity-drift browser assertion, with no intervening UI change.

## Limits

The finite model does not prove provider honesty, unbounded histories, timestamp
authenticity, actual maintenance, release freshness, or completeness of fork
enumeration. Future/absent dates are not stale; a recent push alone is neither
unique modification nor maintenance. No provider API, private repository,
real user data, paid tool, actual release lookup or global search, CI or Pages
deployment was used. Native Linux Node was exercised; Linux browser, real mobile
OS/assistive technology, actual network latency and provider behavior NOT RUN.
Performance: reuse existing memoized projection; one linear evidence map and
sort over retained rows, render existing 200-row page cap. No separate load
benchmark measured. Existing scale verifier retained.