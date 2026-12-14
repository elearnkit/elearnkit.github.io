# eLearnKit website

GitHub Pages serves the static site from the `docs/` folder on `main`.
Run `python3 -m http.server 8080 --directory docs` and open http://localhost:8080 to preview.

## Course package inspector

Open [the inspector](https://elearnkit.dev/inspector/) or use
[the local preview](http://localhost:8080/inspector/). The static page runs a
local worker. The worker reads selected ZIPs, runs the eLearnKit TypeScript
parser and returns metadata and diagnostics. The page renders course values
as text, including launch paths. It never renders course HTML, runs course
scripts, uploads a file or sends analytics. The five sample ZIPs are generated
from original examples in `scripts/samples.mjs` and included in the worker.

The SCORM tree is a display aid built from the manifest using the parser's XML
reader after successful parsing. AICC, cmi5 and Tin Can list units or activities.
JSON exports contain the parser result exactly as returned. Manifest checks do
not establish complete compliance with a standard.

### Rebuild and test

The repository commits the generated worker and notices in
`docs/inspector/vendor/` so GitHub Pages can keep serving the existing branch
without a deployment workflow. `package.json` pins the source archive of
[the parser](https://github.com/elearnkit/elearning-parser-typescript) to a full
commit. To refresh it, update that SHA, run `npm install --ignore-scripts` and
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

To compare every fixture from the shared 0.4.0-draft.1 specification with the
browser report, point `PARSER_SPEC` at the root of that checkout.

```sh
PARSER_SPEC=../elearning-parser-spec npm test
```
