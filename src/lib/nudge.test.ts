import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nudgeDelta } from './nudge.ts';

const STEP = 2 / 12;

test("bird's-eye nudge: up moves up the field, right moves right", () => {
  assert.deepEqual(nudgeDelta(1.2, true, 0, 1, STEP), [0, -STEP]);
  assert.deepEqual(nudgeDelta(1.2, true, 1, 0, STEP), [STEP, 0]);
});

test('walking nudge: up = away from you, squared to the field', () => {
  // Facing down the field (+x): yaw = -90 degrees.
  const [ax, ay] = nudgeDelta(-Math.PI / 2, false, 0, 1, STEP);
  assert.ok(Math.abs(ax - STEP) < 1e-9 && Math.abs(ay) < 1e-9);
  // A little off square still nudges straight.
  const [bx, by] = nudgeDelta(-Math.PI / 2 + 0.3, false, 0, 1, STEP);
  assert.ok(Math.abs(bx - STEP) < 1e-9 && Math.abs(by) < 1e-9);
});

test('six nudges move a bunker one foot', () => {
  let x = 0;
  for (let i = 0; i < 6; i++) x += nudgeDelta(0, true, 1, 0, STEP)[0];
  assert.ok(Math.abs(x - 1) < 1e-6);
});
