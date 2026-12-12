// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIVE_AIR, SLIDE_MIN, aimTurn, newMove, speedOf, startDive, startSlide, stepMove } from './move.ts';

const run = (m: ReturnType<typeof newMove>, wx: number, wz: number, secs: number, side = 0) => {
  let end = null;
  for (let t = 0; t < secs; t += 1 / 60) end = stepMove(m, wx, wz, side, 1 / 60) ?? end;
  return end;
};

test('reaches full run speed in about a quarter second, not instantly', () => {
  const m = newMove();
  run(m, 0, -14, 0.1);
  assert.ok(speedOf(m) > 4 && speedOf(m) < 10);
  run(m, 0, -14, 0.25);
  assert.ok(Math.abs(speedOf(m) - 14) < 0.01);
});

test('a hard cut bleeds speed faster than letting go', () => {
  const a = newMove();
  run(a, 0, -14, 1);
  const b = { ...a };
  stepMove(a, 0, 0, 0, 0.05);
  stepMove(b, 0, 14, 0, 0.05);
  assert.ok(14 - speedOf(a) < 14 - Math.abs(b.vz), 'cut slows more');
});

test('crouch tap at a sprint slides, carries speed, then ends crouched', () => {
  const m = newMove();
  assert.equal(startSlide(m, 0, -20), true);
  assert.equal(m.act, 'slide');
  run(m, 0, 0, 0.3);
  assert.ok(speedOf(m) > 10, 'still sliding fast');
  const end = run(m, 0, 0, 2);
  assert.equal(end, 'crouch');
  assert.equal(m.act, 'move');
});

test('no slide from a walk', () => {
  const m = newMove();
  assert.equal(startSlide(m, 0, -(SLIDE_MIN - 1)), false);
  assert.equal(m.act, 'move');
});

test('a dive pushes forward, flies, then lands prone and stops', () => {
  const m = newMove();
  assert.equal(startDive(m, 14, 0), true);
  assert.ok(speedOf(m) > 14);
  run(m, 0, 0, DIVE_AIR * 0.9);
  assert.ok(speedOf(m) > 18, 'no slowing in the air');
  const end = run(m, 0, 0, 2);
  assert.equal(end, 'prone');
  assert.equal(speedOf(m), 0);
});

test('the stick steers a slide toward its side', () => {
  const m = newMove();
  startSlide(m, 0, -18); // facing -z (yaw 0), right is +x
  run(m, 0, 0, 0.4, 1);
  assert.ok(m.vx > 0.5, 'drifted right');
});

test('aim: slow drags turn finely, fast swipes turn further', () => {
  assert.ok(aimTurn(10, 100) < aimTurn(10, 2000));
  assert.equal(Math.sign(aimTurn(-10, 100)), -1);
});
