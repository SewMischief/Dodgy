// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARROW_SECS, arrowStrength, bearing, panOf } from './threat.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} should be ${b}`);

test('bearing: ahead, right, left, and behind, facing -z (yaw 0)', () => {
  near(bearing(0, 0, -10), 0);
  near(bearing(0, 10, 0), Math.PI / 2);
  near(bearing(0, -10, 0), -Math.PI / 2);
  near(Math.abs(bearing(0, 0, 10)), Math.PI);
});

test('bearing turns with you: turning left puts what was ahead on your right', () => {
  near(bearing(Math.PI / 2, 0, -10), Math.PI / 2);
  near(bearing(Math.PI / 2, -10, 0), 0);
});

test('no arrow for a shooter you can see, or an old shot', () => {
  assert.equal(arrowStrength(0.2, 0.6, 0), 0);
  assert.equal(arrowStrength(2, 0.6, ARROW_SECS), 0);
  assert.equal(arrowStrength(-2, 0.6, 0), 1);
  assert.ok(arrowStrength(2, 0.6, 0.5) < 1);
});

test('sounds on the right are louder on the right', () => {
  assert.ok(panOf(Math.PI / 2) > 0.5);
  assert.ok(panOf(-Math.PI / 2) < -0.5);
  near(panOf(0), 0);
});
