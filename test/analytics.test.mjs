import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { TextReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js';
import { samples } from '../scripts/samples.mjs';
import { inspectionFailure } from '../docs/inspector/diagnostics.js';
import { chromium } from 'playwright';

const site = 'https://elearnkit.dev';
const stats = 'https://s.elearnkit.dev';
const website = '75365d59-1359-4b25-96e9-1fcb0d0c91f4';

test('failure labels never include arbitrary codes, paths or messages', () => {
  assert.equal(inspectionFailure().reason, 'worker_failed');
  assert.equal(inspectionFailure({ error: 'DETECTION' }).reason, 'unrecognized_format');
  assert.equal(inspectionFailure({ errors: ['CMI5_MISSING_LAUNCH_URL'] }).reason, 'missing_launch_url');
  assert.deepEqual(inspectionFailure({ errors: ['PRIVATE_MISSING_TITLE', 'error in private/file.xml'] }),
    { format: 'UNKNOWN', outcome: 'failure', reason: 'parse_failed' });
});

test('public tracking stays separate from anonymous ZIP counts', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const requests = [];
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === site) {
      return route.fulfill({ path: 'docs' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '') });
    }
    requests.push(request);
    if (url.pathname === '/api/send') return route.abort();
    if (url.pathname === '/script.js') {
      return route.fulfill({ contentType: 'application/javascript', body: `
        window.events = [];
        window.umami = { track: (name, data) => window.events.push({ name, data }) };
      ` });
    }
    return route.fulfill({ contentType: 'application/javascript', body: 'window.recorderReady = true;' });
  });

  await page.goto(site + '/docs/typescript/');
  await page.waitForFunction(() => window.recorderReady);
  assert.deepEqual(requests.map(r => r.url()), [stats + '/script.js', stats + '/recorder.js']);
  assert.deepEqual(await page.locator('script[data-website-id]').evaluateAll(
    scripts => scripts.map(script => script.dataset.websiteId)), [website, website]);
  await page.locator('button.copy').first().click();
  assert.deepEqual(await page.evaluate(() => window.events), [{ name: 'code-copy', data: { language: 'sh' } }]);

  requests.length = 0;
  await page.goto(site + '/?query=private#hidden');
  await page.waitForFunction(() => window.umami);
  assert.deepEqual(requests.map(r => r.url()), [stats + '/script.js']);
  const tracker = page.locator('script[data-website-id]');
  assert.equal(await tracker.getAttribute('data-exclude-search'), 'true');
  assert.equal(await tracker.getAttribute('data-exclude-hash'), 'true');
  requests.length = 0;

  await page.goto(site + '/inspector/?private=secret#hidden');
  const link = page.getByRole('link', { name: /Report a parsing issue/ });
  assert.equal(await page.locator('#feedback').isVisible(), false);
  await page.locator('[data-sample]').first().click();
  await link.waitFor();
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await link.getAttribute('target'), '_blank');
  await page.locator('#reset').click();
  assert.equal(requests.length, 0);
  const zip = await readFile('docs/docs/reading-maps.zip');
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  const manifest = samples.SCORM_12['imsmanifest.xml'].replace('<title>Field notes in botany</title>', '');
  await writer.add('secret/imsmanifest.xml', new TextReader(manifest));
  const untitled = Buffer.from(await writer.close());
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  for (const [buffer, format, outcome, label, reason] of [
    [zip, 'SCORM_12', 'success', 'SCORM 1.2'],
    [untitled, 'SCORM_12', 'failure', 'SCORM 1.2', 'missing_title'],
    [Buffer.from('invalid'), 'UNKNOWN', 'failure', 'Unknown', 'parse_failed'],
  ]) {
    assert.equal(await page.locator('#feedback').isVisible(), false);
    const pending = page.waitForRequest(stats + '/api/send');
    await page.locator('#file').setInputFiles({ name: 'private.zip', mimeType: 'application/zip', buffer });
    const request = await pending;
    assert.equal(request.headers().referer, undefined);
    assert.deepEqual(request.postDataJSON(), { type: 'event', payload: {
      website, hostname: 'elearnkit.dev', url: '/inspector/', name: 'inspection', data: { format, outcome, ...(reason && { reason }) },
    } });
    const url = new URL(await link.getAttribute('href'));
    assert.equal(url.origin + url.pathname, 'https://github.com/elearnkit/elearning-parser-typescript/issues/new');
    assert.deepEqual([...url.searchParams.keys()], ['body']);
    const body = url.searchParams.get('body');
    assert.ok(body.includes(pkg.dependencies['@elearnkit/elearning-parser']));
    assert.ok(body.includes('Format: ' + label));
    assert.match(body, /Expected behavior/);
    assert.match(body, /Actual behavior/);
    assert.doesNotMatch(body, /private|secret|hidden|Reading maps|index.html|imsmanifest/i);
    assert.match(await page.locator('#feedback').innerText(), /public/);
    assert.equal(requests.length, 1);
    // Exercise the real click handler without opening GitHub.
    await link.evaluate(a => a.addEventListener('click', event => event.preventDefault()));
    const clicked = page.waitForRequest(stats + '/api/send');
    await link.click();
    assert.deepEqual((await clicked).postDataJSON().payload, {
      website, hostname: 'elearnkit.dev', url: '/inspector/', name: 'report-issue-click',
    });
    await page.locator('#reset').click();
    assert.equal(requests.length, 2);
    requests.length = 0;
  }

  await page.route('**/vendor/parser.js*', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'onmessage = () => postMessage({failed:true}); postMessage({ready:true});',
  }));
  await page.goto(site + '/inspector/');
  await page.locator('#file:enabled').waitFor();
  const failure = page.waitForRequest(stats + '/api/send');
  await page.locator('#file').setInputFiles('docs/docs/reading-maps.zip');
  assert.deepEqual((await failure).postDataJSON().payload.data,
    { format: 'UNKNOWN', outcome: 'failure', reason: 'worker_failed' });
  await link.waitFor();
  await page.unroute('**/vendor/parser.js*');
  requests.length = 0;

  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  await page.goto(site + '/');
  await page.goto(site + '/inspector/');
  await page.locator('#file:enabled').waitFor();
  await page.locator('#file').setInputFiles('docs/docs/reading-maps.zip');
  await page.locator('#reset').waitFor();
  assert.equal(requests.length, 0);
});
