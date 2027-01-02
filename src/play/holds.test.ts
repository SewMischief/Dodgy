import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellAt, H, type Held, middle, N, setUp, shotAt, together, W, wayFrom, waysIn, worth } from './holds.ts';

const goal = cellAt(3, 60), from = Array.from({ length: H }, (_, y) => y * W + 17);
// a wall across the field at 50 ft with two ways through, at the top and at the bottom
const block = new Uint8Array(N);
for (let y = 0; y < H; y++) if (y !== 3 && y !== 20) block[y * W + 10] = 1;
const gap = (y: number, b: object, x = 20): Held & { x: number; y: number; b: object } => {
  const sees = new Float32Array(N);
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) sees[(y + dy) * W + 10 + dx] = 1;
  return { x, y: y * 5, b, risk: 0, sees };
};

test('the cheapest way in goes around a gap that is being shot', () => {
  const start = cellAt(85, 20), next = new Int32Array(N).fill(-1);
  const through = (held: Held[]) => {
    waysIn(goal, block, together(held), next);
    return wayFrom(start, goal, next).map(middle).find(([x]) => x < 55)![1];
  };
  assert.ok(through([]) < 30, 'straight through the near gap');
  assert.ok(through([gap(3, {})]) > 90, 'and the long way around when that one is held');
});

test('a team takes a different gap each, and never two spots at one bunker', () => {
  const one = {}, spots = [gap(3, one), gap(3, one, 30), gap(20, {}), gap(3, {}, 40)];
  const job = setUp(spots, 2, 1, goal, block, from);
  let r = job.next();
  while (!r.done) r = job.next();
  assert.deepEqual(r.value.map((s) => s.y).sort((a, b) => a - b), [15, 100]);
  const all = worth(waysIn(goal, block, together(r.value)), from, r.value), none = worth(waysIn(goal, block, together([])), from, []);
  assert.ok(all > none);
});

test('with a limit on a side, the next best spot somewhere else is held instead', () => {
  const spots = [gap(3, {}), gap(3, {}, 40), gap(20, {}), gap(20, {}, 40), gap(12, {}, 60)], held = (crowds?: (s: { y: number }, L: readonly { y: number }[]) => boolean) => {
    const job = setUp(spots, 3, 1, goal, block, from, crowds);
    let r = job.next();
    while (!r.done) r = job.next();
    return r.value.map((s) => s.y).sort((a, b) => a - b);
  };
  assert.ok(!held().includes(60), 'without it, the gaps come first');
  assert.deepEqual(held((s, L) => L.some((q) => q.y === s.y)), [15, 60, 100]);
});

test('a spot more bunkers can shoot is worth less, and far shots are worse', () => {
  const s = gap(3, {}), cost = waysIn(goal, block, together([s]));
  assert.ok(worth(cost, from, [{ ...s, risk: 5 }]) < worth(cost, from, [s]));
  assert.ok(shotAt(20) > shotAt(60) && shotAt(60) > shotAt(100) && shotAt(150) > 0);
});
