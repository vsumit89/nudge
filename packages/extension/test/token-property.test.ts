import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupTokens } from '@nudge/shared';
import { propertiesFor } from '../src/content/token-property';

const best = (name: string, value = '#111', hasText = true) => propertiesFor(groupTokens([{ name, value }])[0], hasText)[0];

test('a colour goes where its name says', () => {
  for (const name of ['text-primary', 'sidebar-text-secondary', 'primary-contrastText', 'chip-default-color', 'warn-icon']) assert.equal(best(name, '#111', false), 'color', name);
  for (const name of ['sidebar-background', 'chip-default-backgroundColor', 'layout-surface', 'layout-overlayStrong']) assert.equal(best(name), 'background-color', name);
  for (const name of ['ai-border', 'errorBorder', 'sidebar-divider']) assert.equal(best(name), 'border-color', name);
});

test('a colour that says nothing depends on the element', () => {
  assert.equal(best('primary-main'), 'color');
  assert.equal(best('primary-main', '#111', false), 'background-color');
  assert.equal(best('color-brand', '#111', false), 'background-color');
});

test('other tokens have their own property', () => {
  assert.equal(best('space-3', '12px'), 'padding');
  assert.equal(best('text-lg', '17px'), 'font-size');
  assert.equal(best('radius-md', '4px'), 'border-radius');
  assert.equal(best('shadow-1', '0 1px 2px #000'), 'box-shadow');
  assert.equal(best('gradients-raven', 'linear-gradient(red, blue)'), 'background');
  assert.equal(best('z-index', '10'), undefined);
});
