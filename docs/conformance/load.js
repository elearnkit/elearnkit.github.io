import { renderReport } from './report.js';
import { benchmarkUrl, renderBenchmark } from './benchmark.js';

const report = document.getElementById('report');
const status = document.getElementById('status');
const refresh = document.getElementById('refresh');
const benchmarkStatus = document.getElementById('benchmark-status');
const bundled = JSON.parse(document.getElementById('benchmark-seed').textContent);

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

async function updateBenchmark() {
  benchmarkStatus.textContent = 'Checking benchmark results…';
  try {
    const data = await read(benchmarkUrl);
    const current = document.getElementById('benchmark');
    const html = renderBenchmark(data, bundled, true);
    if (BigInt(data.history.at(-1).run) < BigInt(current.dataset.run)) {
      throw new Error('Older than the displayed benchmark');
    }
    current.outerHTML = html;
    benchmarkStatus.textContent = 'Latest published benchmark';
  } catch {
    benchmarkStatus.textContent = 'Benchmark update unavailable. Showing the last verified measurements.';
  }
}

async function update() {
  refresh.disabled = true;
  try {
    await Promise.all([updateMatrix(), updateBenchmark()]);
  } finally {
    refresh.disabled = false;
  }
}
refresh.hidden = false;
refresh.addEventListener('click', update);
update();
