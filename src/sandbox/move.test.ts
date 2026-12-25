// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIVE_AIR, SLIDE_MIN, aimTurn, newMove, slideTo, speedOf, startDive, startSlide, stepMove } from './move.ts';

const run = (m: ReturnType<typeof newMove>, wx: number, wz: number, secs: number, side = 0) => {
  let end = null;
  for (let t = 0; t < secs; t += 1 / 60) end = stepMove(m, wx, wz, side, 1 / 60) ?? end;
  return end;
};

test('a sprint from a stop: 10 yards in about 2 seconds, 20 in 3, and 40 in 5', () => {
  const m = newMove();
  let far = 0;
  const at: number[] = [];
  for (let t = 0; t < 6; t += 1 / 60) {
    stepMove(m, 0, -30, 0, 1 / 60);
    far += speedOf(m) / 60;
    for (const [i, ft] of [30, 60, 120].entries()) if (far >= ft) at[i] ??= t;
  }
  [2, 3, 5].forEach((secs, i) => assert.ok(Math.abs(at[i] - secs) < 0.3, `${at[i]} s`));
});

test('letting go stops you within a few feet', () => {
  const m = newMove();
  run(m, 0, -30, 3);
  let far = 0;
  for (let t = 0; t < 1; t += 1 / 60) {
    stepMove(m, 0, 0, 0, 1 / 60);
    far += speedOf(m) / 60;
  }
  assert.ok(far > 1 && far < 4, `${far} ft`);
  assert.equal(speedOf(m), 0);
});

test('a slide goes the way it was sent, even from a walk, and ends crouched', () => {
  const m = newMove();
  run(m, 0, -6, 1);
  assert.equal(slideTo(m, 1, 0), true);
  let far = 0;
  let end = null;
  for (let t = 0; t < 1 && !end; t += 1 / 60) {
    end = stepMove(m, 0, -30, 1, 1 / 60);
    far += m.vx / 60;
  }
  assert.equal(end, 'crouch');
  assert.ok(far > 4 && far < 6, `${far} ft`);
  assert.equal(slideTo(m, 1, 0), false, 'not twice in a row');
  run(m, 0, 0, 0.5);
  assert.equal(slideTo(m, 1, 0), true);
});

test('a sideways slide at a full sprint keeps some of your way forward, and a straight one stays straight', () => {
  const side = { ...newMove(), vz: -30 };
  slideTo(side, 1, 0);
  assert.ok(Math.abs((Math.atan2(side.vx, -side.vz) * 180) / Math.PI - 65) < 0.01);
  const ahead = { ...newMove(), vz: -30 };
  slideTo(ahead, 0, -1);
  assert.ok(Math.abs(ahead.vx) < 1e-9 && ahead.vz < 0);
});

test('a hard cut bleeds speed at least as fast as letting go', () => {
  const a = newMove();
  run(a, 0, -14, 1);
  const b = { ...a };
  stepMove(a, 0, 0, 0, 0.05);
  stepMove(b, 0, 14, 0, 0.05);
  assert.ok(speedOf(a) >= Math.abs(b.vz) - 1e-9 && b.vz > a.vz, 'a cut slows at least as much');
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

test('the stick steers a dive toward its side', () => {
  const m = newMove();
  startDive(m, 0, -18); // facing -z (yaw 0), right is +x
  run(m, 0, 0, 0.4, 1);
  assert.ok(m.vx > 0.5, 'drifted right');
});

test('aim: slow drags turn finely, fast swipes turn further', () => {
  assert.ok(aimTurn(10, 100) < aimTurn(10, 2000));
  assert.equal(Math.sign(aimTurn(-10, 100)), -1);
});
