// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bunkerAt, markTarget, nearestPlayer, runSpot, twoFingers, type PlacedOutline, type Spot } from './select.ts';

// Five players stacked in the start box, 3.3 ft apart, as at the start of a point.
const box: Spot[] = ['11', '19', 'MJ', '92', '33'].map((k, i) => ({ key: k, x: 148, y: 40 + i * 3.3, alive: true }));
const at = (k: string) => box.find((s) => s.key === k)!;

test('an X over #92 in a bunched start box puts #92 out, even when its first stroke started on MJ', () => {
  // The first stroke began on MJ and dragged MJ 2 ft before the X was finished.
  const dragged = box.map((s) => (s.key === 'MJ' ? { ...s, x: 146, y: 47 } : s));
  const t = markTarget([at('92').x, at('92').y], dragged, 5, { key: 'MJ', from: [at('MJ').x, at('MJ').y] });
  assert.equal(t?.key, '92');
});

test('a star over #19 gives #19 the penalty, not #11 where the star began', () => {
  assert.equal(markTarget([at('19').x + 0.3, at('19').y - 0.2], box, 5)?.key, '19');
});

test('players already out are never picked', () => {
  const out = box.map((s) => (s.key === '92' ? { ...s, alive: false } : s));
  assert.notEqual(nearestPlayer(at('92').x, at('92').y, out, 5)?.key, '92');
});

const can: PlacedOutline = { id: 'can', x: 50, y: 60, rot: 0, outline: { kind: 'circle', r: 1.5 } };
const brick: PlacedOutline = { id: 'brick', x: 75, y: 40, rot: 90, outline: { kind: 'poly', pts: [-5, -2, 5, -2, 5, 2, -5, 2] } };

test('a tap on a bunker, or just off its edge, finds it; a tap on open field does not', () => {
  assert.equal(bunkerAt(50.5, 60, [can, brick])?.id, 'can');
  assert.equal(bunkerAt(50, 62.2, [can, brick])?.id, 'can');
  // The brick is turned 90°: 4 ft across in x, 10 ft long in y.
  assert.equal(bunkerAt(75, 44, [can, brick])?.id, 'brick');
  assert.equal(bunkerAt(78.5, 40, [can, brick]), undefined);
  assert.equal(bunkerAt(100, 100, [can, brick]), undefined);
});

test('a player sent to a bunker stands just behind it, on the side they came from', () => {
  const [x, y] = runSpot(can, [20, 60]);
  assert.ok(Math.abs(y - 60) < 1e-6);
  assert.ok(x < 50 - 1.5 && x > 50 - 1.5 - 2, `x=${x}`);
  const [bx, by] = runSpot(brick, [60, 40]);
  // Turned 90°, the brick's left face is at x = 73.
  assert.ok(bx < 73 && bx > 71, `bx=${bx}`);
  assert.ok(Math.abs(by - 40) < 1e-6);
});

test('two fingers spreading on a player are a pinch, whichever one reports first', () => {
  assert.equal(twoFingers([100, 100], [90, 100], [200, 100], [200, 100]), undefined);
  assert.equal(twoFingers([100, 100], [90, 100], [200, 100], [212, 100]), 'pinch');
  assert.equal(twoFingers([100, 100], [100, 100], [200, 100], [170, 100]), 'pinch');
});

test('a run with a second finger resting, or following along, is shooting on the move', () => {
  assert.equal(twoFingers([100, 100], [130, 100], [300, 300], [302, 300]), 'run');
  assert.equal(twoFingers([100, 100], [130, 100], [100, 140], [128, 140]), 'run');
  // A short one is settled when the fingers lift; a still pair logs nothing.
  assert.equal(twoFingers([100, 100], [115, 100], [300, 300], [300, 300]), undefined);
  assert.equal(twoFingers([100, 100], [115, 100], [300, 300], [300, 300], true), 'run');
  assert.equal(twoFingers([100, 100], [103, 100], [300, 300], [300, 300], true), undefined);
});
