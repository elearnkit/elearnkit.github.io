// Both inputs are compact JSON from the parser or JSON.stringify. Preserve
// numeric scale, escape sequences and key order by formatting the tokens.
export function* formatJson(json, { compact = false } = {}) {
  let depth = 0;
  const newline = () => '\n' + '  '.repeat(depth);
  const tokens = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^"{}[\],:\s]+/g;
  for (const match of json.matchAll(tokens)) {
    const token = match[0];
    const next = json[match.index + token.length];
    if (compact && '{}[],:'.includes(token)) {
      yield [token];
    } else if (token === '{' || token === '[') {
      depth++;
      yield [token + (next === '}' || next === ']' ? '' : newline())];
    } else if (token === '}' || token === ']') {
      depth--;
      const previous = json[match.index - 1];
      yield [(previous === '{' || previous === '[' ? '' : newline()) + token];
    } else if (token === ',') {
      yield [',' + newline()];
    } else if (token === ':') {
      yield [': '];
    } else if (token.startsWith('"')) {
      yield [token, next === ':' ? 'key' : 'string'];
    } else if (token === 'true' || token === 'false') {
      yield [token, 'boolean'];
    } else {
      yield [token, token === 'null' ? 'null' : 'number'];
    }
  }
}

export function renderJson(view, json, options) {
  const fragment = document.createDocumentFragment();
  for (const [text, kind] of formatJson(json, options)) {
    if (kind) {
      const span = document.createElement('span');
      span.className = 'json-' + kind;
      span.textContent = text;
      fragment.append(span);
    } else {
      fragment.append(text);
    }
  }
  view.replaceChildren(fragment);
  view.scrollTop = 0;
}
