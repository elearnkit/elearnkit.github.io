import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatJson } from '../docs/inspector/json-view.js';

test('indentation preserves exact JSON tokens and distinguishes value types', () => {
  const original = String.raw`{"key:[]":[{},[],true,false,null,80.00,-2.40e+12,9007199254740993],"text":"<i>\\\" ,:[]{}\n\u00E9"}`;
  const tokens = [...formatJson(original)];
  const compact = [...formatJson(original, { compact: true })];
  assert.equal(compact.map(([text]) => text).join(''), original);
  assert.deepEqual(compact.map(([, kind]) => kind), tokens.map(([, kind]) => kind));
  const formatted = tokens.map(([text]) => text).join('');
  assert.deepEqual(JSON.parse(formatted), JSON.parse(original));
  assert.equal(formatted, String.raw`{
  "key:[]": [
    {},
    [],
    true,
    false,
    null,
    80.00,
    -2.40e+12,
    9007199254740993
  ],
  "text": ` + original.slice(original.indexOf('"<i>'), -1) + '\n}');
  assert.deepEqual(tokens.map(([, kind]) => kind).filter(Boolean), [
    'key', 'boolean', 'boolean', 'null', 'number', 'number', 'number', 'key', 'string',
  ]);
});
