import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesBehind } from '../src/note-files.js';

test('lists every file once, shared components last, and not what is around them', () => {
  const files = filesBehind([
    { source: 'src/Columns.tsx:4:2', nearby: [{ text: 'The shared component', source: 'src/Chip.tsx:1:1' }] },
    { source: 'src/Columns.tsx:9:2', nearby: [{ text: 'Inside this', source: 'src/Layout.tsx:3:1' }] },
    { source: 'src/Cell.tsx:2:2' },
    { source: 'div:0' }, // no label
  ]);
  assert.deepEqual(files, ['src/Columns.tsx', 'src/Cell.tsx', 'src/Chip.tsx']);
});
