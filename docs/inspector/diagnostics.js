// Newer parsers can include locations alongside the original code arrays.
export function diagnostics(result) {
  return result.diagnostics ?? [
    ...result.errors.map(code => ({ severity: 'ERROR', code })),
    ...result.warnings.map(code => ({ severity: 'WARNING', code })),
  ];
}

// Only fixed labels can leave the inspector. Messages and locations may
// contain course text and paths, even when the parser cannot return metadata.
const failureFormats = { SCORM12: 'SCORM_12', SCORM2004: 'SCORM_2004', AICC: 'AICC', CMI5: 'CMI5', XAPI: 'XAPI' };

export function inspectionFailure(result) {
  const unknown = { format: 'UNKNOWN', outcome: 'failure' };
  if (!result) return { ...unknown, reason: 'worker_failed' };
  if (result.error === 'DETECTION') return { ...unknown, reason: 'unrecognized_format' };
  for (const code of result.errors ?? []) {
    const match = /^([A-Z0-9]+)_MISSING_(TITLE|LAUNCH_URL)$/.exec(code);
    if (match && Object.hasOwn(failureFormats, match[1])) {
      return {
        format: failureFormats[match[1]], outcome: 'failure',
        reason: match[2] === 'TITLE' ? 'missing_title' : 'missing_launch_url',
      };
    }
  }
  return { ...unknown, reason: 'parse_failed' };
}
