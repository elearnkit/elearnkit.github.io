import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from 'playwright';

const site = 'https://elearnkit.dev';
const stats = 'https://s.elearnkit.dev';
const website = '75365d59-1359-4b25-96e9-1fcb0d0c91f4';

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
  await page.locator('[data-sample]').first().click();
  await page.locator('#reset').click();
  assert.equal(requests.length, 0);
  const zip = await readFile('docs/docs/reading-maps.zip');
  for (const [buffer, format, outcome] of [
    [zip, 'SCORM_12', 'success'], [Buffer.from('invalid'), 'UNKNOWN', 'failure'],
  ]) {
    const pending = page.waitForRequest(stats + '/api/send');
    await page.locator('#file').setInputFiles({ name: 'private.zip', mimeType: 'application/zip', buffer });
    const request = await pending;
    assert.equal(request.headers().referer, undefined);
    assert.deepEqual(request.postDataJSON(), { type: 'event', payload: {
      website, hostname: 'elearnkit.dev', url: '/inspector/', name: 'inspection', data: { format, outcome },
    } });
    await page.locator('#reset').click();
  }
  assert.equal(requests.length, 2);

  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  await page.goto(site + '/');
  await page.goto(site + '/inspector/');
  await page.locator('#file:enabled').waitFor();
  await page.locator('#file').setInputFiles('docs/docs/reading-maps.zip');
  await page.locator('#reset').waitFor();
  assert.equal(requests.length, 2);
});
