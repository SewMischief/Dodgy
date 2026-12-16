import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { makeHold, HOLD_MS } from './hold.ts';

test('a hold opens only after the finger stays down long enough', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  let n = 0;
  const h = makeHold(() => n++);
  // A quick tap: lifted before the hold time, nothing opens.
  h.down(0, 0);
  mock.timers.tick(HOLD_MS - 100);
  h.cancel();
  mock.timers.tick(500);
  assert.equal(n, 0);
  // Sliding to pan the field cancels it.
  h.down(0, 0);
  h.move(30, 0);
  mock.timers.tick(HOLD_MS + 10);
  assert.equal(n, 0);
  // A steady hold (a little finger wobble is fine) opens it once.
  h.down(0, 0);
  h.move(4, 3);
  mock.timers.tick(HOLD_MS + 10);
  assert.equal(n, 1);
  mock.timers.tick(2000);
  assert.equal(n, 1);
  mock.timers.reset();
});
