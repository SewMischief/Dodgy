import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layerShown, showDrawn, shows } from './marks.ts';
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

// Field Day check (Dec 29): lanes, bounces, breakouts, and zones all start hidden, so a friend's plan looked empty.
test('a layout someone sent shows everything drawn on it, and nothing else is switched', () => {
  const lane = { id: 'm', layer: 'lane' as const, points: [6, 60, 105, 20] };
  const zone = { id: 'z', name: 'Danger', points: [1, 1, 9, 1, 9, 9], color: '#ff0000' };
  const mine = { ...DEFAULT_SETTINGS, layers: { breakout: true }, show: { names: false } };
  const s = { ...mine, ...showDrawn({ marks: [lane], zones: [zone] }, mine) };
  assert.deepEqual([layerShown(s, 'lane'), layerShown(s, 'bounce'), layerShown(s, 'breakout')], [true, false, true]);
  assert.deepEqual([shows(s, 'zones'), shows(s, 'names')], [true, false]);
  assert.deepEqual(showDrawn({ zones: [] }, mine), {});
});
