import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorsOf, isSolid, setPalette, SOLID_GRAY } from './bunkerColors.ts';

test('Bunker color: Solid is one color (gray to start), Split is body and tops (Goldy, Dec 20)', () => {
  assert.ok(isSolid(SOLID_GRAY, SOLID_GRAY.toUpperCase()));
  assert.ok(!isSolid('#d71f26', '#1f6fd1'));
});

test('Split colors swap on mirrored twins past the 50 when Mirror colors is on', () => {
  setPalette('#d71f26', '#1f6fd1', true);
  assert.deepEqual(colorsOf({ x: 100, twinId: 't' }), { body: '#1f6fd1', cap: '#d71f26', swapped: true });
  assert.equal(colorsOf({ x: 40, twinId: 't' }).body, '#d71f26', 'our half keeps the field colors');
  setPalette('#d71f26', '#1f6fd1', false);
  assert.equal(colorsOf({ x: 100, twinId: 't' }).body, '#d71f26', 'off: no swap');
});

test('a bunker placed on its own keeps its own colors; a mirrored one always uses the field colors', () => {
  setPalette('#d71f26', '#1f6fd1', true);
  assert.deepEqual(colorsOf({ x: 100, body: '#00ff00', cap: '#0000ff' }), { body: '#00ff00', cap: '#0000ff', swapped: false });
  assert.equal(colorsOf({ x: 20, twinId: 't', body: '#00ff00' }).body, '#d71f26');
  setPalette();
});
