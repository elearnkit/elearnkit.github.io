import { appleUrl, benchmarkUrl, renderBenchmark } from '../docs/conformance/benchmark.js';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from 'playwright';
import { renderReport } from '../docs/conformance/report.js';

const snapshot = JSON.parse(await readFile('guides/snapshot.json', 'utf8'));
const site = 'https://pages.local';
const endpoint = 'https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/latest.json';

test('reports require comparable revisions and counts before updating the display', () => {
  assert.doesNotThrow(() => renderReport({ ...snapshot, generatedAt: '2028-02-29T23:59:59Z' }));
  for (const change of [
    data => { data.results[0].checks.AICC.passed = -1; },
    data => { data.results[0].checks.AICC.total++; },
    data => { data.results[0].revision = 'main'; },
    data => { data.results.push(data.results[0]); },
    data => { data.results[0].implementation = '<Python>'; },
    data => { data.results = []; },
    data => { data.runUrl = 'https://example.org/report'; },
    data => { data.specRevision = 'latest'; },
    data => { data.generatedAt = 'tomorrow'; },
    data => { data.generatedAt = '2027-02-30T00:00:00Z'; },
    data => { data.generatedAt = '2027-02-28T24:00:00Z'; },
  ]) {
    const report = structuredClone(snapshot);
    change(report);
    assert.throws(() => renderReport(report));
  }
});

test('pages have valid local links, responsive navigation, search, copy and live result fallback', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
  page.setDefaultTimeout(5000);
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  const files = await readdir('docs', { recursive: true });
  let feed = null;
  let measurements = null;
  let apple = null;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if ([endpoint, benchmarkUrl, appleUrl].includes(url.href)) {
      const body = url.href === endpoint ? feed : url.href === appleUrl ? apple : measurements;
      return route.fulfill({
        status: body ? 200 : 404,
        json: body,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    }
    const file = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
    if (url.origin !== site || !files.includes(file)) {
      failures.push(url.href);
      return route.abort();
    }
    return route.fulfill({ path: 'docs/' + file });
  });

  for (const file of files.filter(name => name.endsWith('index.html'))) {
    await page.goto(site + '/' + file.slice(0, -10));
    for (const code of await page.locator('pre > code').all()) {
      const info = await code.evaluate(block => {
        function luminance(color) {
          const [r, g, b] = color.match(/\d+/g).map(value => {
            const channel = Number(value) / 255;
            return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
          });
          return .2126 * r + .7152 * g + .0722 * b;
        }
        const background = luminance(getComputedStyle(block.closest('.code')).backgroundColor);
        const base = getComputedStyle(block).color;
        const colors = [...block.querySelectorAll('span')].filter(span => span.textContent.trim())
          .map(span => getComputedStyle(span).color);
        return {
          language: block.className,
          colored: colors.some(color => color !== base),
          contrast: Math.min(...[base, ...colors].map(color => {
            const foreground = luminance(color);
            return (Math.max(background, foreground) + .05) / (Math.min(background, foreground) + .05);
          })),
        };
      });
      assert.ok(info.contrast >= 4.5, file + ' ' + info.language + ' contrast ' + info.contrast);
      assert.ok(info.colored, file + ' has unhighlighted ' + info.language);
    }
    const links = await page.locator('a').evaluateAll(nodes => nodes.map(node => node.href));
    for (const href of links) {
      const url = new URL(href);
      if (url.origin !== site) continue;
      const target = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
      assert.ok(files.includes(target), file + ' has a missing link ' + href);
      if (url.hash) {
        const html = await readFile('docs/' + target, 'utf8');
        assert.ok(html.includes('id="' + url.hash.slice(1) + '"'), file + ' has a missing anchor ' + href);
      }
    }
    for (const width of [1350, 320]) {
      await page.setViewportSize({ width, height: 830 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), file + ' overflows');
      if (await page.locator('.lead').count()) {
        const gaps = await page.evaluate(() => {
          const blocks = ['header', '.lead .label', 'h1', '.lead p:last-child']
            .map(selector => document.querySelector(selector).getBoundingClientRect());
          return blocks.slice(1).map(({ top }, index) => top - blocks[index].bottom);
        });
        assert.ok(gaps.every(gap => gap >= 16), file + ' heading layout at ' + width);
      }
    }
  }
  await page.goto(site + '/docs/');
  await page.getByRole('link', { name: /TypeScript/ }).click();
  await page.getByRole('button', { name: 'Copy' }).first().click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.locator('pre code').first().textContent());
  await page.getByRole('link', { name: 'Spec', exact: true }).click();
  for (const [label, heading] of [
    ['Parser operations', 'Independent parser operations (draft)'],
    ['File access', 'File access profile (draft)'],
  ]) {
    await page.getByRole('link', { name: label + ' →', exact: true }).first().click();
    const section = page.getByRole('heading', { name: heading, exact: true });
    await section.waitFor();
    const article = page.locator('article');
    assert.doesNotMatch(await article.innerText(), /0\.6\.0-draft\.6/);
    assert.equal(await article.locator('a[href$="/README.md#run-the-checks"]').count(), 2);
    assert.equal(new URL(page.url()).hash, '#' + await section.getAttribute('id'));
    await page.getByRole('link', { name: 'All drafts' }).click();
  }
  await page.getByRole('link', { name: /0\.5\.0-draft/ }).click();
  await page.getByRole('searchbox').fill('SCORM2004_MISSING_LAUNCH_URL');
  await page.locator('#matches').getByText('Diagnostic catalog').click();
  assert.ok(page.url().endsWith('#diagnostic-catalog'));
  await page.getByRole('link', { name: 'Conformance', exact: true }).click();
  await page.getByText(/Refresh unavailable/).waitFor();
  const data = JSON.parse(await readFile('docs/conformance/performance.json', 'utf8'));
  const table = page.getByRole('region', { name: 'Runtime performance' }).locator('table');
  assert.match(await table.locator('caption').innerText(), /Time to return full JSON for one package/);
  const headers = await table.locator('thead').innerText();
  assert.match(headers, /Median with startup/);
  assert.match(headers, /95th percentile/);
  const cells = await table.locator('tbody td').allTextContents();
  assert.deepEqual(cells, Object.values(data.results).flatMap(row => {
    const peaks = row.processes.map(p => p.peakRssKiB).filter(Number.isFinite);
    return [row.first.medianMs.toFixed(2), row.directory.medianMs.toFixed(3),
      row.zip.medianMs.toFixed(3), row.zip.p95Ms.toFixed(3)].map(value => value + ' ms')
      .concat(peaks.length ? (Math.max(...peaks) / 1024).toFixed(1) + ' MiB' : '—');
  }));
  assert.deepEqual(await page.locator('#assets tbody td').allTextContents(),
    Object.values(data.results).flatMap(row => data.assetMiB.map(size =>
      row[size + 'MiB'].medianMs.toFixed(3) + ' ms')));
  const runs = JSON.parse(await readFile('guides/benchmark-history.json', 'utf8'));
  assert.equal(await page.locator('#history tbody tr').count(), runs.length);
  for (const [name, result] of Object.entries(data.results)) {
    assert.equal(runs.at(-1).results[name].revision, result.revision);
    assert.equal(runs.at(-1).results[name].ms, result.zip.medianMs);
  }
  assert.equal(await page.locator('#report time').getAttribute('datetime'), snapshot.generatedAt);
  const next = structuredClone(snapshot);
  next.generatedAt = '2027-01-01T00:00:00Z';
  const added = structuredClone(next.results[0]);
  added.implementation = 'New parser';
  added.checks.AICC.passed--;
  next.results.push(added);
  feed = next;
  await page.getByRole('button', { name: /Refresh results/ }).click();
  await page.getByText('Latest published report').waitFor();
  assert.equal(await page.locator('#report time').getAttribute('datetime'), next.generatedAt);
  assert.equal(await page.locator('tbody .miss').count(), 1);
  for (const invalid of [snapshot, { ...next, results: [] }, { ...next, generatedAt: '2027-02-30T00:00:00Z' }]) {
    feed = invalid;
    await page.getByRole('button', { name: /Refresh results/ }).click();
    await page.getByText(/Refresh unavailable/).waitFor();
    assert.equal(await page.locator('#report time').getAttribute('datetime'), next.generatedAt);
  }
  await page.selectOption('#platform', 'apple');
  await page.getByText(/Apple Silicon measurements unavailable/).waitFor();
  assert.equal(await page.locator('#benchmark').isVisible(), false);
  await page.selectOption('#platform', 'linux');
  const latest = { ...runs.at(-1), run: '60000000000', createdAt: '2027-02-01T00:00:00Z' };
  const host = ['Darwin', 'arm64', 'Apple M2'];
  apple = { ...data, host, history: [{ ...latest, host }] };
  measurements = { ...data, history: [latest], warnings: ['Java zip median rose <example>'] };
  await page.getByRole('button', { name: /Refresh results/ }).click();
  await page.getByText('Latest published benchmark').waitFor();
  await page.getByText('Java zip median rose <example>').waitFor();
  assert.equal(await page.locator('#history tbody tr').count(), runs.length + 1);
  assert.equal(await page.locator('#benchmark a').first().getAttribute('href'),
    'https://github.com/elearnkit/elearning-parser-conformance/actions/runs/' + latest.run);
  assert.equal(await page.getByText('Download measurements and revisions').getAttribute('href'), benchmarkUrl);
  await page.selectOption('#platform', 'apple');
  await page.getByText(/Darwin · arm64 · Apple M2/).waitFor();
  assert.equal(await page.locator('#history tbody tr').count(), 1);
  assert.equal(await page.getByText('Download measurements and revisions').getAttribute('href'), appleUrl);
  apple = measurements;
  await page.getByRole('button', { name: /Refresh results/ }).click();
  await page.getByText(/Benchmark update unavailable/).waitFor();
  assert.equal(await page.locator('#history tbody tr').count(), 1);
  await page.selectOption('#platform', 'linux');
  assert.equal(await page.locator('#history tbody tr').count(), runs.length + 1);
  for (const invalid of [{ ...data, history: runs }, { ...data, history: [latest], packages: 0 }]) {
    measurements = invalid;
    await page.getByRole('button', { name: /Refresh results/ }).click();
    await page.getByText(/Benchmark update unavailable/).waitFor();
    assert.equal(await page.locator('#benchmark').getAttribute('data-run'), latest.run);
  }
  assert.deepEqual(failures, []);
});

test('benchmark feed must match the published summary and verified sample counts', async () => {
  const history = JSON.parse(await readFile('guides/benchmark-history.json', 'utf8'));
  const bundled = { history, releases: {} };
  const data = JSON.parse(await readFile('docs/conformance/performance.json', 'utf8'));
  for (const change of [
    item => { item.results.Java.zip.n--; },
    item => { item.assetMiB = ['<span>']; },
    item => { item.history[0].results.Java.revision = 'wrong'; },
    item => { item.history.at(-1).results.Java.ms++; },
    item => { item.history[0].run = 'bad'; },
    item => { item.history.reverse(); },
    item => { delete item.results.Rust; },
  ]) {
    const copy = structuredClone({ ...data, history });
    change(copy);
    assert.throws(() => renderBenchmark(copy, bundled, true));
  }
});

test('the performance table covers each timed runtime and both package forms', async () => {
  const data = JSON.parse(await readFile('docs/conformance/performance.json', 'utf8'));
  const page = await readFile('docs/conformance/index.html', 'utf8');
  assert.deepEqual(Object.keys(data.results).sort(), [
    'Java', 'Python', 'Rust', 'TypeScript / Bun', 'TypeScript / Deno', 'TypeScript / Node',
  ]);
  for (const [name, row] of Object.entries(data.results)) {
    assert.ok(page.includes(name + '<small>'));
    assert.equal(row.first.n, data.forks);
    for (const size of data.assetMiB) assert.equal(row[size + 'MiB'].n, data.rounds * data.forks);
    assert.match(row.revision, /^[a-f0-9]{40}$/);
    for (const kind of ['directory', 'zip']) {
      const stats = row[kind];
      assert.equal(stats.n, data.rounds * data.packages * data.forks);
      assert.ok(stats.medianMs > 0 && stats.p95Ms >= stats.medianMs);
      assert.ok(page.includes(stats.medianMs.toFixed(3)));
    }
  }
});

test('inspector release link and worker cache key match the installed parser', async () => {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const version = pkg.dependencies['@elearnkit/elearning-parser'];
  const page = await readFile('docs/inspector/index.html', 'utf8');
  const script = await readFile('docs/inspector/inspector.js', 'utf8');
  assert.ok(page.includes(`releases/tag/v${version}"`));
  assert.ok(page.includes(`TypeScript parser ${version} `));
  assert.ok(page.includes(`inspector.js?v=${version}"`));
  assert.ok(script.includes(`vendor/parser.js?v=${version}'`));
});
