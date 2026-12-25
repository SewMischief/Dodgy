// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOPPER, LOAD_SECS, POD, PODS, canShoot, fullPaint, loadTilt, loadsItself, startLoad, stepLoad } from './paint.ts';

test('a full hopper does not take a pod', () => {
  const p = fullPaint();
  assert.equal(startLoad(p), false);
  assert.deepEqual(p, { hopper: HOPPER, pods: PODS, loading: 0 });
});

test('a pod takes a moment, you cannot shoot meanwhile, and it adds what it holds', () => {
  const p = { ...fullPaint(), hopper: 20 };
  assert.ok(startLoad(p));
  assert.equal(startLoad(p), false);
  stepLoad(p, LOAD_SECS / 2);
  assert.ok(!canShoot(p) && p.hopper === 20 && loadTilt(p) > 0.9);
  stepLoad(p, LOAD_SECS);
  assert.deepEqual(p, { hopper: 20 + POD, pods: PODS - 1, loading: 0 });
  assert.ok(canShoot(p));
});

test('the hopper never overfills, and the last pod is the last', () => {
  const p = { hopper: 150, pods: 1, loading: 0 };
  startLoad(p);
  stepLoad(p, 9);
  assert.deepEqual(p, { hopper: HOPPER, pods: 0, loading: 0 });
  p.hopper = 0;
  assert.equal(startLoad(p), false);
  assert.equal(canShoot(p), false);
});

test('loading by itself: when empty, or tucked in with room for a whole pod', () => {
  const p = fullPaint();
  assert.ok(loadsItself({ ...p, hopper: 0 }, false));
  assert.ok(loadsItself({ ...p, hopper: HOPPER - POD }, true));
  assert.ok(!loadsItself({ ...p, hopper: HOPPER - POD }, false));
  assert.ok(!loadsItself({ ...p, hopper: HOPPER - POD + 1 }, true));
  assert.ok(!loadsItself({ hopper: 0, pods: 0, loading: 0 }, true));
});
