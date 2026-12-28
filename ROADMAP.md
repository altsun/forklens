# ForkLens roadmap

This roadmap tracks [altsun/forklens](https://github.com/altsun/forklens).
Milestone numbers indicate scope, not package releases or committed dates.
The package remains 0.1.0. The current product direction is public, read-only
fork discovery, comparison and evidence handoff, not repository integration.

## Shipped and verified

The [public GitHub Pages app](https://altsun.github.io/forklens/) was published
from [exact main 6fcc1ca](https://github.com/altsun/forklens/commit/6fcc1ca3ca9dbdf9a1bbcb541b39320db49eef45).
[Pages run 52146985299](https://github.com/altsun/forklens/actions/runs/52146985299)
completed build and deployment. Five of five served HTTPS assets returned 200,
expected MIME types and exact reviewed SHA-256 bytes. This was static identity
acceptance only, not a new live functional GitHub API smoke. The
[attribution-rule sync #17](https://github.com/altsun/forklens/pull/17) changed
only the Git policy pin, not the deployed app bytes from #16.

| Milestone | Status | Delivered scope and evidence |
| --- | --- | --- |
| 0.1 | Shipped | Public read-only explorer; numeric direct-fork identity, default-ref comparison and bounded previews. [Verification](verification/README.md). |
| 0.2 | Shipped | Public Pages launch, guided example, share URL, keyboard/mobile/light-dark behavior; prefill never initiates API requests. [Receipt](verification/ROADMAP-02.md). |
| 0.3 | Shipped | Transparent recent/stale/unknown/archive signals, ranking and local observed commit-subject search with honest limits. [Receipt](verification/ROADMAP-03.md). |
| 0.4 | Shipped | Explicit branch/SHA selection, immutable comparison, bounded commit and file previews, local Markdown/JSON export. [Receipt](verification/ROADMAP-04.md). |
| 0.5 | Offline prototype | HOLD review plan and fixed synthetic Git conflict demonstration. No actual repository checkout, fetch or integration. [Prototype](prototypes/reviver/README.md) and [receipt](verification/ROADMAP-05.md). |
| 0.6 | Read-only handoff available | Standalone audit-v1 converter/validator, local browser handoff and separate Agent Ops CLI adapter; no installed hook/plugin, telemetry or remote authority. [Prototype](prototypes/audit/README.md) and [receipt](verification/ROADMAP-06.md). |

### Discovery and reliability follow-ups (P1/P2 shipped)

[Search follow-up #8](https://github.com/altsun/forklens/pull/8) extends metadata
discovery beyond the first 100. [P1 #10](https://github.com/altsun/forklens/pull/10)
merged as [1ea6999](https://github.com/altsun/forklens/commit/1ea6999f0d50a575ca4bae94069fbfa5dbd65485):
cached ranking/projection, exact username or repository locator including renamed
direct forks, and explicit direct-parent versus root/source classification.
A nested or same-root result is a candidate link, not authority to compare.
Unknown and contradictory identities remain refused or HOLD; a username-only
shortcut cannot rule out renamed or nested forks.

Search more of network loads at most ten additional public fork-list pages per
explicit action, up to 500 pages / 50,000 API entries per exploration. All
retained metadata can be filtered and sorted, with at most 200 rendered rows.
Stop/resume, cursor/partial coverage and identity conflict handling remain.
The [P1 synthetic receipt](verification/ROADMAP-P1.md) records a matched
10,100-entry baseline/candidate measurement (34.614 to 24.962 seconds) and a
50,000-entry candidate run (133.683 seconds). The full baseline did not finish;
there is no full-size paired speedup claim. These historical fixture timings
are not measurements of current hosted traffic or other devices. The
[search receipt](verification/NETWORK-SEARCH.md) covers earlier scoped controls.
Provider visibility, page drift, duplicates/skipped rows, rate limits and the
cap prevent an instantaneous or exhaustive census. Commit subjects remain
manually observed bounded previews, not network-wide history search.

[P2 #15](https://github.com/altsun/forklens/pull/15) merged as
[919b225](https://github.com/altsun/forklens/commit/919b225a009abd8f513588acdbe82a40b720c380).
Last-observed public budget, reset/unknown states, explicit hold/retry,
15-second native active-time GET/body deadline, cancellation/focus recovery and
valid partial pinned-page retry are implemented. Action-local raw zero stops
chained GETs even when an effective global hold expires before body completion.
The [P2 receipt](verification/ROADMAP-P2.md) records bounded rate/overlap controls,
12 actual source mutants and native reliability32 synthetic GET acceptance.
Actual quota behavior and full accessibility conformance remain unverified;
no polling, hidden retry or cross-tab budget guarantee.

### Read-only audit handoff (P3 shipped within scope)

[P3 interoperability #11](https://github.com/altsun/forklens/pull/11) merged as
[cd1b943](https://github.com/altsun/forklens/commit/cd1b943c6458280e112939794bd7353353dfdcab).
[Interop proof](verification/ROADMAP-P3-INTEROP.md) binds canonical export, HOLD
plan and audit, with deterministic source/identity/timestamp evidence. The
published [UI handoff #16](https://github.com/altsun/forklens/pull/16) merged as
[00256ac](https://github.com/altsun/forklens/commit/00256acfe427404c007794e2e81605b83d2dbb33).
It explicitly prepares two downloadable local files from a pinned, unblocked
comparison with observed additional commits: the exact existing comparison JSON
and a privacy-minimized `forklens.audit-handoff.v1` manifest with SHA-256 and
expected repository names/numeric IDs/full immutable SHAs. Identity confirmation
remains independent; stale or pending results refuse. No automatic upload,
file read, network request, shell command, token or storage is introduced.
The [handoff proof](verification/AUDIT-HANDOFF.md) includes native synthetic
actual CLI HOLD/source-binding roundtrip, exact bytes, stale digest invalidation,
known-answer cross-project hashes and refusals.

[Agent Ops #154](https://github.com/altsun/agent-ops/pull/154) merged as
[c3ad341](https://github.com/altsun/agent-ops/commit/c3ad34175759b9a463a2b81779268d93c44b8d01),
with [exact main CI 52146358770](https://github.com/altsun/agent-ops/actions/runs/52146358770)
success (four applicable checks, expected OSV fixture skip). The standalone
read-only adapter validates explicitly selected local files and emits a
privacy-minimized HOLD audit. Cross-project synthetic bytes/source-binding were
verified; no real-world input or production installation is required or claimed.
The adapter is not a dashboard/metrics/billing event, live GitHub identity
check or permission to perform Git actions. Neither checkout nor telemetry is
required for this read-only goal. Actual repository integration, installation,
real provider acceptance and current live functional API smoke remain NOT RUN.

### Contributor acceptance follow-ups (shipped)

Issue [#13](https://github.com/altsun/forklens/issues/13) closed through
[#20](https://github.com/altsun/forklens/pull/20), merged as
[f2f3773](https://github.com/altsun/forklens/commit/f2f37737ce904c300ca43c06cb8fb9064ebefff4).
The [offline CLI tests](tests/cli.test.mjs) execute the reviewed local serve
entrypoint with seven malformed argument cases and three well-formed
out-of-range ports. They require exit 1, exact diagnostics and no stdout;
no listener is started in these refusal witnesses. [PR CI 52163653759](https://github.com/altsun/forklens/actions/runs/52163653759)
passed. This is a parser-boundary test, not a real network or hosted claim.
Issue [#14](https://github.com/altsun/forklens/issues/14) closed through
[#21](https://github.com/altsun/forklens/pull/21), merged as
[298728f](https://github.com/altsun/forklens/commit/298728f23f65b27bdaffbcb9929eb5d707694a69).
The [local setup troubleshooting guide](README.md#local-setup-troubleshooting)
covers Node version, loopback, alternate port, stopping and test/verify.
[PR CI 52163865152](https://github.com/altsun/forklens/actions/runs/52163865152)
passed; the [onboarding baseline](CONTRIBUTING.md) and
[scope receipt](verification/CONTRIBUTION-ONBOARDING.md) remain.
These are test/documentation improvements, not a new Pages publication.

## Next priorities

### P4 - Focused accessibility and local interaction

- [#18](https://github.com/altsun/forklens/issues/18): add native synthetic
  selection-state regression across multiple fork selections, filter/list rebuild
  and focus retention; exactly the selected visible row is pressed. Use keyboard
  controls and report DOM scope, not a screen-reader conformance claim.
- [#22](https://github.com/altsun/forklens/issues/22): provide a keyboard-accessible
  reset for both text filters, both checkboxes, default Promising signals sort
  and first local result page, while preserving loaded metadata, selection,
  observed commits, cursor and source identity. Clear obsolete owner lookup
  display. Native synthetic checks cover combined/no-match/default filter
  states, expected row order, zero added requests and a left-active negative.
- [#24](https://github.com/altsun/forklens/issues/24): add a first-Tab skip link
  to main content, visible on focus, with meaningful Enter/next-Tab behavior on
  desktop and narrow viewport. Preserve share-fragment and loaded state;
  negative control for wrong/missing target; no API request or other action.

Acceptance: actual local/native fixtures and independent expected outcomes,
negative/non-vacuity controls for behavior changes; no permission expansion,
new dependency or release inherent in these issues.

### P5 - Read-only evidence usability and interoperability

Clarify input/output provenance and local two-file handoff instructions,
standalone adapter invocation, source-versus-structural binding and
independent identity confirmation. Help users interpret partial/unavailable
counts, digest mismatch and HOLD; distinguish public observed comparison from
CI/security/billing assertions. Test known-answer portable bytes on supported
platforms, malformed/tampered/stale inputs and privacy exclusions; never
collect raw private content or infer provider authority from a valid receipt.
No telemetry, remote send, installer, Git execution or actual integration is
required. Any future real repository operation would need an independently
requested, explicitly approved narrow scope rather than becoming a default.

### P6 - Discovery evidence and cross-device reliability

Improve discovery only where measurement shows a gap: exact locator usability,
unknown/renamed/nested distinctions, loaded-only versus provider search
coverage, explicit pagination, and user-understandable quota/cancel/resume
states. Characterize responsiveness/memory on representative devices using
fixed synthetic fixtures and measured bounds, without treating historic P1
figures as current end-to-end performance. Verify slow/offline and focus
behavior with deterministic controls. Any real public API smoke is a separate
bounded consent decision: declare small request budget, stop on error/rate
limit, no automatic retries or quota exhaustion, report what was not run.

## Standing boundaries

ForkLens remains public-only and read-only with respect to GitHub. No token
collection, persistence, telemetry, automatic fork/sync/push/merge or paid
service. The unauthenticated request budget is shared and finite; preserve
visible limits, user-controlled actions and fail-closed handling of inconsistent
or unavailable data. A local fixture or successfully bound audit is not
provider provenance, overall security PASS or permission to act. Any new
permission, hosting change or real integration requires separate approval.
See [project rules](AGENTS.md) and [current limitations](README.md#boundaries-and-known-limitations).

## Roadmap documentation verification (L1)

Previous roadmap receipts remain in Git history. This update changes only
ROADMAP.md against exact reviewed base
`fbc1e2a1681bc1d473f41143f3f4f141d39a067c`. Every other tracked path retains
its exact blob and mode. Recheck the revision using:

    git diff --name-status fbc1e2a1681bc1d473f41143f3f4f141d39a067c HEAD
    git diff --exit-code fbc1e2a1681bc1d473f41143f3f4f141d39a067c HEAD -- . ':(exclude)ROADMAP.md'

Only ROADMAP.md may appear in the first command; the second must exit zero.
Check local document links and run the existing tests/verifier. This is
tracked-content invariance for a documentation-only change, not new
application or hosted behavior proof and not a deployment.
