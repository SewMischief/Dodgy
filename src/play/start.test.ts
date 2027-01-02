import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hormesis2023 } from '../lib/duelLayouts.ts';
import { across, boxAt, countAt, fit, fromBox, fromOldRow, inOrder, setBoxes, spotAt, spotHere, spotsFor, STANCES, upField } from './start.ts';

test('two quiet seconds, then 3, 2, 1, a second each, and go at 5', () => {
  assert.deepEqual([0, 1.99, 2, 2.99, 3, 4, 4.99, 5, 6].map(countAt), [4, 4, 3, 3, 2, 1, 1, 0, 0]);
});

test('five spots in order across the field on both boxes, far enough apart for a body each', () => {
  for (const side of [0, 1]) {
    const all = [0, 1, 2, 3, 4].map((s) => spotAt(side, s));
    all.forEach((p, i) => {
      assert.equal(spotHere(side, ...p), i);
      for (const q of all.slice(i + 1)) assert.ok(q[1] > p[1] && Math.hypot(q[0] - p[0], q[1] - p[1]) > 2.7);
    });
  }
  assert.deepEqual([1, 3, 5].map((n) => spotsFor(n)), [[2], [1, 2, 3], [0, 1, 2, 3, 4]]);
});

test('the ends face out, 2 and 4 face 45 degrees out, and 3 faces downfield', () => {
  assert.deepEqual(STANCES.map((s) => Math.round((s.turn * 180) / Math.PI)), [-85, -45, 0, 45, 85]);
});

test('plays saved with the old row get the new spots, and anyone put somewhere else stays', () => {
  assert.deepEqual(fromOldRow(0, [4, 56.2]), spotAt(0, 0));
  assert.deepEqual(fromOldRow(1, [146, 61.9]), spotAt(1, 3));
  assert.deepEqual(fromOldRow(0, [4, 57]), [4, 57]);
  assert.deepEqual(fromOldRow(0, [4, 67.6]), [4, 67.6]);
});

test('runs in order across the field, each from its own spot', () => {
  assert.deepEqual(inOrder([0.4, -1, 0], [3, 0, 2], (a) => a), [[-1, 0], [0, 2], [0.4, 3]]);
});

test('on a layout with its own start boxes, everyone starts at them, and a normal layout after it is back at the ends', () => {
  const ends = [0, 1].map((side) => [0, 1, 2, 3, 4].map((s) => spotAt(side, s)));
  setBoxes(hormesis2023());
  for (const side of [0, 1])
    for (let s = 0; s < 5; s++) {
      const [x, y] = spotAt(side, s);
      assert.ok(Math.abs(x - ends[side][s][0] - (side ? -35 : 35)) < 1e-9 && y === ends[side][s][1]);
      assert.equal(spotHere(side, x, y), s);
    }
  assert.deepEqual([boxAt(0, 0)[0], boxAt(1, 0)[0], fromBox(0, 45), fromBox(1, 105)].map((v) => Math.round(v * 1e6) / 1e6), [35, 115, 10, 10]);
  // the far end of a normal layout is the far box here, and its middle is the middle
  assert.ok(Math.abs(fit(75, 60)[0] - 75) < 1e-9 && Math.abs(upField(1, 75) - 75) < 1e-9);
  assert.ok(Math.abs(across(fit(20, 98)[1]) - 98) < 1e-9 && Math.abs(upField(0, fit(20, 98)[0]) - 20) < 1e-9);
  assert.deepEqual(fromOldRow(0, [4, 56.2]), ends[0][0]);
  setBoxes({});
  assert.deepEqual([0, 1].map((side) => [0, 1, 2, 3, 4].map((s) => spotAt(side, s))), ends);
  assert.deepEqual([fit(48, 98), boxAt(0), boxAt(1), upField(1, 146), across(98)], [[48, 98], [4, 60], [146, 60], 4, 98]);
});
