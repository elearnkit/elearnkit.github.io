# eLearnKit website

GitHub Pages serves the static site from the `docs/` folder on `main`.
Run `python3 -m http.server 8080 --directory docs` and open http://localhost:8080 to preview.

## Analytics

Production pages use the public Umami host and website ID in `docs/metrics.js`.
The homepage, guides, specifications and dashboard load Umami's standard
tracker, excluding query strings and fragments from pageviews. The recorder
loads after the tracker except on URLs with a query string. Umami controls
replay sampling and input masking. The site records
navigation destinations, outbound domains and code-copy languages. Local
previews, Do Not Track and Global Privacy Control disable analytics.

The inspector loads no third-party scripts. For each user-selected ZIP it sends a single
`inspection` event with a fixed format label (or `UNKNOWN`) and parse outcome
(`success` or `failure`). Success means parsing returned metadata, even when
validation found issues. Failures add one fixed reason from `unrecognized_format`,
`missing_title`, `missing_launch_url`, `parse_failed` or `worker_failed`.
Clicking the GitHub link sends a separate `report-issue-click` event without
custom properties. The click count does not indicate how many issues were submitted.

The GitHub link opens a public issue draft with the parser version, format
and prompts for expected behavior, actual behavior and reproduction steps.
Visitors decide what to include before submitting. Neither the draft nor
analytics includes filenames, course content, diagnostic text or exported JSON.
Analytics uses a fixed path and omits credentials and referrer. Like any
HTTP request, the server receives standard connection information. Sample ZIPs
and offline inspections send no analytics. If the analytics host changes, update
the inspector's `connect-src` endpoint and the browser test too.

## Appearance and accessibility

The header follows the system color scheme by default. The moon switches to
dark mode and the sun switches to light mode. The toggle saves the chosen
theme under `elearnkit-theme` in this browser. With storage blocked the
choice applies to the current page. Clearing the preference restores system
behavior.

Run `node --test test/accessibility.test.mjs` after installing the test
dependencies and Chromium. The existing `npm test` CI step includes these
checks. Playwright serves the local site and axe-core from the same test
origin and blocks external requests. No scanner ships to visitors.

The tests apply axe-core's WCAG A and AA rules through 2.2 to all HTML pages
in both color schemes, including inspector results, expanded and compact
JSON, and an invalid ZIP. Violations fail the suite. Check keyboard order,
zoom, screen reader output and the meaning of labels manually as well.

## Course package inspector

Open [the inspector](https://elearnkit.dev/inspector/) or use
[the local preview](http://localhost:8080/inspector/). The static page runs a
local worker. The worker reads selected ZIPs, runs the eLearnKit TypeScript
parser and returns metadata and diagnostics. The page renders course values
as text, including launch paths. It never renders course HTML, runs course
scripts or uploads a file. The five sample ZIPs are generated
from original examples in `scripts/samples.mjs` and included in the worker.

The SCORM tree is a display aid built from the full parser response.
AICC, cmi5 and Tin Can list units or activities.

Both JSON panels highlight values by type. Full JSON opens in an indented view.
Select **Show exact export (compact)** to see the original download text.

The validation panel uses the full result's `validation.allIssues` when available.
The download preserves the complete `parseZipJson` string, including nested
metadata and decimal formatting. The summary supplies convenience fields
such as the launch URL and can report additional checks. Manifest checks
alone cannot establish compliance with a standard.

Both the summary and full validation accept repeated SCORM item IDs,
matching Java. For a missing SCORM 1.2 title, the message includes the enclosing
folder name if the ZIP wraps the manifest in one folder. The corresponding
root-level ZIP fixture has an empty path.

### Rebuild and test

The repository commits the generated worker and notices in
`docs/inspector/vendor/` so GitHub Pages can keep serving the existing branch
without a deployment workflow. `package.json` pins [the parser](https://www.npmjs.com/package/@elearnkit/elearning-parser)
to an exact npm version. To refresh it, update the version, run `npm install --ignore-scripts` and
commit the new lockfile and rebuilt assets together.

With Node.js 24, use the following commands to reproduce CI.

```sh
npm ci --ignore-scripts
npm run build
git diff --exit-code -- docs/inspector/vendor
npx playwright install --only-shell chromium
npm test
```

The browser test disconnects Chromium after page load and records attempted
requests. It exercises a real file input, drag and drop, all five samples,
validation diagnostics, JSON download, reset, a malformed archive and a narrow
mobile viewport.

To compare every fixture from the shared 0.6.0-draft.7 specification with the
browser summary, full JSON and exported bytes, point `PARSER_SPEC` at the root of that checkout.

```sh
PARSER_SPEC=../elearning-parser-spec npm test
```

## Documentation and compatibility results

Edit the language guides in `guides/*.md`. The Pages root is `docs/`, so
`docs/docs/` serves `/docs/`. The shared header is rendered into the homepage,
inspector, documentation, specification and conformance pages by
`scripts/pages.mjs`. Commit the regenerated static files with the sources.

Use a full Git checkout of the specification so all historical revisions are
available. The generator reads pinned commits with Git and leaves the working
tree unchanged.

```sh
npm ci --ignore-scripts
PARSER_SPEC=../elearning-parser-spec npm run build:pages
PARSER_SPEC=../elearning-parser-spec npm test
```

The generator combines the contract, diagnostic catalog and feature inventory
for each version. Draft 7 also includes the API and storage profiles. Specification prose is © 2026 eLearnKit contributors,
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The sample ZIP
contains the original nested SCORM manifest under [Apache 2.0](docs/docs/Apache-2.0.txt).

The compatibility page renders `guides/snapshot.json` at build time. In the
browser it refreshes from the [published report](https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/latest.json).
An older, malformed or unavailable response leaves the last verified report
visible. To refresh the offline snapshot, save the published JSON to
`guides/snapshot.json`, regenerate and review the linked run and revisions.

The performance tables use the `parser-performance` artifact from successful
Java parity workflows. The workflow is scheduled daily at 05:19 UTC.
Page load and **Refresh results** independently retrieve the
[Linux feed](https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/performance.json),
[Apple Silicon feed](https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/performance-apple.json)
and compatibility report. Each platform retains its own history. Only Linux has
a bundled offline fallback. The site displays the latest measurements, CI
regression warnings and up to 90 runs. An unavailable, stale or invalid feed
leaves the previous table intact.

To update the offline fallback, download the artifact and record the run using its
GitHub ID and creation time in UTC, then regenerate the pages.

```sh
node scripts/record-performance.mjs /path/to/performance.json "$RUN_ID" "$CREATED_AT"
npm run build:pages
```

The importer retains the latest raw measurements and appends warm ZIP
medians to the history. Add verified tag-to-commit mappings to
`guides/benchmark-releases.json` for tagged parser revisions. Percentages
require matching workloads, hardware, runtimes and measurement settings.
Refreshing compatibility in a browser leaves these snapshots unchanged.

### Run the examples

The guide test extracts code blocks from Markdown. It compiles a temporary
Maven project against the published Java artifact and runs the Python
examples from the hash-pinned GitHub release wheel. TypeScript examples use npm and JSR packages.
The TypeScript checkout supplies the workerd test harness. Refresh `guides/deno.lock`
when changing the JSR import. The Rust library example builds against the
pinned crates.io release. Set `RUST_PARSER` to a checkout for local testing.
Use stable Rust with Cargo, Java 17+, Python 3.11+,
Node.js 24, Deno 2.9.8, Bun 1.4.5, Playwright Chromium and the repositories
specified below. The worker runs locally through workerd.

```sh
JAVA_WRAPPER=../elearning-parser-java/mvnw \
TS_PARSER=../elearning-parser-typescript \
npm run test:guides
```
