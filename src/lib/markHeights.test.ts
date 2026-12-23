import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanHand, heightNames, markHeights, setMarkHeight } from './marks.ts';
import type { Mark } from './types.ts';

const lane: Mark = { id: 'a', layer: 'lane', points: [0, 0, 100, 0], heights: [4, 3] };

test('a lane follows the shooter gun until its own barrel height is set', () => {
  const end = setMarkHeight(lane, 1, 5, 3.5);
  assert.deepEqual(markHeights(end, 3.5), [3.5, 5]);
  assert.deepEqual(markHeights(end, 4.5), [4.5, 5], 'moving the target leaves the start on the gun');
  const own = setMarkHeight(end, 0, 2, 3.5);
  assert.deepEqual(markHeights(own, 4.5), [2, 5]);
  assert.deepEqual(own.hand, [0, 1]);
  assert.deepEqual(lane.heights, [4, 3], 'the first mark is not changed');
});

test('each shot gets the right sliders, and breakouts none', () => {
  assert.deepEqual(heightNames(lane), ['Barrel', 'Target']);
  assert.deepEqual(heightNames({ id: 'b', layer: 'bounce', points: [0, 0, 5, 5, 9, 0] }), ['Barrel', 'Bounce', 'Target']);
  assert.deepEqual(heightNames({ id: 'c', layer: 'breakout', points: [0, 0, 5, 5] }), []);
});

test('a file keeps hand-set points it has and drops bad ones', () => {
  assert.deepEqual(cleanHand([0, 1], 2), [0, 1]);
  assert.deepEqual(cleanHand([7, 1, -1, 0.5], 2), [1]);
  assert.equal(cleanHand([7], 2), undefined);
  assert.equal(cleanHand(undefined, 2), undefined);
});
