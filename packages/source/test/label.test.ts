import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labelJsx } from '../src/label.js';

const label = (code: string, file = 'src/A.tsx', components?: boolean) => labelJsx(code, file, components)?.code ?? null;

test('labels elements with their file, line and column', () => {
  assert.equal(
    label('const a = (\n  <div>\n    <button type="button">Hi</button>\n  </div>\n);'),
    'const a = (\n  <div data-nudge-src="src/A.tsx:2:3">\n    <button data-nudge-src="src/A.tsx:3:5" type="button">Hi</button>\n  </div>\n);'
  );
});

test('labels where components are used, before any spread', () => {
  assert.equal(label('<Button {...props} />'), '<Button data-nudge-use="src/A.tsx:1:1" {...props} />');
  assert.equal(label('<Menu.Item />'), '<Menu.Item data-nudge-use="src/A.tsx:1:1" />');
  assert.equal(label('<Button />', 'src/A.tsx', false), null);
});

test('leaves alone what it could break', () => {
  for (const code of [
    '<><Fragment key="a" /></>', '<React.Fragment />', '<Suspense fallback={null} />', '<Theme.Provider value={1} />',
    '<ThemeContext value={1} />', '<mesh />', '<svg:rect />', 'const a = 1;', '<p data-nudge-src="mine" />',
  ]) assert.equal(label(code), null, code);
});

test('reads TypeScript, generics, custom elements and nested JSX', () => {
  assert.equal(label('<Select<string> value="a" />'), '<Select<string> data-nudge-use="src/A.tsx:1:1" value="a" />');
  assert.equal(label('<my-chip />'), '<my-chip data-nudge-src="src/A.tsx:1:1" />');
  const nested = label('const f = <T,>(x: T) => <Card icon={<i />}>{x ? <b /> : null}</Card>;')!;
  assert.equal(nested.match(/data-nudge-src/g)?.length, 2);
  assert.match(label('type A = {| x: number |}; <p />', 'src/a.jsx')!, /<p data-nudge-src="src\/a.jsx:1:/);
});

test('escapes odd file names, and refuses broken code', () => {
  assert.equal(label('<p />', 'a&"b.tsx'), '<p data-nudge-src="a&amp;&quot;b.tsx:1:1" />');
  assert.throws(() => label('const = <p'));
});
