import test from 'node:test';
import assert from 'node:assert/strict';
import { SPREADS, barrelShots, widthAt } from './barrel.ts';
import { fly } from './ballistics.ts';
import { paintFps, paintK } from './lanes.ts';

const b = { height: 4, tilt: 2, paint: 2, spread: 1 };

test('the center shot is the deck model shot', () => {
  const s = barrelShots(b);
  const p = s.center[20];
  const real = fly(paintFps(2), paintK(2), 2, p[0], { height: 4 })!;
  assert.ok(Math.abs(real.y - p[1]) < 0.02, `${real.y} vs ${p[1]}`);
});

test('the spread matches the measured average miss at 74.5 ft', () => {
  SPREADS.forEach((want, spread) => {
    const s = barrelShots({ ...b, spread }, 4000, 4000);
    const at = Math.round(74.5 / 3);
    const got = s.balls.map((p) => Math.hypot(p[at][1] - s.center[at][1], p[at][2]) * 12).reduce((t, v) => t + v, 0) / s.balls.length;
    // The light breeze adds a little on top of the stray.
    assert.ok(got > want.missIn * 0.95 && got < want.missIn * 1.12, `${want.name}: ${got.toFixed(2)} in, measured ${want.missIn}`);
  });
});

test('about 95 of 100 balls are inside the red edge', () => {
  const s = barrelShots(b, 4000, 4000);
  const k = 25;
  const w = s.rim[0][k][2], u = s.rim[6][k][1] - s.center[k][1];
  const inside = s.balls.filter((p) => ((p[k][1] - s.center[k][1]) / u) ** 2 + (p[k][2] / w) ** 2 <= 1).length / s.balls.length;
  assert.ok(inside > 0.93 && inside < 0.97, String(inside));
});

test('it widens with distance and with looser paint, and tilting up carries farther', () => {
  assert.ok(widthAt(barrelShots(b), 100) > widthAt(barrelShots(b), 50) * 1.9);
  assert.ok(widthAt(barrelShots({ ...b, spread: 2 }), 75) > widthAt(barrelShots({ ...b, spread: 0 }), 75) * 1.5);
  assert.ok(barrelShots({ ...b, tilt: 6 }).lands > barrelShots(b).lands);
});
