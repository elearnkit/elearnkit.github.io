import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { chromium } from 'playwright';

const origin = 'https://pages.local';
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const files = new Set(await readdir('docs', { recursive: true }));
const pages = [...files].filter(file => file.endsWith('.html')).sort();

async function openSite(t, colorScheme) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ colorScheme });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === origin + '/axe.min.js') return route.fulfill({ path: axe });
    const file = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
    if (url.origin !== origin || !files.has(file)) return route.abort();
    return route.fulfill({ path: 'docs/' + file });
  });
  return page;
}

for (const mode of ['light', 'dark']) {
  test('WCAG A and AA scans in ' + mode + ' mode', async t => {
    const page = await openSite(t, mode);
    const issues = [];
    let scans = 0;
    async function scan(name) {
      const result = await page.evaluate(async () => {
        await document.fonts.ready;
        const { violations } = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        });
        return violations.map(({ id, nodes }) =>
          [id, nodes.length, nodes[0].target, nodes[0].failureSummary]);
      });
      scans++;
      for (const [id, count, target, reason] of result) {
        issues.push(`${name} ${id} (${count}) ${target} ${reason}`);
      }
    }
    for (const file of pages) {
      await page.goto(origin + '/' + file);
      const toggle = page.getByRole('button', { name: 'Dark mode' });
      assert.equal(await toggle.getAttribute('aria-pressed'), String(mode === 'dark'));
      assert.ok(await toggle.locator(mode === 'dark' ? '.sun' : '.moon').isVisible());
      const github = page.getByRole('link', { name: 'eLearnKit on GitHub', exact: true });
      assert.equal(await github.getAttribute('href'), 'https://github.com/elearnkit');
      assert.ok(await github.locator('svg').isVisible());
      assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),
        mode === 'dark' ? 'rgb(11, 32, 30)' : 'rgb(250, 249, 241)');
      await page.addScriptTag({ url: origin + '/axe.min.js' });
      await scan(file);
      if (file === 'inspector/index.html') {
        await page.locator('[data-sample="SCORM_2004"]').click();
        await page.locator('#report').waitFor();
        await page.locator('#report details').evaluateAll(nodes => nodes.forEach(n => n.open = true));
        await page.locator('#pretty .json-key').first().waitFor();
        await scan('inspector results and expanded JSON');
        await page.locator('#compact').check();
        await scan('inspector compact JSON');
        await page.locator('#reset').click();
        await page.locator('#file').setInputFiles({ name: 'bad.zip', mimeType: 'application/zip',
          buffer: Buffer.from('invalid') });
        await page.locator('#feedback').waitFor();
        await scan('inspector error');
      }
    }
    t.diagnostic(`${scans} scans in ${mode} mode`);
    assert.ok(!issues.length, issues.join('\n'));
  });
}

test('theme follows the OS, persists overrides and supports keyboard navigation', async t => {
  const page = await openSite(t, 'light');
  await page.goto(origin + '/');
  const theme = page.getByRole('button', { name: 'Dark mode' });
  const background = () => page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor);
  const light = await background();
  assert.equal(await theme.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).hash, '#main');
  await page.emulateMedia({ colorScheme: 'dark' });
  // CSS updates before the media query change event synchronizes the button.
  await page.locator('#theme[aria-pressed="true"]').waitFor({ timeout: 5000 });
  const dark = await background();
  assert.notEqual(dark, light);
  assert.equal(await theme.getAttribute('aria-pressed'), 'true');
  await theme.press('Space');
  assert.equal(await background(), light);
  await page.goto(origin + '/inspector/');
  assert.equal(await theme.getAttribute('aria-pressed'), 'false');
  assert.equal(await background(), light);
  await theme.press('Enter');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(origin + '/conformance/');
  assert.equal(await background(), dark);
  await theme.click();
  assert.equal(await background(), light);
  await page.reload();
  assert.equal(await theme.getAttribute('aria-pressed'), 'false');
});

test('a blocked preference store still allows a page-local theme', async t => {
  const page = await openSite(t, 'light');
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new Error('Storage unavailable'); },
  }));
  await page.goto(origin + '/docs/');
  await page.locator('#theme').click();
  assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), 'dark');
});
