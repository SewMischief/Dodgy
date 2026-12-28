import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fly } from './ballistics.ts';
import { PAINTS, laneFlight, paintFps, paintK } from './lanes.ts';
import { BALLS_PER_SEC, OVAL_HALF, ballColor, ballsOn, streamBalls } from './stream.ts';

test('balls sit where the full shot model has them, 1/10.4 of a second apart, for every paint', () => {
  for (let paint = 0; paint < PAINTS.length; paint++)
    for (const d of [20, 60, 107, 150]) {
      const f = laneFlight(d, 4, 3, paint)!;
      const steps: Array<[number, number]> = [];
      fly(paintFps(paint), paintK(paint), f.aimDeg, d, { height: 4, ground: false, dt: 1e-3, onStep: (p) => steps.push([p.t, p.x]) });
      const balls = streamBalls(d, paint);
      assert.ok(Math.abs(balls[0] - d) < 1e-6);
      balls.slice(1).forEach((x, i) => {
        const real = steps.find(([t]) => t >= f.time - (i + 1) / BALLS_PER_SEC)?.[1] ?? 0;
        assert.ok(Math.abs(x - real) < 1.5, `${d} ft, paint ${paint}, ball ${i + 1}: ${x} vs ${real}`);
      });
    }
});

test('gaps shrink with distance: about 25 ft at the gun, 14 at 100 ft', () => {
  const b = streamBalls(100);
  assert.equal(b.length, 6);
  const gaps = b.slice(1).map((x, i) => b[i] - x);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1]);
  assert.ok(Math.abs(gaps[0] - 14.2) < 0.3);
  assert.equal(streamBalls(20).length, 1, 'a short shot has one ball in the air');
});

test('ovals stay inside the line: off the tip, off a bounce corner, and off the shooter', () => {
  const path = [[0, 0], [60, 0], [60, 45]];
  for (let end = 10; end <= 45; end += 0.5) {
    path[2] = [60, end];
    for (const { at, dir } of ballsOn(path, 2, 1.8)) {
      const s = at[1] > 0 ? 60 + at[1] : at[0];
      assert.ok(Math.abs(s - 60) >= OVAL_HALF - 1e-9, `corner, ${end}: ${s}`);
      assert.ok(s <= 60 + end - 1.8 + 1e-9 && s >= 2 * OVAL_HALF);
      assert.ok(Math.abs(Math.hypot(...dir) - 1) < 1e-9);
    }
  }
  // Dotted from halfway: only the ball in the arrow head is drawn there.
  const half = ballsOn([[0, 0], [100, 0]], 2, 0, 0.5).map((b) => b.at[0]);
  assert.ok(half.length > 1 && half.length < 6 && half.slice(1).every((x) => x < 50) && half[0] > 99.9);
  assert.deepEqual(ballsOn([[0, 0], [0, 0]]), []);
  assert.equal(ballsOn([[0, 4, 0], [30, 5, 40]], 2)[0].at.length, 3, '3D paths too');
});

test('the oval color is the line half way to white', () => {
  assert.equal(ballColor('#000000'), '#808080');
  assert.equal(ballColor('#ffb020'), '#ffd890');
});
