import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { TextReader, Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js';
import { chromium } from 'playwright';
import { diagnostics } from '../docs/inspector/diagnostics.js';
import { samples } from '../scripts/samples.mjs';

test('diagnostics preserve locations and avoid repeating legacy codes', () => {
  const legacy = { errors: ['BAD'], warnings: ['UNUSED'] };
  const located = [
    { code: 'BAD', severity: 'ERROR', location: 'course.au' },
    { code: 'UNUSED', severity: 'WARNING', location: 'course.des' },
  ];
  assert.deepEqual(diagnostics(legacy), located.map(({ severity, code }) => ({ severity, code })));
  assert.deepEqual(diagnostics({ ...legacy, diagnostics: located }), located);
});

async function packageZip(manifest, prefix = '') {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await zip.add(prefix + 'imsmanifest.xml', new TextReader(manifest));
  return Buffer.from(await zip.close());
}

// For a local spec checkout, exercise every declared package using the same
// input as visitors and compare the entire exported result.
async function checkCorpus(spec, input, readResult, reset, page) {
  const cases = await readdir(join(spec, 'cases'));
  const names = cases.filter(name => name.endsWith('.json'));
  assert.ok(names.length, 'Expected at least one shared case');
  const gold = new Map();
  for (const file of await readdir(join(spec, 'full'))) {
    if (!file.endsWith('.jsonl')) continue;
    const rows = await readFile(join(spec, 'full', file), 'utf8');
    for (const line of rows.trimEnd().split('\n')) {
      const [id] = JSON.parse(line);
      // Preserve the exact JSON bytes between the case ID and closing bracket.
      // ZIP fixtures use the empty package root specified by protocol 4.
      gold.set(id, line.slice(line.indexOf(',') + 1, -1).replaceAll('{{PACKAGE_ROOT}}', ''));
    }
  }
  assert.equal(gold.size, names.length);
  for (const name of names) {
    const { expected } = JSON.parse(await readFile(join(spec, 'cases', name), 'utf8'));
    const fixture = join(spec, 'fixtures', name.slice(0, -5));
    const files = await readdir(fixture, { recursive: true, withFileTypes: true });
    const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
    for (const file of files.filter(file => file.isFile())) {
      const path = join(file.parentPath, file.name);
      const entry = relative(fixture, path).split(sep).join('/');
      await writer.add(entry, new Uint8ArrayReader(await readFile(path)));
    }
    await input.setInputFiles({
      name: name.replace(/\.json$/, '.zip'),
      mimeType: 'application/zip',
      buffer: Buffer.from(await writer.close()),
    });
    assert.deepEqual(await readResult(), expected, name);
    const wire = gold.get(name.slice(0, -5));
    assert.equal(await page.locator('#raw').textContent(), wire, name);
    // Verify every export Blob without starting hundreds of consecutive OS downloads.
    // The native download and filename are tested separately below.
    const exported = await page.locator('#export').evaluate(async button => {
      const click = HTMLAnchorElement.prototype.click;
      const create = URL.createObjectURL;
      const blobs = new Map();
      let bytes;
      try {
        URL.createObjectURL = blob => {
          const url = create.call(URL, blob);
          blobs.set(url, blob);
          return url;
        };
        HTMLAnchorElement.prototype.click = function () {
          bytes = blobs.get(this.href).arrayBuffer();
        };
        button.click();
      } finally {
        HTMLAnchorElement.prototype.click = click;
        URL.createObjectURL = create;
      }
      if (!bytes) throw new Error('No export link was clicked');
      return Array.from(new Uint8Array(await bytes));
    });
    assert.deepEqual(Buffer.from(exported), Buffer.from(wire), name);
    await reset();
  }
  console.log(names.length + ' shared ZIPs matched in offline Chromium');
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

test('inspect, preview and export entirely in Chromium after loading the page', async t => {
  const assets = new Map();
  for (const file of [
    'index.html', 'style.css', 'theme.js', 'analytics.js', 'metrics.js', 'mark.svg', 'inspector/index.html',
    'inspector/inspector.css', 'inspector/inspector.js', 'inspector/diagnostics.js', 'inspector/json-view.js',
    'inspector/vendor/parser.js',
  ]) {
    assets.set('/' + file, { type: types[extname(file)], data: await readFile('docs/' + file) });
  }
  const server = createServer((request, response) => {
    const [pathname] = request.url.split('?');
    const asset = assets.get(pathname.endsWith('/') ? pathname + 'index.html' : pathname);
    if (!asset) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': asset.type }).end(asset.data);
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  await page.getByRole('link', { name: 'Inspect a course ZIP' }).click();
  const input = page.getByLabel('Choose ZIP file');
  await page.waitForSelector('#file:enabled');
  const requests = [];
  page.context().on('request', request => requests.push(request.url()));
  await page.context().setOffline(true);

  const reset = () => page.getByRole('button', { name: 'Inspect another ZIP' }).click();
  const readResult = async () => {
    await page.locator('#report').waitFor();
    return JSON.parse(await page.locator('#summary').textContent());
  };
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  // A referenced asset can be the first launch even when a SCO follows it.
  for (const type of ['SCORM_12', 'SCORM_2004']) {
    const source = samples[type]['imsmanifest.xml'].replace('="sco"', '="asset"');
    await input.setInputFiles({ name: type + '.zip', mimeType: 'application/zip',
      buffer: await packageZip(source) });
    const parsed = await readResult();
    assert.equal(parsed.moduleType, type);
    assert.equal(parsed.launchUrl, 'lesson.html');
    assert.equal(parsed.multipleLaunchableUnits, false);
    const outline = await page.locator('#outline').textContent();
    assert.match(outline, /lesson\.html/);
    await reset();
    await input.setInputFiles({ name: 'wrapped.zip', mimeType: 'application/zip',
      buffer: await packageZip(source, 'course/') });
    assert.equal((await readResult()).moduleType, type);
    assert.equal(await page.locator('#outline').textContent(), outline);
    await reset();
  }

  for (const type of ['SCORM_12', 'SCORM_2004']) {
    const source = samples[type]['imsmanifest.xml'].replace('Leaf identification', '   ');
    await input.setInputFiles({ name: 'blank-title.zip', mimeType: 'application/zip',
      buffer: await packageZip(source) });
    await readResult();
    assert.match(await page.locator('#outline').textContent(), /chapterRecognize leaf shapes/);
    const full = JSON.parse(await page.locator('#raw').textContent());
    assert.equal(full.metadata.manifest.organizations.organizationList[0].items[0].title, '   ');
    await reset();
  }

  // Repeated item IDs alone are accepted by both Java responses.
  for (const type of ['SCORM_12', 'SCORM_2004']) {
    for (const id of ['chapter', 'field-notes']) {
      const source = samples[type]['imsmanifest.xml'].replace('identifier="quiz"', 'identifier="' + id + '"');
      await input.setInputFiles({ name: 'items.zip', mimeType: 'application/zip',
        buffer: await packageZip(source) });
      await readResult();
      const full = JSON.parse(await page.locator('#raw').textContent());
      assert.equal(full.valid, true);
      assert.deepEqual(full.validation.errors, []);
      assert.equal(await page.locator('#issues li').count(), 0);
      await reset();
    }
  }

  // Java uses the archive's internal directory in fatal messages when
  // a common folder wraps the manifest. Root-level ZIP cases use ''.
  const untitled = samples.SCORM_12['imsmanifest.xml'].replace('<title>Field notes in botany</title>', '');
  await input.setInputFiles({ name: 'untitled.zip', mimeType: 'application/zip',
    buffer: await packageZip(untitled, 'course/') });
  await readResult();
  const fatal = JSON.parse(await page.locator('#raw').textContent());
  assert.equal(fatal.validation.errors[0].message,
    "SCORM 1.2 manifest at 'course' is missing required <title> element");
  await reset();

  // A real ZIP selected using the native input, with escaped text, an orphan
  // resource and an unresolved item reference.
  const manifest = samples.SCORM_12['imsmanifest.xml']
    .replace('Field notes in botany', '&lt;i&gt;L’été&lt;/i&gt;')
    .replace('identifierref="test"', 'identifierref="absent"');
  const zip = await packageZip(manifest);
  await input.setInputFiles({ name: '植物.zip', mimeType: 'application/zip', buffer: zip });
  const result = await readResult();
  assert.equal(await page.locator('#title').textContent(), '<i>L’été</i>');
  assert.equal(await page.locator('#title i').count(), 0);
  assert.equal(result.launchUrl, 'lesson.html');
  assert.match(await page.locator('#fields').textContent(), /lesson.html/);
  assert.match(await page.locator('#issues').textContent(), /Error · SCORM12_MISSING_RESOURCE_REF/);
  assert.match(await page.locator('#issues').textContent(), /Warning · ORPHANED_RESOURCE/);
  assert.deepEqual(await page.locator('#issues code').allTextContents(), [
    "resources/resource[@identifier='test']",
    "organization[@identifier='main']/item[@identifier='quiz']/@identifierref",
  ]);
  assert.match(await page.locator('#outline').textContent(), /Leaf identification.*Recognize leaf shapes/);
  await page.locator('#report details').evaluateAll(nodes => nodes.forEach(node => node.open = true));
  const pretty = page.locator('#pretty');
  await pretty.locator('.json-key').first().waitFor();
  for (const view of ['#summary', '#pretty']) {
    assert.ok(await page.locator(view + ' .json-string').count());
    assert.ok(await page.locator(view + ' .json-key').count());
    assert.equal(await page.locator(view + ' i').count(), 0);
  }
  const formatted = await pretty.textContent();
  assert.ok(formatted.startsWith('{\n  "metadata": {\n'));
  assert.match(formatted, /"masteryScore": 80\.0/);
  assert.deepEqual(JSON.parse(formatted), JSON.parse(await page.locator('#raw').textContent()));
  const compact = page.getByLabel('Show exact export');
  const exact = await page.locator('#raw').textContent();
  assert.equal(await page.locator('#raw span').count(), 0);
  await compact.check();
  assert.ok(await page.locator('#raw .json-key').count());
  assert.ok(await page.locator('#raw .json-string').count());
  assert.equal(await page.locator('#raw').textContent(), exact);
  assert.ok(await pretty.isHidden());
  assert.ok(await page.locator('#raw').isVisible());
  await compact.uncheck();
  assert.equal(await pretty.textContent(), formatted);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const download = await downloading;
  assert.equal(download.suggestedFilename(), 'elearnkit-inspection.json');
  const raw = await page.locator('#raw').textContent();
  assert.ok(JSON.parse(raw).metadata.manifest);
  assert.ok(JSON.parse(raw).validation);
  assert.deepEqual(await readFile(await download.path()), Buffer.from(raw));
  await reset();
  assert.equal(await pretty.textContent(), '');
  assert.equal(await page.locator('#raw').textContent(), '');
  assert.equal(await page.locator('#summary').textContent(), '');
  assert.equal(await page.locator('#report details[open]').count(), 0);

  await page.setViewportSize({ width: 320, height: 800 });
  assert.ok(await fits());
  for (const type of Object.keys(samples)) {
    await page.locator('[data-sample="' + type + '"]').click();
    const sample = await readResult();
    assert.equal(sample.moduleType, type);
    if (type === 'AICC') assert.equal(sample.launchUrl, 'chart.html');
    assert.deepEqual(sample.errors, []);
    assert.deepEqual(sample.warnings, []);
    assert.ok(await page.locator('#outline li').count());
    assert.ok(await fits(), type + ' fits the mobile viewport');
    await reset();
  }

  const drop = async (name, bytes) => page.locator('#drop').evaluate((target, { name, bytes }) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)], name));
    target.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
  }, { name, bytes: [...bytes] });
  await drop('wrong.txt', []);
  assert.match(await page.getByRole('status').textContent(), /\.zip/);
  await drop('valid.ZIP', zip);
  assert.deepEqual(await readResult(), result);
  await reset();
  await drop('broken.zip', [1, 2, 3]);
  assert.equal((await readResult()).error, 'PARSE');
  assert.ok(await page.locator('#structure').isHidden());
  await reset();
  if (process.env.PARSER_SPEC) await checkCorpus(process.env.PARSER_SPEC, input, readResult, reset, page);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
});
