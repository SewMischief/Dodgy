import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearFor } from './viewDepth.ts';

/** Depth steps (24-bit) between the grass and a layer `gap` ft above it, seen `d` ft away from `eye` ft up. */
const steps = (gap: number, eye: number, d: number) => (gap * nearFor(eye) * 2 ** 24) / (d * eye);

test('flat layers on the grass stay well apart at every height (blocky grass, Dec 22)', () => {
  // The lowest layer (field photo, heat map) sits 0.04 ft up. Past the far corner of the field from any height.
  for (let eye = 1; eye <= 260; eye++) {
    const n = steps(0.04, eye, Math.hypot(eye, 180));
    assert.ok(n > 15, `${eye} ft up: only ${n.toFixed(1)} steps`);
  }
});

test('nothing in view is cut off: close up at eye height, and past the tallest tree up high', () => {
  assert.equal(nearFor(5.5), 0.1);
  for (let eye = 60; eye <= 260; eye += 10) assert.ok(nearFor(eye) < (eye - 50) * 0.5);
});
