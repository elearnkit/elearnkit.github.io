export const benchmarkUrl = 'https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/performance.json';

export const appleUrl = benchmarkUrl.replace('performance.json', 'performance-apple.json');

const positive = n => Number.isFinite(n) && n > 0;
const count = n => Number.isSafeInteger(n) && n > 0;
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
function requireValid(condition) {
  if (!condition) throw new Error('Invalid benchmark report');
}

function validateSummary(item) {
  requireValid(typeof item.run === 'string' && /^\d+$/.test(item.run) &&
    new Date(item.createdAt).toISOString().replace('.000Z', 'Z') === item.createdAt &&
    [item.packages, item.rounds, item.forks, item.warmups].every(count) &&
    Array.isArray(item.host) && item.host.length === 3 && item.host.every(v => typeof v === 'string') &&
    typeof item.workload === 'string' && /^[a-f0-9]{64}$/.test(item.workload));
  for (const row of Object.values(item.results)) {
    requireValid(sha(row.revision) && typeof row.runtime === 'string' && positive(row.ms));
  }
}

function validate(data, latest) {
  const { packages, rounds, forks, warmups, results, assetMiB, warnings } = data;
  for (const key of ['host', 'packages', 'workload', 'rounds', 'forks', 'warmups']) {
    requireValid(JSON.stringify(data[key]) === JSON.stringify(latest[key]));
  }
  requireValid(sha(data.spec) && [packages, rounds, forks, warmups].every(count) &&
    Array.isArray(assetMiB) && assetMiB.length && assetMiB.every(count) &&
    Array.isArray(warnings) && warnings.every(v => typeof v === 'string') &&
    Object.keys(results).length === Object.keys(latest.results).length);
  const check = (metric, n) => requireValid(metric.n === n && positive(metric.medianMs) &&
    Number.isFinite(metric.p95Ms) && metric.p95Ms >= metric.medianMs);
  for (const [name, row] of Object.entries(results)) {
    const summary = latest.results[name];
    requireValid(/^[A-Za-z0-9 /-]+$/.test(name) && summary?.revision === row.revision &&
      sha(row.revision) && summary.runtime === row.runtime && summary.ms === row.zip.medianMs &&
      Array.isArray(row.processes) && row.processes.length === forks);
    check(row.first, forks);
    check(row.directory, packages * rounds * forks);
    check(row.zip, packages * rounds * forks);
    for (const size of assetMiB) check(row[size + 'MiB'], rounds * forks);
  }
}

export function renderBenchmark(performance, bundled, live = false, apple = false) {
  const { releases } = bundled;
  const seed = apple ? [] : bundled.history;
  const [system, arch] = apple ? ['Darwin', 'arm64'] : ['Linux', 'x86_64'];
  const incoming = live ? performance.history : seed;
  requireValid(Array.isArray(incoming) && incoming.length > 0 && (!live || incoming.length <= 90));
  for (const [index, item] of incoming.entries()) {
    validateSummary(item);
    requireValid(item.host[0] === system && item.host[1] === arch);
    if (index) requireValid(BigInt(item.run) > BigInt(incoming[index - 1].run));
  }
  const latestRun = incoming.at(-1);
  validate(performance, latestRun);
  for (const name of Object.keys(bundled.history.at(-1).results)) requireValid(Object.hasOwn(performance.results, name));
  const runs = new Map([...seed, ...incoming].map(item => [item.run, item]));
  const history = Array.from(runs.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-90);
  requireValid(history.at(-1).run === latestRun.run);
  const timings = Object.entries(performance.results);
  const longest = Math.max(...timings.map(([, row]) => row.zip.medianMs));
  const escapeText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const ms = (value, digits = 3) => value.toFixed(digits) + ' ms';
  const runLink = snapshot => `<a href="https://github.com/elearnkit/elearning-parser-conformance/actions/runs/${snapshot.run}">${snapshot.createdAt.slice(0, 16).replace('T', ' ')} UTC</a>`;
  function historicalCell(snapshot, name) {
    const current = snapshot.results[name];
    if (!current) return '<td>—</td>';
    const prev = history.findLast(item => item.createdAt < snapshot.createdAt &&
      item.workload && item.workload === snapshot.workload &&
      item.host.join('/') === snapshot.host.join('/') && item.rounds === snapshot.rounds &&
      item.warmups === snapshot.warmups && item.forks === snapshot.forks &&
      item.results[name]?.runtime === current.runtime);
    const delta = prev ? 100 * (current.ms / prev.results[name].ms - 1) : null;
    const repo = name.split(' ')[0].toLowerCase();
    return `<td>${ms(current.ms)}${delta === null ? '' : `<small>${delta > 0 ? '+' : ''}${delta.toFixed(1)}%</small>`}
      <small><a href="https://github.com/elearnkit/elearning-parser-${repo}/commit/${current.revision}">${escapeText(releases[current.revision] ?? current.revision.slice(0, 7))}</a></small></td>`;
  }
  function timingRow([name, row]) {
    const width = (100 * row.zip.medianMs / longest).toFixed(2);
    const peaks = row.processes.map(p => p.peakRssKiB).filter(Number.isFinite);
    return `<tr>
      <th scope="row">${escapeText(name)}<small>${escapeText(row.runtime)}</small></th>
      <td>${ms(row.first.medianMs, 2)}</td>
      <td>${ms(row.directory.medianMs)}</td>
      <td><span class="latency" style="--width:${width}%">${ms(row.zip.medianMs)}</span></td>
      <td>${ms(row.zip.p95Ms)}</td>
      <td>${peaks.length ? (Math.max(...peaks) / 1024).toFixed(1) + ' MiB' : '—'}</td>
  </tr>`;
  }
  return `<div id="benchmark" data-run="${latestRun.run}">
    ${performance.warnings.length ? '<h3>Performance warnings</h3><ul>' +
      performance.warnings.map(text => '<li>' + escapeText(text) + '</li>').join('') + '</ul>' : ''}
  <p>Each timing includes reading one course package, parsing it and returning the complete JSON response. Every response matched the expected bytes.</p>
  <p>${runLink(latestRun)} · ${escapeText(performance.host.join(' · '))}</p>
  <div class="scroll" tabindex="0" role="region" aria-label="Runtime performance">
      <table>
        <caption>Time to return full JSON for one package
          <small>Milliseconds (ms) · Lower is faster · Shorter green bars mean faster warm ZIP times.</small>
        </caption>
        <thead><tr>
          <th scope="col">Runtime</th>
          <th scope="col">First ZIP<small>Median with startup</small></th>
          <th scope="col">Unzipped folder<small>Median after warm-up</small></th>
          <th scope="col">Warm ZIP<small>Median</small></th>
          <th scope="col">Warm ZIP<small>95th percentile (p95)</small></th>
          <th scope="col">Peak RSS<small>Process memory</small></th>
        </tr></thead>
        <tbody>${timings.map(timingRow).join('')}</tbody>
      </table>
  </div>
  <p>The median is the middle time. For example, Java’s warm ZIP median was ${performance.results.Java.zip.medianMs.toFixed(3)} ms.
      Its p95 was ${performance.results.Java.zip.p95Ms.toFixed(3)} ms, meaning 95% of ZIP requests finished within that time.</p>
  <p>First ZIP includes startup and one SCORM 1.2 response. Each of ${performance.forks} fresh processes
      ran ${performance.warmups} warm-up passes and ${performance.rounds} measured passes over ${performance.packages} small synthetic packages, including invalid inputs.
      ${apple ? 'Peak RSS is unavailable on macOS.' : 'Peak RSS is the largest resident memory reading across these processes, including startup and excluding the separate asset test.'}</p>
  <h3>How does archive size affect parsing?</h3>
  <p>Each ZIP contains the same SCORM 1.2 manifest and one extra uncompressed file.
      The test changes asset size while keeping the metadata identical. Browser performance can differ.</p>
  <div class="scroll" tabindex="0" role="region" aria-label="Asset size comparison">
      <table id="assets"><caption>Warm ZIP median by added asset size <small>Milliseconds per package · Lower is faster</small></caption>
        <thead><tr><th scope="col">Runtime</th>${performance.assetMiB.map(size => `<th scope="col">${size} MiB</th>`).join('')}</tr></thead>
        <tbody>${timings.map(([name, row]) => `<tr><th scope="row">${escapeText(name)}</th>${performance.assetMiB.map(size =>
          `<td>${ms(row[size + 'MiB'].medianMs)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
  </div>
  <h3>Benchmark history</h3>
  <p>Each time links to its workflow run. Links below each measurement show a verified release tag or the tested commit.
      Percentages compare against the last matching CPU, platform, runtime, workload and measurement settings.
      When any of these differ, the times alone cannot establish a regression.</p>
  <div class="scroll" tabindex="0" role="region" aria-label="Benchmark history">
      <table id="history"><caption>Warm ZIP median by run <small>Milliseconds per package · Newest first</small></caption>
        <thead><tr><th scope="col">Run and workload</th>${timings.map(([name]) => `<th scope="col">${escapeText(name)}</th>`).join('')}</tr></thead>
        <tbody>${history.slice().reverse().map(item => `<tr><th scope="row">${runLink(item)}
          <small>${escapeText(item.host[2])} · ${item.packages} packages · ${item.forks} × ${item.rounds} passes · ${item.warmups} warm-up</small></th>
          ${timings.map(([name]) => historicalCell(item, name)).join('')}</tr>`).join('')}</tbody>
      </table>
  </div>
  <p>CI flags median increases of at least 20% and 0.05 ms for review. The daily benchmark runs separately from the compatibility matrix. Refresh results checks both reports independently.</p>
  <p><a href="${apple ? appleUrl : live ? benchmarkUrl : 'performance.json'}">Download measurements and revisions</a> · <a href="https://github.com/elearnkit/elearning-parser-conformance#compare-runtime-performance">Reproduce the benchmark</a></p>
  </div>`;
}
