import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { exportCss, exportJson, groupTokens, parseCssTokens, parseJsonTokens, type Token } from '../src/index.js';

const sample = (name: string) => readFileSync(new URL(`../samples/${name}`, import.meta.url), 'utf8');
const essence = (tokens: Token[]) => tokens.map(({ name, value, group, resolved }) => ({ name, value, group, resolved })).sort((a, b) => (a.name < b.name ? -1 : 1));

test('JSON comes back the same', () => {
  const lists = [
    parseJsonTokens(sample('sample.tokens.json')),
    groupTokens([
      { name: 'text', value: '15px' }, // also the start of other names
      { name: 'text-sm', value: '13px' },
      { name: 'text-sm-strong', value: '14px' },
      { name: 'chip-type', value: '#fff' }, // reserved words
      { name: 'chip-value-main', value: '#000' },
      { name: 'a--b-', value: '1px' },
      { name: 'grid-1', value: '4px', type: 'spacing' }, // put in a group by hand
      { name: 'glow', value: '{"blur":"4px"}', type: 'shadow' },
      { name: 'link', value: '{text.sm}' },
    ]),
  ];
  for (const tokens of lists) assert.deepEqual(essence(parseJsonTokens(exportJson(tokens))), essence(tokens));
});

test('JSON is nested the way people write it', () => {
  assert.deepEqual(JSON.parse(exportJson(groupTokens([{ name: 'color-ink', value: '#111' }]))), { color: { ink: { $value: '#111', $type: 'color' } } });
});

test('CSS comes back the same, and aliases become var()', () => {
  const css = parseCssTokens(sample('sample.tokens.css'));
  assert.deepEqual(essence(parseCssTokens(exportCss(css))), essence(css));
  const out = exportCss(groupTokens([{ name: 'color-ink', value: '#111' }, { name: 'fg', value: '{color.ink}' }, { name: 'x y', value: '{"a":1}' }, { name: 'bad', value: '1px; } body {' }]));
  assert.match(out, /--fg: var\(--color-ink\);/);
  assert.match(out, /--x-y is left out/);
  assert.match(out, /--bad is left out/);
});
