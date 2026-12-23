import test from 'node:test';
import assert from 'node:assert/strict';
import { SPREADS, aimShot, crossesTarget, simShots, widthAt, type ShotSim } from './shotSim.ts';
import { fly } from './ballistics.ts';
import { paintK } from './lanes.ts';

const b = { height: 4, tilt: 2, fps: 290, paint: 2, spread: 1 };
const sim: ShotSim = { x: 10, y: 60, height: 4, tx: 90, ty: 30, th: 3, spread: 1 };

test('the center shot is the deck model shot', () => {
  const p = simShots(b).center[20];
  const real = fly(290, paintK(2), 2, p[0], { height: 4 })!;
  assert.ok(Math.abs(real.y - p[1]) < 0.02, `${real.y} vs ${p[1]}`);
});

test('the middle shot goes through the target', () => {
  for (const [tx, ty, th] of [[90, 30, 3], [40, 60, 0.5], [140, 110, 5]]) {
    const a = aimShot({ ...sim, tx, ty, th }, 2);
    assert.ok(a.reaches);
    const at = fly(a.fps, paintK(2), a.tilt, a.dist, { height: a.height, ground: false })!;
    assert.ok(Math.abs(at.y - th) < 0.02, `${at.y} vs ${th}`);
  }
});

test('a slower shot has to be aimed higher, and a hand-picked speed only holds for its own paint', () => {
  const slow = { ...sim, fps: { paint: 2, v: 220 } };
  assert.equal(aimShot(slow, 2).fps, 220);
  assert.equal(aimShot(slow, 4).fps, 270);
  assert.ok(aimShot(slow, 2).tilt > aimShot(sim, 2).tilt);
});

test('a target too far for the paint is called out', () => {
  assert.equal(aimShot({ ...sim, tx: 330, fps: { paint: 4, v: 200 } }, 4).reaches, false);
});

test('the spread matches the measured average miss at 74.5 ft', () => {
  SPREADS.forEach((want, spread) => {
    const s = simShots({ ...b, spread }, 4000, 4000);
    const at = Math.round(74.5 / 3);
    const got = s.balls.map((p) => Math.hypot(p[at][1] - s.center[at][1], p[at][2]) * 12).reduce((t, v) => t + v, 0) / s.balls.length;
    // The light breeze adds a little on top of the stray.
    assert.ok(got > want.missIn * 0.95 && got < want.missIn * 1.12, `${want.name}: ${got.toFixed(2)} in, measured ${want.missIn}`);
  });
});

test('about 95 of 100 balls are inside the red edge', () => {
  const s = simShots(b, 4000, 4000);
  const k = 25;
  const w = s.rim[0][k][2], u = s.rim[6][k][1] - s.center[k][1];
  const inside = s.balls.filter((p) => ((p[k][1] - s.center[k][1]) / u) ** 2 + (p[k][2] / w) ** 2 <= 1).length / s.balls.length;
  assert.ok(inside > 0.93 && inside < 0.97, String(inside));
});

test('it widens with distance and with looser spread, and every drawn ball is followed to the ground', () => {
  assert.ok(widthAt(simShots(b), 100) > widthAt(simShots(b), 50) * 1.9);
  assert.ok(widthAt(simShots({ ...b, spread: 2 }), 75) > widthAt(simShots({ ...b, spread: 0 }), 75) * 1.5);
  for (const tilt of [-5, 0, 8, 30]) for (const p of simShots({ ...b, tilt, spread: 2 }).balls) assert.ok(p[p.length - 1][1] <= 0, `tilt ${tilt}`);
});

test('a ball hits the target only if it gets there, within 10 inches of the middle, below head height', () => {
  const p = (y: number, z = 0): Array<[number, number, number]> => [[0, 4, 0], [30, y, z], [60, y, z]];
  const on = (y: number, z = 0, stopped = 60, th = 3) => crossesTarget(p(y, z), stopped, 45, th) !== null;
  assert.ok(on(3) && on(5.8) && on(0.2) && on(3, 0.8) && on(3, -0.8));
  assert.ok(!on(5.9) && !on(-0.1) && !on(3, 0.9) && !on(3, -0.9));
  assert.ok(!on(3, 0, 44), 'a bunker a foot in front stops it');
  assert.ok(on(3, 0, 44.9), 'a target set on the face of a bunker counts');
  assert.ok(on(7, 0, 60, 7), 'a target above head height');
  assert.equal(crossesTarget(p(3), 60, 90, 3), null);
});

test('hits: nearly every ball up close, fewer from far and when looser', () => {
  const hits = (tx: number, spread: number) => {
    const s = { ...sim, ty: 60, tx, spread }, a = aimShot(s, 2);
    return simShots(a).balls.filter((b) => crossesTarget(b, Infinity, a.dist, s.th)).length;
  };
  assert.ok(hits(40, 0) >= 58, String(hits(40, 0)));
  assert.ok(hits(140, 0) < hits(40, 0) && hits(140, 2) < hits(140, 0));
});
