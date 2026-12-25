// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SNAP_LEAN, findSnap } from './snap.ts';

const roomy = () => 9;
/** A bunker in front, reaching `left` and `right` of you, and too tall to shoot over unless you stand (when `low`). */
const bunker = (left: number, right: number, low = false) => (lean: number, stand: boolean) => lean > right || lean < -left || (low && stand);

test('a clear shot needs no lean', () => {
  assert.equal(findSnap(() => true, roomy, false, 1), null);
});

test('leans out the near side, just past the edge', () => {
  const s = findSnap(bunker(2, 1), roomy, false, -1)!;
  assert.ok(s.lean > 1 && s.lean < 1.4 && !s.stand, `${s.lean}`);
});

test('the same distance both ways goes to the side you used last', () => {
  assert.ok(findSnap(bunker(1, 1), roomy, false, 1)!.lean > 0);
  assert.ok(findSnap(bunker(1, 1), roomy, false, -1)!.lean < 0);
});

test('crouched behind something wide and low, you stand up to shoot over it', () => {
  assert.deepEqual(findSnap(bunker(9, 9, true), roomy, true, 1), { lean: 0, stand: true });
});

test('too wide and tall, or no room to lean: you stay put', () => {
  assert.equal(findSnap(bunker(9, 9), roomy, true, 1), null);
  assert.equal(findSnap(bunker(9, 1), () => 0.5, false, 1), null);
});

test('never leans farther than your body can, or than there is room', () => {
  assert.ok(findSnap(bunker(9, SNAP_LEAN - 0.1), roomy, false, 1)!.lean <= SNAP_LEAN);
  assert.ok(findSnap(bunker(9, 1), () => 1.25, false, 1)!.lean <= 1.25);
});
