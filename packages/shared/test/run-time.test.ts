import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runSeconds } from '../src/run-time.js';

const at = '2026-01-01T10:00:00Z';
const now = Date.parse(at);

test('counts on from the last report while the agent works', () => {
  assert.equal(runSeconds({ elapsedSec: 40, elapsedAt: at }, now + 25_900), 65);
});

test('stands still when nothing is working, and never counts back', () => {
  assert.equal(runSeconds({ elapsedSec: 40 }, now + 99_000), 40);
  assert.equal(runSeconds({ elapsedSec: 40, elapsedAt: at }, now - 5_000), 40);
});
