import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSee, coneOutline, freeColor, hiddenGround, WATCH_COLORS, type SightBlocker, type Watcher } from './sight.ts';

const w: Watcher = { id: 'a', x: 20, y: 60, dir: 0, width: 90, pose: 'standing', on: true, color: WATCH_COLORS[0] };
const EYE = 5.3;
// A 4 by 4 ft block, 30 ft in front of the watcher.
const square = (cx: number, cy: number, h: number): SightBlocker => ({ outline: [cx - 2, cy - 2, cx + 2, cy - 2, cx + 2, cy + 2, cx - 2, cy + 2], height: h });

test('A watcher sees ahead inside the cone and nothing behind or far off to the side', () => {
  assert.equal(canSee(w, EYE, [], 60, 60), true);
  assert.equal(canSee(w, EYE, [], 5, 60), false);
  assert.equal(canSee(w, EYE, [], 30, 100), false);
});

test('A tall bunker hides everything behind it', () => {
  const tall = [square(50, 60, 6)];
  assert.equal(canSee(w, EYE, tall, 40, 60), true);
  assert.equal(canSee(w, EYE, tall, 80, 60), false);
  assert.equal(canSee(w, EYE, tall, 140, 60), false);
});

test('A short bunker hides only a stretch behind it, then the ground shows again', () => {
  const low = [square(50, 60, 2)];
  // Eye 5.3 ft, bunker 2 ft: the back edge at 52 ft throws its shadow to 52 · 5.3 / 3.3 ≈ 83.5 ft.
  assert.equal(canSee(w, EYE, low, 60, 60), false);
  assert.equal(canSee(w, EYE, low, 95, 60), true);
});

test('Lying prone, the same short bunker hides much more', () => {
  const low = [square(50, 60, 2)];
  assert.equal(canSee(w, 0.8, low, 95, 60), false);
});

test('The cone starts a little in front of the eye, where the ground first comes into view', () => {
  const o = coneOutline(w, EYE);
  const mid = o.length / 4; // the middle near point
  const nx = o[Math.floor(mid / 2) * 2] - w.x;
  // Straight ahead, a 90° cone held level reaches the ground one eye-height out.
  assert.ok(Math.abs(nx - EYE) < 0.5, `near edge at ${nx}`);
});

test('Hidden pieces all wind the same way, so one fill covers them evenly', () => {
  const parts = hiddenGround(w, EYE, [square(50, 60, 6), square(70, 40, 4)]);
  for (const p of parts) {
    let a = 0;
    for (let k = 0; k < p.length / 2; k++) a += p[k * 2] * p[((k + 1) % (p.length / 2)) * 2 + 1] - p[((k + 1) % (p.length / 2)) * 2] * p[k * 2 + 1];
    assert.ok(a >= 0);
  }
});

test('A new watcher gets the first color nobody is using', () => {
  assert.equal(freeColor([w]), WATCH_COLORS[1]);
  assert.equal(freeColor([]), WATCH_COLORS[0]);
});
