import { BlobReader, TextWriter, ZipReader } from '@zip.js/zip.js';
import { parseZip, parseZipJson } from '@elearnkit/elearning-parser/zip';
// The optional outline uses an internal reader from the exact npm version pinned here.
import { xml } from '../node_modules/@elearnkit/elearning-parser/dist/xml.js';

// The shared result has a launch URL but no SCORM hierarchy. For display only,
// read the already-validated manifest again with the parser's own XML reader.
async function scormOutline(file) {
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false, checkSignature: true });
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      if (entry.directory || entry.filename !== 'imsmanifest.xml') continue;
      const root = xml(await entry.getData(new TextWriter()));
      const resources = new Map(root.child('resources').all('resource')
        .map(res => [res.attr.identifier, res.attr.href]));
      function describe(item) {
        return {
          title: item.value('title') || item.attr.identifier || 'Untitled',
          target: resources.get(item.attr.identifierref) || item.attr.identifierref,
          children: item.all('item').map(describe),
        };
      }
      return root.child('organizations').all('organization').map(describe);
    }
  } finally {
    await reader.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    const file = data.file ?? new Blob([Uint8Array.from(atob(SAMPLE_ZIPS[data.sample]), c => c.charCodeAt(0))]);
    const result = await parseZip(file);
    const raw = await parseZipJson(file);
    let outline;
    if (result.moduleType?.startsWith('SCORM_')) {
      // An optional preview must never hide a valid parser response.
      outline = await scormOutline(file).catch(() => undefined);
    }
    self.postMessage({ result, outline, raw });
  } catch {
    self.postMessage({ failed: true });
  }
};
self.postMessage({ ready: true });
