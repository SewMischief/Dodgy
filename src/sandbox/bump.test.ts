// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBump } from './bump.ts';

const at = (cx: number, cy = 60, height = 5) => ({ cx, cy, height });
const me = { x: 10, y: 60 };
const open = () => true;
const zero = () => 0;

test('bumps to the nearest bunker that is closer to you', () => {
  assert.equal(pickBump([at(120), at(100), at(85), at(140)], 0, [], me, open, zero), 1);
});

test('never into a teammate, a low snake beam, or a blocked run', () => {
  const s = [at(120), at(100), at(98, 62, 2.5), at(85)];
  assert.equal(pickBump(s, 0, [1], me, open, zero), 3);
  assert.equal(pickBump(s, 0, [], me, (_, to) => to !== 1, zero), 3);
});

test('stays put when there is nowhere closer, or it would run right up to you', () => {
  assert.equal(pickBump([at(60), at(80), at(28)], 0, [], me, open, zero), -1);
});
