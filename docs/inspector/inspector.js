import { renderJson } from './json-view.js?v=2';
import { diagnostics, inspectionFailure } from './diagnostics.js?v=2';
import { enabled, host, website } from '../metrics.js';

const byId = id => document.getElementById(id);
const formats = {
  SCORM_12: 'SCORM 1.2',
  SCORM_2004: 'SCORM 2004',
  AICC: 'AICC',
  CMI5: 'cmi5',
  XAPI: 'Tin Can (xAPI)',
};
const input = byId('file');
const drop = byId('drop');
const picker = byId('picker');
const report = byId('report');
const status = byId('status');
const samples = document.querySelectorAll('[data-sample]');
const feedback = byId('feedback');
const issue = byId('report-issue');
let source;
let userFile = false;
let inspecting = false;
let exportJson = '';
let available = false;

// Never load the tracker or replay scripts in a document that can read files.
function count(name, data) {
  if (!userFile || !enabled()) return;
  void fetch(host + '/api/send', {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'event',
      payload: {
        website, hostname: 'elearnkit.dev', url: '/inspector/',
        name, data,
      },
    }),
  }).catch(() => {});
}

function offerFeedback(result) {
  inspecting = false;
  const type = result?.moduleType;
  const format = typeof type === 'string' && Object.hasOwn(formats, type) ? type : 'UNKNOWN';
  const summary = !result || result.error ? inspectionFailure(result) : { format, outcome: 'success' };
  const version = byId('parser-release').pathname.split('/').pop();
  const url = new URL(issue.href);
  url.searchParams.set('body', [
    'Inspector · TypeScript parser ' + version,
    'Format: ' + (formats[summary.format] ?? 'Unknown'),
    '',
    '## Expected behavior',
    '',
    '## Actual behavior',
    '',
    '## Steps to reproduce',
    '<!-- Public issue. Use a minimal example without proprietary or personal data. -->',
  ].join('\n'));
  issue.href = url.href;
  feedback.hidden = false;
  count('inspection', summary);
}

issue.addEventListener('click', () => count('report-issue-click'));

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function field(label, value) {
  const group = document.createElement('div');
  group.append(element('dt', label), element('dd', value || 'Unspecified'));
  byId('fields').append(group);
}

function renderOutline(nodes) {
  const list = document.createElement('ol');
  for (const { title, target, children } of nodes) {
    const item = element('li', title);
    if (target) item.append(element('code', target));
    if (children?.length) item.append(renderOutline(children));
    list.append(item);
  }
  return list;
}

function showMetadata(result, outline) {
  const format = formats[result.moduleType];
  const edition = result.edition.match(/_(\d[A-Z]+)_EDITION$/)?.[1].toLowerCase();
  field('Format', edition ? format + ' · ' + edition + ' edition' : format);
  field('Course ID', result.identifier);
  field('Launch URL', result.launchUrl);
  field('Manifest', result.manifestFile);
  if (result.version) field('Package version', result.version);
  if (result.durationSeconds) field('Duration', result.durationSeconds + ' seconds');
  if (result.details.sequencingLevel) field('Sequencing', result.details.sequencingLevel);
  const ids = result.details.unitIds ?? result.details.activityIds ?? [];
  const nodes = outline ?? ids.map(id => ({ title: id }));
  byId('structure').hidden = !nodes.length;
  byId('outline').replaceChildren(renderOutline(nodes));
}

function showChecks(result, issues = diagnostics(result)) {
  const errors = issues.filter(issue => issue.severity === 'ERROR').length;
  const warnings = issues.length - errors;
  const validation = byId('validation');
  validation.className = result.error || errors ? 'error' : warnings ? 'warning' : '';
  if (result.error) {
    byId('diagnosis').textContent = result.error === 'DETECTION'
      ? 'Check that a supported course manifest is at the ZIP root.'
      : 'Check that the archive opens and its manifest is complete and readable.';
  } else {
    const counts = [errors + (errors === 1 ? ' error' : ' errors'), warnings + (warnings === 1 ? ' warning' : ' warnings')];
    byId('diagnosis').textContent = issues.length ? counts.join(' · ') : 'No errors or warnings reported';
  }
  byId('issues').replaceChildren(...issues.map(({ code, severity, location }) => {
    const issue = element('li', (severity === 'ERROR' ? 'Error' : 'Warning') + ' · ' + code);
    if (location) issue.append(element('code', location));
    return issue;
  }));
}

function showReport({ result, outline, raw, issues }) {
  byId('source').textContent = source;
  byId('title').textContent = result.title || (result.error === 'DETECTION'
    ? 'Unrecognized course package' : 'Could not read this course');
  byId('description').textContent = result.description || '';
  byId('fields').replaceChildren();
  byId('structure').hidden = true;
  if (!result.error) showMetadata(result, outline);
  showChecks(result, issues);
  renderJson(byId('summary'), JSON.stringify(result));
  exportJson = raw;
  byId('raw').textContent = raw;
  status.textContent = '';
  picker.hidden = true;
  report.hidden = false;
  byId('title').focus();
}

function setAvailable(value) {
  available = value;
  input.disabled = !value;
  for (const button of samples) button.disabled = !value;
}

function inspect(file, sample) {
  if (!available || picker.hidden) return;
  feedback.hidden = true;
  if (!sample && !file?.name.toLowerCase().endsWith('.zip')) {
    status.textContent = 'Choose one course file ending in .zip.';
    return;
  }
  setAvailable(false);
  source = file?.name ?? formats[sample] + ' sample';
  status.textContent = 'Reading ' + source + ' locally…';
  userFile = Boolean(file);
  inspecting = true;
  worker.postMessage({ file, sample });
}

const worker = new Worker('./vendor/parser.js?v=0.5.1');
worker.onmessage = ({ data }) => {
  if (data.ready) setAvailable(true);
  else if (data.failed) {
    offerFeedback();
    status.textContent = 'Could not inspect this package. Choose another ZIP.';
    setAvailable(true);
  } else {
    showReport(data);
    offerFeedback(data.result);
  }
};
worker.onerror = () => {
  if (inspecting) offerFeedback();
  setAvailable(false);
  status.textContent = 'The parser could not start. Reload this page to try again.';
};

input.addEventListener('change', () => {
  if (input.files.length) inspect(input.files[0]);
  input.value = '';
});
for (const button of samples) button.addEventListener('click', () => inspect(null, button.dataset.sample));
document.addEventListener('dragover', event => event.preventDefault());
document.addEventListener('drop', event => event.preventDefault());
drop.addEventListener('dragover', () => drop.classList.add('active'));
drop.addEventListener('dragleave', () => drop.classList.remove('active'));
drop.addEventListener('drop', event => {
  drop.classList.remove('active');
  const files = event.dataTransfer.files;
  inspect(files.length === 1 ? files[0] : null);
});

// Defer the larger tree until the reader opens it.
function updateJsonView() {
  const pretty = byId('pretty');
  const raw = byId('raw');
  pretty.hidden = byId('compact').checked;
  raw.hidden = !pretty.hidden;
  if (!byId('full-json').open) return;
  const view = pretty.hidden ? raw : pretty;
  if (!view.childElementCount) renderJson(view, exportJson, { compact: view === raw });
}
byId('full-json').addEventListener('toggle', updateJsonView);
byId('compact').addEventListener('change', updateJsonView);

byId('reset').addEventListener('click', () => {
  report.hidden = true;
  feedback.hidden = true;
  userFile = false;
  for (const id of ['source', 'title', 'description', 'fields', 'outline', 'issues', 'summary', 'pretty', 'raw']) byId(id).replaceChildren();
  for (const panel of report.querySelectorAll('details')) panel.open = false;
  byId('compact').checked = false;
  updateJsonView();
  exportJson = '';
  source = '';
  picker.hidden = false;
  setAvailable(true);
  input.focus();
});

byId('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([exportJson], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'elearnkit-inspection.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
