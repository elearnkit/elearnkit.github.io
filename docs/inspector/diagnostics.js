// Newer parsers can include locations alongside the original code arrays.
export function diagnostics(result) {
  return result.diagnostics ?? [
    ...result.errors.map(code => ({ severity: 'ERROR', code })),
    ...result.warnings.map(code => ({ severity: 'WARNING', code })),
  ];
}
