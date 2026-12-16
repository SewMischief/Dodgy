import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgeFade, linedUp } from './linedUp.ts';

test('Lined-up corners show once each, and a side with a lined-up corner gets no line', () => {
  const r = linedUp(
    ['a', 'b'],
    (b) => (b === 'a' ? [[10, 20]] : [[10, 20], [30, 40]]),
    (b) => (b === 'a' ? [[10, 20, 10, 25]] : [[50, 10, 50, 14]]),
  );
  assert.deepEqual(r.spots, [[10, 20], [30, 40]]);
  assert.deepEqual(r.edges, [[50, 10, 50, 14]]);
});

test('Edge lines fade out at both ends and are full in the middle', () => {
  assert.equal(edgeFade(0), 0);
  assert.equal(edgeFade(1), 0);
  assert.equal(edgeFade(0.5), 1);
  assert.equal(edgeFade(0.125), 0.5);
});
