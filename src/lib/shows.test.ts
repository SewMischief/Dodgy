import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shows } from './marks.ts';
import { DEFAULT_SETTINGS } from './types.ts';

// Goldy (Dec 25): "Hide zones by default."
test('zones stay hidden until turned on; bunker names show until turned off', () => {
  assert.equal(shows(DEFAULT_SETTINGS, 'zones'), false);
  assert.equal(shows(DEFAULT_SETTINGS, 'names'), true);
});

test('flipping one switch leaves the other on its default', () => {
  assert.equal(shows({ ...DEFAULT_SETTINGS, show: { names: false } }, 'zones'), false);
  assert.equal(shows({ ...DEFAULT_SETTINGS, show: { zones: true } }, 'names'), true);
});

test('a saved choice wins over the default', () => {
  assert.equal(shows({ ...DEFAULT_SETTINGS, show: { zones: true } }, 'zones'), true);
  assert.equal(shows({ ...DEFAULT_SETTINGS, show: { names: false } }, 'names'), false);
});
