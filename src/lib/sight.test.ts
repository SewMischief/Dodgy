import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beamReach, canSee, coneOutline, freeColor, hiddenGround, inPost, OPP_COLORS, seenState, seesPoint, type Opp, type SightBlocker } from './sight.ts';

const w: Opp = { id: 'a', x: 20, y: 60, dir: 0, width: 90, pose: 'standing', on: true, color: OPP_COLORS[0] };
const EYE = 5.3;
// A 4 by 4 ft block, 30 ft in front of the opp.
const square = (cx: number, cy: number, h: number): SightBlocker => ({ outline: [cx - 2, cy - 2, cx + 2, cy - 2, cx + 2, cy + 2, cx - 2, cy + 2], height: h });

test('An opp sees ahead inside the cone and nothing behind or far off to the side', () => {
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

test('Near or far makes no difference: an opp sees a player right in front of them and across the field', () => {
  assert.equal(seenState(w, EYE, [], 22, 60, 5.3), 'seen');
  assert.equal(seenState(w, EYE, [], 21, 60.2, 2), 'seen');
  assert.equal(seenState(w, EYE, [], 148, 60, 5.3), 'seen');
  assert.equal(canSee(w, EYE, [], 21, 60), true);
  // Still only within their view width: 50° off to the side of a 90° view is out.
  assert.equal(seenState(w, EYE, [], 30, 60 + Math.tan((50 * Math.PI) / 180) * 10, 5.3), 'hidden');
});

test('Hidden pieces all wind the same way, so one fill covers them evenly', () => {
  const parts = hiddenGround(w, EYE, [square(50, 60, 6), square(70, 40, 4)]);
  for (const p of parts) {
    let a = 0;
    for (let k = 0; k < p.length / 2; k++) a += p[k * 2] * p[((k + 1) % (p.length / 2)) * 2 + 1] - p[((k + 1) % (p.length / 2)) * 2] * p[k * 2 + 1];
    assert.ok(a >= 0);
  }
});

test('A new opp gets the first color nobody is using', () => {
  assert.equal(freeColor([w]), OPP_COLORS[1]);
  assert.equal(freeColor([]), OPP_COLORS[0]);
});

test('The beam stops at the first bunker as tall as the eyes, and at the field edge', () => {
  // Facing +x from x 20: the 6 ft block's near side is at x 48.
  assert.ok(Math.abs(beamReach(w, 0, EYE, [square(50, 60, 6)]) - 28) < 0.01);
  // A 2 ft block is seen over: the beam runs on to the far end of the field (x 150).
  assert.ok(Math.abs(beamReach(w, 0, EYE, [square(50, 60, 2)]) - 130) < 0.01);
  // Facing -x, the back edge is 20 ft away.
  assert.ok(Math.abs(beamReach(w, 180, EYE, []) - 20) < 0.01);
});

test('An opp sees a player in the open, only the head over a low bunker, and nothing behind a tall one', () => {
  assert.equal(seenState(w, EYE, [], 80, 60, 5.3), 'seen');
  // A 3.5 ft bunker just in front of the player: body hidden, head seen.
  assert.equal(seenState(w, EYE, [square(76, 60, 3.5)], 80, 60, 5.3), 'head');
  assert.equal(seenState(w, EYE, [square(50, 60, 6)], 80, 60, 5.3), 'hidden');
  // Behind them: not in their view at all.
  assert.equal(seenState(w, EYE, [], 5, 60, 5.3), 'hidden');
});

test('Fog and lit ground agree with the markers: a spot is in the open for your head or body exactly when seesPoint says so', () => {
  let seed = 3;
  const rnd = (a: number, b: number) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
  const inside = (o: number[], x: number, y: number) => {
    let hit = false;
    for (let i = 0, n = o.length / 2, j = n - 1; i < n; j = i++) {
      const [ax, ay, bx, by] = [o[i * 2], o[i * 2 + 1], o[j * 2], o[j * 2 + 1]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  };
  let seen = 0;
  for (let k = 0; k < 4000; k++) {
    const blocks = [0, 1, 2, 3].map(() => square(rnd(30, 130), rnd(10, 110), rnd(1, 9)));
    const eye = rnd(1, 6), up = rnd(0.5, 6);
    const o = { ...w, x: rnd(0, 20), y: rnd(0, 120), dir: rnd(-40, 40), width: rnd(60, 120) };
    const px = rnd(22, 150), py = rnd(0, 120);
    if (blocks.some((b) => inside(b.outline, px, py))) continue;
    const open = inside(coneOutline(o, eye), px, py) && !hiddenGround(o, eye, blocks, undefined, up).some((p) => inside(p, px, py));
    assert.equal(open, seesPoint(o, eye, blocks, px, py, up), `spot ${k}`);
    if (open) seen++;
  }
  assert.ok(seen > 500);
});

test('An opp’s post isn’t drawn while you stand in it, as you do right after adding one', () => {
  assert.equal(inPost(EYE, 0, EYE), true);
  assert.equal(inPost(EYE, 0, 3), true); // crouched there
  assert.equal(inPost(EYE, 2, EYE), false); // a step away
  assert.equal(inPost(EYE, 0, 60), false); // from above the field
});
