# ForkLens (altsun/forklens)

Find the public GitHub forks worth exploring. ForkLens is a small, dependency-free,
read-only browser application for discovering repository forks and comparing
their current default branches.

## Run locally

Requirements: Node.js 22 or later. No package installation, token, account
connection, backend, telemetry, or API billing is required.

    npm start

Open http://127.0.0.1:4173/ and enter a public repository as owner/repository or
a canonical HTTPS GitHub repository URL (a clone suffix is also accepted).
Choosing **Try an example** or opening a share link only fills the repository
field. Select **Explore forks** to make requests. **Copy share link** creates
a canonical fragment such as `/#repo=octocat%2FHello-World`; it preserves the
current hosting path, strips unrelated query parameters, and does not include
credentials or trigger exploration. If clipboard access fails, select the
displayed link and copy it manually.

The local server only listens on loopback and serves a literal static asset
allowlist. Stop it with Ctrl+C. Use npm start -- --port 4174 for a different
local port.

### Local setup troubleshooting

Check the installed Node.js version before starting ForkLens:

    node --version

Node.js 22 or later is required. No dependency installation is needed.

From the repository root, start the local server:

    npm start

| Symptom | Resolution |
| --- | --- |
| Node.js is missing or older than version 22 | Install or switch to Node.js 22 or later. |
| `Local server failed: EADDRINUSE` | Choose another available local port. |
| Browser cannot reach the server | Confirm the process is running and open the exact loopback URL printed in the terminal. |
| HTTP 404 | Open the root URL; the server only serves explicitly allowed static assets. |

If port 4173 is occupied, try another available port:

    npm start -- --port 4174

Open http://127.0.0.1:4174/ and stop the server with Ctrl+C in the terminal where it is running.

Run the standard offline checks from the repository root:

    npm test
    npm run verify

Use synthetic fixtures rather than live GitHub requests. See the
[contributor guide](CONTRIBUTING.md) and
[verification instructions](verification/README.md) for details.

## Offline Pages bundle (0.2 preparation)

To prepare the exact five static assets for local review, provide a new
output directory:

    node scripts/pages-bundle.mjs --output /path/to/new-directory

The command writes only index.html, styles.css, and the three src modules,
prints their SHA-256 hashes, refuses an existing destination, and performs
no network or deployment operation. The synthetic native browser fixture
serves that bundle at a Pages-style subpath. The manual Pages workflow requires separate approval and exact main CI
before running; see [the release gate](verification/PAGES-RELEASE.md).
Actual hosting, MIME behavior, public API requests and live rate limits
remain unverified. See [the 0.2 receipt](verification/ROADMAP-02.md).

## What it does

- Verify public repository identity and show stars, reported forks, and default branch.
- Browse fork pages ordered by GitHub's stargazer sort, then filter and sort the
  **loaded** results by name, language, description, stars, forks, update or push time.
  The Promising signals sort ranks recent (pushed within 90 days of exploration),
  stale, unknown, then archived, with ties by stars and name. Filter known
  stale pushes or archives independently; unknown/future push dates are not
  evidence of staleness. These are signals, not a maintenance or quality score.
- Search more of network explicitly loads up to ten additional public fork
  metadata pages per click, with a hard ceiling of 500 pages (50,000 API entries)
  per exploration; stop, resume manually, or load one page. A reported zero
  budget stops the current action, including chained comparison requests.
  Known future reset/Retry-After limits (integer seconds) refuse new requests
  until an explicit action after the displayed time; unavailable headers remain
  unknown, not an inferred renewed quota. Each GET and body read has a
  15-second browser deadline; errors/cancellation retain appropriate prior results.
  API exhaustion, reported counts, skipped/duplicate rows and cap/partial
  coverage are displayed without claiming a stable, private or nested census.
- Find owner or exact repository accepts a username (same-name shortcut), an
  exact owner/repository, or a GitHub URL, using one user-initiated public GET.
  A renamed candidate is comparable only with matching direct parent ID/name.
  A matching reported source root without matching direct parent merely gives
  a nested or same-root candidate link, not descendant proof or compare authority.
  Missing/contradictory lineage refuses or requires a fresh exploration. Lookup
  does not expand paged coverage; no requests on keystrokes. Search and sorting
  cover all retained metadata, with 200 rendered rows at once and up to 100
  separately retained direct lookup results.
- Choose a fork to compare. ForkLens refetches both repositories, verifies
  their numeric IDs, the parent repository's matching numeric ID and canonical
  name, and uses the actual
  GitHub default branch names by default. Open **Precise comparison** in the
  comparison panel to select an explicit branch or full 40-character commit
  SHA on either side, or pin both default branches. Both verified refs then
  resolve to immutable SHAs. GitHub's comparison supplies ahead/behind,
  status and total commit counts; the first page shows up to 20 commits.
  Only a pinned comparison can explicitly load additional pages (up to five
  pages / 100 commits, each page rechecks repository identity and lineage).
  Contradictory counts or an incomplete direct-lineage identity refuse rather
  than display a misleading comparison. Cancel an in-flight comparison or
  pinned page explicitly; a canceled later page retains the previous verified
  page and permits a new explicit request. Export is unavailable while a new
  comparison/page is pending, and definitive identity conflicts clear it.
- Compare a fork explicitly to retain its latest successful observed ahead/behind
  counts, refs, observation time and available bounded first-page subjects for this
  exploration. Search observed commit subjects locally, across only those
  returned first pages (up to 20 subjects, first 300 UTF-16 code units each).
  Missing subjects, unreturned history and uncompared forks are not searched.
  The inspected count is visible; search and filters make no API requests.
- View up to 30 changed-file records from the comparison's returned first
  page; no exhaustive file total or patch contents. Export the selected
  observed comparison, exact refs, timestamps, loaded commits, limited files
  and partial-result labels as local Markdown or JSON. Exports are user-click
  downloads, with no remote request.
- For a pinned, unblocked comparison with additional commits, explicitly prepare
  an Agent Ops audit handoff. Download the exact comparison JSON and separate
  privacy-minimized manifest (source SHA-256, expected repository names/IDs and
  full immutable SHAs). Confirm these independently before selecting both local
  files in a read-only adapter. No automatic upload, provider verification,
  integration, telemetry or new authority; all downstream results remain HOLD.
  See [the handoff contract and replay](verification/AUDIT-HANDOFF.md).
- Open the corresponding repositories, compare page, or commit on GitHub.
  No automatic fork, sync, merge, issue comment, push, or other write action.

ForkLens deliberately makes public, unauthenticated GET requests to
api.github.com only. The browser may perform a CORS preflight. It never follows
response-supplied links or redirects or sends credentials; all links are
constructed from validated repository/ref identities. No storage, cookies,
analytics, external images or API token input. GitHub receives the requested
public repository information when you choose to explore or compare.

## Local reviver preview prototype (0.5 preparation)

The optional, standalone Node prototype produces a HOLD-only review plan
from an explicitly selected canonical 0.4 JSON comparison export and separately
provided expected identities/digest. A separate mode demonstrates conflict
classification in fresh **synthetic** Git object databases only. It is not
integrated into the browser app, does not accept an actual repository path
for conflict preview, and has no real-repository integration authority.
See [the reviver prototype](prototypes/reviver/README.md) and
[verification receipt](verification/ROADMAP-05.md).

## Local audit artifact prototype (0.6 preparation)

A separate offline Node converter derives a privacy-minimized
forklens.audit.v1 JSON record from a selected pinned 0.4 export and the
reproducible 0.5 HOLD plan. Inspect schema alone or explicitly verify the
source/plan binding. Output is stdout only and always HOLD; no Agent Ops
installation, telemetry, upload, dashboard integration, provider call or
automation. See [the audit prototype](prototypes/audit/README.md) and
[verification receipt](verification/ROADMAP-06.md).

## Boundaries and known limitations

- Public-only by design; no authenticated or private repository support.
- GitHub imposes unauthenticated request limits (normally 60 per hour per
  originating IP, shared with other clients). ForkLens shows the available
  rate information; no automatic retries. Large fork networks are intentionally
  partial and may change while browsing. Loaded-only filtering is not a
  complete network census or an estimate of all active forks.
- Default comparison retains three explicit GETs. Precise comparison uses
  five (two metadata checks, two ref resolutions, one comparison); every
  additional explicit page uses three, up to 17 GETs for one pinned five-page
  comparison, excluding the original exploration or user-driven retries.
  Unavailable or inconsistent pages refuse instead of guessing or following
  supplied next URLs. A pinned ref remains the chosen immutable snapshot even
  if its branch moves.
- A comparison is a snapshot of GitHub's branch/ref resolution at request
  time; a branch can move immediately afterward. ForkLens does not infer
  mergeability, commit safety, freshness of each data source, or compatibility.
  It does not compare unrelated or unverifiable fork lineages.
- Repository redirects/renames are not followed: enter the current canonical
  identity if GitHub moves a repository. Unusual or unrecognized names/refs,
  inconsistent API responses or bodies over 5 MB fail closed.
- This is a local static app, not a deployed service. Live GitHub API results,
  real rate-limit behavior and hosted availability are not part of the
  synthetic acceptance receipt.

## Verification

    npm test
    npm run verify

See [verification/README.md](verification/README.md) for the L3 specification,
independent oracle, bounded controls, targeted source mutations, real
local HTTP/browser smoke, reproducible commands, and limitations. The
shared governance references and local project rules are in [AGENTS.md](AGENTS.md).

Primary interface references:

- [GitHub REST API: List forks](https://docs.github.com/rest/repos/forks#list-forks)
- [GitHub REST API: Compare two commits](https://docs.github.com/rest/commits/commits#compare-two-commits)
- [GitHub REST API: Rate limits](https://docs.github.com/rest/using-the-rest-api/rate-limits-for-the-rest-api)

See the [roadmap](ROADMAP.md) for proposed milestones and acceptance criteria.

## Contributing

Contributions are welcome! Read the [contributor guide](CONTRIBUTING.md)
for local setup, small changes, verification and pull requests.

## Contributors

[![Repository contributors](https://contrib.rocks/image?repo=altsun/forklens)](https://github.com/altsun/forklens/graphs/contributors)

Thanks to the community contributors whose pull requests have been merged:

- [@SaltGardenia](https://github.com/SaltGardenia) — offline CLI argument validation tests ([#20](https://github.com/altsun/forklens/pull/20)).
- [@OmidYazdizadeh](https://github.com/OmidYazdizadeh) — local setup troubleshooting guide ([#21](https://github.com/altsun/forklens/pull/21)).
- [@hdphuc201](https://github.com/hdphuc201) - keyboard focus at pagination and search boundaries ([#30](https://github.com/altsun/forklens/pull/30), [#31](https://github.com/altsun/forklens/pull/31)), fork ordering tests ([#33](https://github.com/altsun/forklens/pull/33)), and local filter reset ([#34](https://github.com/altsun/forklens/pull/34)).

Released under the [MIT License](LICENSE).

### Revival Finder

Explore a public upstream repository and choose **Revival Finder** under
**Sort by**. This shortlist retains non-archived forks with a known push
within 90 days of exploration, only when the upstream is archived or has
a known push older than the selected upstream inactivity period (30 days
by default; 60, 90, 180 or 365 days also available). An unknown or future timestamp does not
mean stale. Zero-star forks qualify; popularity is not used to rank candidates.

Use **Compare** explicitly to inspect verified default branches. A recent
author date on a returned unique ahead commit is a continuation *signal*,
not proof of maintenance. The list reports the latest valid author date
observed in the first comparison page (at most 20 commits), ahead/behind
counts, observation time and partial or unknown dates. A synchronized fork,
an old commit, a missing date, a failed comparison or arbitrary custom refs
does not establish recent continuation. The existing pinned comparison can
inspect additional pages manually; the shortlist intentionally uses the first
page only. No automatic compare, release lookup, retry, external publication
or global repository search is added. Existing pagination and rate limits apply.
See [threshold verification](verification/REVIVAL-THRESHOLD.md) and the
[original bounded verification](verification/REVIVAL-FINDER.md).