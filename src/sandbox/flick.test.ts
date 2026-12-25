import test from 'node:test';
import assert from 'node:assert/strict';
import { flickAct, makeFlick, stickWorld } from './flick.ts';

/** Moves the thumb from a to b in `ms`, 8 ms a step, and returns the first flick. */
const swipe = (f: ReturnType<typeof makeFlick>, a: [number, number], b: [number, number], ms: number, speed: number, t0 = 1000) => {
  for (let t = 0; t <= ms; t += 8) {
    const k = Math.min(1, t / ms);
    const hit = f.add(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, t0 + t, speed);
    if (hit) return hit;
  }
  return null;
};

test('a snap while walking is a flick, whichever way it goes', () => {
  for (const [x, y] of [[1, 0], [-1, 0], [0, -1], [0, 1], [0.7, -0.7]] as const) {
    const d = swipe(makeFlick(), [0, -0.4], [x, y - 0.4], 60, 6);
    assert.ok(d && d.x * x + d.y * y > 0.98, `${x},${y}`);
  }
});

test('steering, even hard, is not a flick', () => {
  assert.equal(swipe(makeFlick(), [0, -1], [1, 0], 200, 25), null);
  assert.equal(swipe(makeFlick(), [-1, 0], [1, 0], 130, 25), null);
});

test('a real snap straight across still counts', () => {
  assert.ok(swipe(makeFlick(), [0, -1], [0, 1], 60, 20));
});

test('pushing off from a stop is not a flick', () => {
  assert.equal(swipe(makeFlick(), [0, 0], [0, -1], 50, 0), null);
});

test('a tap with a little wobble is not a flick', () => {
  assert.equal(swipe(makeFlick(), [0, 0], [0.2, 0.1], 20, 12), null);
});

test('a flick still counts after the thumb rested, since a resting thumb sends nothing', () => {
  const f = makeFlick();
  f.add(0, -1, 0, 0); // it stopped moving while you were still getting going
  assert.ok(f.add(0.8, -1, 900, 20));
});

test('down dives at a run and slides at a walk; the other ways always slide', () => {
  assert.equal(flickAct({ x: 0, y: 1 }, 20), 'dive');
  assert.equal(flickAct({ x: 0, y: 1 }, 8), 'slide');
  assert.equal(flickAct({ x: 1, y: 0 }, 25), 'slide');
  assert.equal(flickAct({ x: 0, y: -1 }, 25), 'slide');
});

test('up on the stick is the way you face, and right is your right', () => {
  const near = (a: { x: number; z: number }, x: number, z: number) => assert.ok(Math.hypot(a.x - x, a.z - z) < 1e-9);
  near(stickWorld({ x: 0, y: -1 }, 0), 0, -1);
  near(stickWorld({ x: 1, y: 0 }, 0), 1, 0);
  near(stickWorld({ x: 0, y: -1 }, Math.PI / 2), -1, 0);
  near(stickWorld({ x: 1, y: 0 }, Math.PI / 2), 0, -1);
});
