// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eyeBob, fadeKick, holdAt } from './viewHold.ts';

const half = (aspect: number) => Math.tan((35 * Math.PI) / 180) * 1.2 * aspect;

test('the marker stays on screen on an upright iPhone, an iPad, and a sideways iPhone', () => {
  for (const aspect of [390 / 844, 820 / 1180, 1180 / 820, 844 / 390]) {
    const h = holdAt(aspect, 0, 0, 0);
    // The marker is about 0.1 ft to each side as drawn.
    assert.ok(h.x > 0.12 && h.x + 0.1 < half(aspect), `${aspect.toFixed(2)}: ${h.x.toFixed(2)} of ${half(aspect).toFixed(2)}`);
  }
});

test('standing still, nothing moves', () => {
  assert.equal(eyeBob(37, 0), 0);
  assert.deepEqual(holdAt(2, 0, 0, 0), holdAt(2, 37, 0, 0));
});

test('a kick comes back toward you and is gone in a ninth of a second', () => {
  assert.ok(holdAt(2, 0, 0, 1).z < holdAt(2, 0, 0, 0).z);
  assert.equal(fadeKick(1, 0.12), 0);
});
