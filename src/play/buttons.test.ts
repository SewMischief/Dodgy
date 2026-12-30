import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findRoom, fromPlace, gap, loadButtons, mirrored, noChanges, roomFor, saveButtons, toPlace, type Spot } from './buttons.ts';

const at = (x: number, y: number, w = 62): Spot => ({ x, y, w, h: w, round: true });

test('places and removed buttons are kept, and anything broken is left out', () => {
  let kept = '';
  const store = { getItem: () => kept, setItem: (_: string, v: string) => void (kept = v) };
  assert.deepEqual(loadButtons(true, store), noChanges(true));
  const mine = { gone: { bD: true, bL: false }, up: { bZ: [0.5, 0.25] as [number, number] }, side: {}, swap: false };
  saveButtons(mine, store);
  assert.deepEqual(loadButtons(true, store), mine);
  kept = '{"gone":{"bL":true,"bZ":1},"up":{"bZ":[2,0],"bP":["a",0],"bF":[0,1]},"side":7}';
  assert.deepEqual(loadButtons(false, store), { gone: { bL: true }, up: { bF: [0, 1] }, side: {}, swap: false });
  kept = '{nope';
  assert.deepEqual(loadButtons(false, store), noChanges(false));
});

test('a place stays on the screen on another size', () => {
  const s = at(800, 380);
  const p = toPlace(s.x, s.y, roomFor(s, 844, 390));
  const [x, y] = fromPlace(p, roomFor(s, 568, 320));
  assert.ok(x + 31 <= 568 && y + 31 <= 320 && x > 400);
});

test('a button dropped on another one goes to the closest free spot', () => {
  const room = roomFor(at(0, 0), 844, 390);
  const taken = [at(400, 200, 100), at(480, 200)];
  const [x, y] = findRoom(at(410, 200), taken, room);
  assert.ok(taken.every((t) => gap(at(x, y), t) > 0));
  assert.ok(Math.hypot(x - 410, y - 200) < 110);
  assert.deepEqual(findRoom(at(700, 100), taken, room), [700, 100]);
});

test('a round button beside a box, and two boxes', () => {
  const box: Spot = { x: 100, y: 100, w: 100, h: 40, round: false };
  assert.equal(gap(at(181, 100), box), 0);
  assert.equal(gap({ ...box, x: 210 }, box), 10);
});

test('swapping thumbs moves only what thumbs use', () => {
  assert.deepEqual(mirrored({ bZ: [0.25, 0.5], mini: [1, 0] }, ['bZ']), { bZ: [0.75, 0.5], mini: [1, 0] });
});
