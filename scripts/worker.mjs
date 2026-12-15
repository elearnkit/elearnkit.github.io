import { parseZip, parseZipJson } from '@elearnkit/elearning-parser/zip';

// Only the preview uses decoded values. Keep the original bytes for export.
function scormOutline(manifest) {
  const resources = new Map((manifest?.resources?.resourceList ?? [])
    .map(res => [res.identifier, res.href]));
  function describe(item) {
    return {
      title: item.title?.trim() || item.identifier?.trim() || 'Untitled',
      target: resources.get(item.identifierref) || item.identifierref,
      children: (item.items ?? []).map(describe),
    };
  }
  return manifest?.organizations?.organizationList?.map(describe);
}

self.onmessage = async ({ data }) => {
  try {
    const file = data.file ?? new Blob([Uint8Array.from(atob(SAMPLE_ZIPS[data.sample]), c => c.charCodeAt(0))]);
    const result = await parseZip(file);
    const raw = await parseZipJson(file);
    const { metadata, validation } = JSON.parse(raw);
    const outline = result.moduleType?.startsWith('SCORM_') ? scormOutline(metadata?.manifest) : undefined;
    self.postMessage({ result, outline, raw, issues: validation?.allIssues });
  } catch {
    self.postMessage({ failed: true });
  }
};
self.postMessage({ ready: true });
