import bundled from './bundled.js';
import { renderReport } from './report.js';
import { appleUrl, benchmarkUrl, renderBenchmark } from './benchmark.js';

const report = document.getElementById('report');
const status = document.getElementById('status');
const refresh = document.getElementById('refresh');
const benchmarkStatus = document.getElementById('benchmark-status');

async function read(url) {
  const response = await fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Report unavailable');
  return response.json();
}

async function updateMatrix() {
  status.textContent = 'Checking for a newer run…';
  try {
    const data = await read('https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/latest.json');
    const html = renderReport(data);
    if (Date.parse(data.generatedAt) < Date.parse(report.querySelector('time').dateTime)) {
      throw new Error('Older than the displayed report');
    }
    report.innerHTML = html;
    status.textContent = 'Latest published report';
  } catch {
    status.textContent = 'Refresh unavailable. Showing the last verified report.';
  }
}

const platform = document.getElementById('platform');
const original = document.getElementById('benchmark');
const snapshots = new Map([['linux', { run: BigInt(original.dataset.run), element: original, status: 'Bundled benchmark' }]]);

function showBenchmark() {
  const snapshot = snapshots.get(platform.value);
  const current = document.getElementById('benchmark');
  if (snapshot) {
    if (current !== snapshot.element) current.replaceWith(snapshot.element);
    snapshot.element.hidden = false;
    benchmarkStatus.textContent = snapshot.status;
  } else {
    current.hidden = true;
    benchmarkStatus.textContent = 'Apple Silicon measurements unavailable. Try Refresh results.';
  }
}

async function updateBenchmark(key) {
  const apple = key === 'apple';
  try {
    const data = await read(apple ? appleUrl : benchmarkUrl);
    const html = renderBenchmark(data, bundled, true, apple);
    const run = BigInt(data.history.at(-1).run);
    if (run < (snapshots.get(key)?.run ?? 0n)) throw new Error('Stale report');
    const template = document.createElement('template');
    template.innerHTML = html;
    snapshots.set(key, { run, element: template.content.firstElementChild,
      status: 'Latest published benchmark' });
  } catch {
    const snapshot = snapshots.get(key);
    if (snapshot) snapshot.status = 'Benchmark update unavailable. Showing the last verified measurements.';
  }
  if (platform.value === key) showBenchmark();
}

platform.value = 'linux';
platform.addEventListener('change', showBenchmark);
document.getElementById('platform-label').hidden = false;

async function update() {
  refresh.disabled = true;
  benchmarkStatus.textContent = 'Checking benchmark results…';
  try {
    await Promise.all([updateMatrix(), updateBenchmark('linux'), updateBenchmark('apple')]);
  } finally {
    refresh.disabled = false;
  }
}
refresh.hidden = false;
refresh.addEventListener('click', update);
update();
