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
    if (request.url() === stats + '/api/send') {
      if (request.postDataJSON().payload.name === 'inspection') return route.abort();
      return route.fulfill({ json: { cache: 'test' }, headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    return route.fulfill({ contentType: 'application/javascript', body: 'window.recorderReady = true;' });
  });

  await page.goto(site + '/docs/typescript/');
  await page.waitForFunction(() => window.recorderReady);
  assert.deepEqual(requests.map(r => r.url()), [stats + '/api/send', stats + '/recorder.js']);
  assert.equal(requests[0].postDataJSON().payload.url, '/docs/typescript/');
  assert.equal(await page.locator('script[data-website-id]').getAttribute('data-website-id'), website);
  assert.equal(await page.evaluate(() => window.umami.getSession().cache), 'test');
  const copy = page.waitForRequest(stats + '/api/send');
  await page.locator('button.copy').first().click();
  const event = (await copy).postDataJSON().payload;
  assert.equal(event.name, 'code-copy');
  assert.deepEqual(event.data, { language: 'sh' });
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
