import { renderReport } from './report.js';

const report = document.getElementById('report');
const status = document.getElementById('status');
const refresh = document.getElementById('refresh');

async function update() {
  refresh.disabled = true;
  status.textContent = 'Checking for a newer run…';
  try {
    const response = await fetch('https://raw.githubusercontent.com/elearnkit/elearning-parser-conformance/reports/latest.json', {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error('Report unavailable');
    const data = await response.json();
    const html = renderReport(data);
    if (Date.parse(data.generatedAt) < Date.parse(report.querySelector('time').dateTime)) {
      throw new Error('Older than the displayed report');
    }
    // renderReport only interpolates validated values from the published report.
    report.innerHTML = html;
    status.textContent = 'Latest published report';
  } catch {
    status.textContent = 'Refresh unavailable. Showing the last verified report.';
  } finally {
    refresh.disabled = false;
  }
}
refresh.hidden = false;
refresh.addEventListener('click', update);
update();
