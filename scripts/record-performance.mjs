import { readFile, writeFile } from 'node:fs/promises';

const [file, run, createdAt] = process.argv.slice(2);
if (!/^\d+$/.test(run) || !Number.isFinite(Date.parse(createdAt)) ||
    new Date(createdAt).toISOString().replace('.000Z', 'Z') !== createdAt) {
  throw new Error('Expected performance.json, numeric run ID and UTC timestamp (YYYY-MM-DDTHH:mm:ssZ)');
}
const path = 'docs/conformance/performance.json';
const historyPath = 'guides/benchmark-history.json';
const history = JSON.parse(await readFile(historyPath, 'utf8'));
const data = JSON.parse(await readFile(file, 'utf8'));
const { host, packages, rounds, forks, warmups, workload, results } = data;
if (!Array.isArray(host) || host.length !== 3 || ![packages, rounds, forks, warmups].every(
  value => Number.isSafeInteger(value) && value > 0) || !/^[a-f0-9]{64}$/.test(workload) ||
  !Object.keys(results).length || !data.assetMiB?.length ||
  !data.assetMiB.every(value => Number.isSafeInteger(value) && value > 0)) {
  throw new Error('Incomplete benchmark configuration');
}
if (history.some(item => item.run === run || item.createdAt >= createdAt)) throw new Error('Expected a newer run');
for (const row of Object.values(results)) {
  if (row.processes?.length !== forks || !/^[a-f0-9]{40}$/.test(row.revision)) {
    throw new Error('Incomplete runtime record');
  }
  const verify = (metric, count) => {
    if (metric?.n !== count || !Number.isFinite(metric.medianMs) || metric.medianMs <= 0 ||
        !Number.isFinite(metric.p95Ms) || metric.p95Ms < metric.medianMs) {
      throw new Error('Invalid measurement');
    }
  };
  verify(row.first, forks);
  verify(row.zip, packages * rounds * forks);
  verify(row.directory, packages * rounds * forks);
  for (const size of data.assetMiB) verify(row[size + 'MiB'], rounds * forks);
}
history.push({ run, createdAt, host, packages, rounds, forks, warmups,
  workload, results: Object.fromEntries(Object.entries(results).map(([name, row]) => [name,
    { runtime: row.runtime, revision: row.revision, ms: row.zip.medianMs }])) });
await writeFile(historyPath, JSON.stringify(history, null, 2) + '\n');
await writeFile(path, JSON.stringify(data, null, 2) + '\n');
