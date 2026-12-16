// Shared by the static snapshot builder and the browser refresh.
const source = 'https://github.com/elearnkit/elearning-parser-';
const repos = new Map([['Java', 'java'], ['TypeScript', 'typescript'], ['Python', 'python'], ['Rust', 'rust']]);
const sha = /^[a-f0-9]{40}$/;
const label = /^[A-Za-z0-9][A-Za-z0-9 ._#+()-]{0,63}$/;

function requireField(ok) {
  if (!ok) throw new Error('Incomplete conformance report');
}

export function validate(report) {
  const { version, specRevision, runUrl, generatedAt, results } = report;
  requireField(typeof version === 'string' && /^[0-9][\w.-]*$/.test(version));
  requireField(typeof specRevision === 'string' && sha.test(specRevision));
  requireField(typeof runUrl === 'string' &&
    /^https:\/\/github\.com\/elearnkit\/elearning-parser-conformance\/actions\/runs\/\d+$/.test(runUrl));
  // Date.parse normalizes invalid days and 24:00 to a later timestamp.
  requireField(typeof generatedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(generatedAt));
  const time = new Date(generatedAt);
  requireField(Number.isFinite(time.getTime()) && time.toISOString() === generatedAt.slice(0, -1) + '.000Z');
  requireField(Array.isArray(results) && results.length > 0);
  const names = new Set();
  const first = results[0].checks;
  const families = Object.keys(first);
  requireField(families.length && families.every(key => label.test(key)));
  for (const { implementation, revision, checks } of results) {
    requireField(typeof implementation === 'string' && label.test(implementation) && !names.has(implementation));
    names.add(implementation);
    requireField(typeof revision === 'string' && sha.test(revision));
    requireField(checks && !Array.isArray(checks) && Object.keys(checks).length === families.length);
    for (const family of families) {
      requireField(Object.hasOwn(checks, family));
      const { passed, total } = checks[family];
      requireField(Number.isSafeInteger(total) && total > 0 && total === first[family].total);
      requireField(Number.isSafeInteger(passed) && passed >= 0 && passed <= total);
    }
  }
  return families;
}

function count({ passed, total }) {
  return `<td class="${passed === total ? 'match' : 'miss'}">
    <span aria-hidden="true">${passed === total ? '✓' : '!'}</span> ${passed} / ${total}</td>`;
}

function revisionLink(id, revision) {
  const hash = `<code>${revision.slice(0, 8)}</code>`;
  return id ? `<a href="${source}${id}/commit/${revision}">${hash}</a>` : `<code>${revision}</code>`;
}

export function renderReport(report) {
  const families = validate(report);
  const { version, specRevision, runUrl, generatedAt, results } = report;
  const totals = results.map(({ checks }) => Object.values(checks).reduce(
    (sum, row) => ({ passed: sum.passed + row.passed, total: sum.total + row.total }),
    { passed: 0, total: 0 },
  ));
  const matching = totals.filter(result => result.passed === result.total).length;
  return `<div class="summary">
    <div><p class="label">Matching implementations</p><b>${matching} of ${results.length}</b></div>
    <div><p class="label">Checks per parser</p><b>${totals[0].total}</b></div>
    <div><p class="label">Specification</p><a href="${source}spec/tree/${specRevision}">${version} ↗</a></div>
  </div>
  <div class="scroll" tabindex="0" role="region" aria-label="Scrollable results">
    <table>
      <caption>Checks passed by implementation</caption>
      <thead><tr><th scope="col">Family</th>${results.map(row =>
        `<th scope="col">${row.implementation}</th>`).join('')}</tr></thead>
      <tbody>${families.map(family =>
        `<tr><th scope="row">${family}</th>${results.map(row => count(row.checks[family])).join('')}</tr>`).join('')}
      </tbody>
      <tfoot><tr><th scope="row">All checks</th>${totals.map(count).join('')}</tr>
      <tr><th scope="row">Source commit</th>${results.map(row =>
        `<td>${revisionLink(repos.get(row.implementation), row.revision)}</td>`).join('')}</tr></tfoot>
    </table>
  </div>
  <div class="provenance"><time datetime="${generatedAt}">${generatedAt.slice(0, 10)} · ${generatedAt.slice(11, 19)} UTC</time>
    <span>Spec ${revisionLink('spec', specRevision)}</span>
    <a href="${runUrl}">Workflow #${runUrl.split('/').at(-1)} ↗</a>
  </div>`;
}
