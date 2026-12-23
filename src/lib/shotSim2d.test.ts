import test from 'node:test';
import assert from 'node:assert/strict';
import { firstShot, hits2d, pathFrom } from './shotSim2d.ts';
import { readSim } from './shotSimStore.ts';
import type { ShotSim } from '../physics/shotSim.ts';

const at: ShotSim = { x: 10, y: 10, height: 4, tx: 40, ty: 10, th: 4, spread: 1 };
const box = { outline: [20, 5, 24, 5, 24, 15, 20, 15], height: 5 };

test('from above, a shot stops at a bunker taller than it and clears a shorter one', () => {
  const end = (h: number, dir = 0) => pathFrom([[0, 4, 0], [15, 4, 0], [30, 4, 0]], at, dir, [{ ...box, height: h }]).slice(-2);
  assert.deepEqual(end(5), [20, 10]);
  assert.deepEqual(end(3), [40, 10]);
  assert.ok(end(5, 90)[1] > 39);
});

test('it stops where it lands', () => {
  assert.deepEqual(pathFrom([[0, 4, 0], [10, -4, 0]], at, 0, []).slice(-2), [15, 10]);
});

test('a saved shot that makes no sense is ignored', () => {
  assert.equal(readSim('{"x":1}'), null);
  assert.equal(readSim('nope'), null);
  assert.deepEqual(readSim(JSON.stringify(at)), at);
});

test('a new shot starts on the clear line closest to the middle, not inside a bunker', () => {
  assert.equal(firstShot(4, []).y, 60);
  const home = { outline: [8, 57, 14, 57, 14, 63, 8, 63], height: 5 };
  assert.equal(firstShot(4, [home]).y, 56);
});

test('from above, balls hit in the open, none get through a wall, and a low bunker lets them over', () => {
  const wall = (height: number) => [{ outline: [20, 0, 24, 0, 24, 20, 20, 20], height }];
  assert.ok(hits2d(at, 2, []).hit > 55);
  assert.deepEqual(hits2d(at, 2, wall(8)), { hit: 0, of: 60 });
  assert.ok(hits2d(at, 2, wall(2)).hit > 55);
});
