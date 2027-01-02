import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { startSpot } from '../track/startSpot.ts';
import { hormesis2023 } from './duelLayouts.ts';
import { cleanStartBoxes, DEEP, playable, startBoxes } from './startBoxes.ts';

test('a layout without its own start boxes has them at the ends, as always', () => {
  const ends = { left: { x: 1.35, y: 60 }, right: { x: 148.65, y: 60 } };
  assert.deepEqual(startBoxes(undefined), ends);
  assert.deepEqual(startBoxes({}, DEEP), ends);
  // The five spots, where they've always been.
  assert.deepEqual([0, 2, 4].map((i) => startSpot('left', i)), [[3.2, 46], [3.2, 60], [3.2, 74]]);
  assert.deepEqual(startSpot('right', 0), [146.8, 46]);
  assert.ok(playable({}));
  // The real box's depth, as the app measures it from its model.
  const mm = JSON.parse(readFileSync(new URL('./shapes/outlines.json', import.meta.url), 'utf8'))['start-box-full'].size[2];
  assert.equal(Math.round((mm / 304.8) * 10) / 10, DEEP);
});

test('moved-in boxes take the players along, and keep the layout out of Play for now', () => {
  const l = hormesis2023();
  assert.deepEqual(startSpot('left', 2, 5, l), [38.2, 60]);
  assert.ok(Math.abs(startSpot('right', 2, 5, l)[0] - 111.8) < 1e-9);
  assert.ok(!playable(l));
});

test('only two real spots on the field get in from a file', () => {
  const ok = { left: { x: 37, y: 60 }, right: { x: 113, y: 60 } };
  assert.deepEqual(cleanStartBoxes({ ...ok, extra: 1 }), ok);
  for (const bad of [undefined, null, 5, [], {}, { left: ok.left }, { ...ok, right: { x: 999, y: 60 } }, { ...ok, left: { x: NaN, y: 60 } }, { ...ok, left: { x: '37', y: 60 } }]) assert.equal(cleanStartBoxes(bad), undefined);
});
