import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edgeLines, EdgeWall } from './edgeWall.ts';

const disc = (cx: number, cy: number, r: number) => (i: number, j: number) => r - Math.hypot(i - cx, j - cy);

test('the wall is one closed line right on the edge of danger', () => {
  const lines = edgeLines(60, 50, disc(30, 25, 12));
  assert.equal(lines.length, 1);
  const [l] = lines;
  assert.deepEqual(l[0], l[l.length - 1]);
  for (const [x, y] of l) assert.ok(Math.abs(Math.hypot(x - 30, y - 25) - 12) < 0.1);
});

test('danger is always on the same side, also around a safe hole', () => {
  for (const [at, sign] of [[disc(30, 25, 12), 1], [(i: number, j: number) => -disc(30, 25, 12)(i, j), -1]] as const) {
    const [l] = edgeLines(60, 50, at);
    let area = 0;
    for (let i = 1; i < l.length; i++) area += l[i - 1][0] * l[i][1] - l[i][0] * l[i - 1][1];
    assert.equal(Math.sign(area), Math.sign(edgeLines(60, 50, disc(30, 25, 12))[0].reduce((s, p, i, a) => (i ? s + a[i - 1][0] * p[1] - p[0] * a[i - 1][1] : 0), 0)) * sign);
  }
});

test('an edge that leaves the field stays open, and specks are left out', () => {
  assert.equal(edgeLines(60, 50, (i) => i - 20.5).length, 1);
  assert.equal(edgeLines(60, 50, disc(30, 25, 0.8)).length, 0);
  assert.equal(edgeLines(60, 50, () => 1).length, 0);
});

test('the stripes stay put when the ground changes somewhere else', () => {
  const w = new EdgeWall(), me = { x: 21, y: 12.5 };
  const nearMe = () => {
    const a = (w.group.children[1] as unknown as { geometry: { attributes: { spot: { array: Float32Array } } } }).geometry.attributes.spot.array;
    let best = 9e9, s = 0;
    for (let i = 0; i < a.length; i += 8) {
      const d = Math.hypot(a[i] - me.x, a[i + 1] - me.y);
      if (d < best) [best, s] = [d, a[i + 2]];
    }
    return s;
  };
  w.build(60, 50, disc(30, 25, 12), 0.5, me);
  const was = nearMe();
  // A bump on the far side makes the line start elsewhere and run longer.
  w.build(60, 50, (i, j) => Math.max(disc(30, 25, 12)(i, j), disc(18, 14, 8)(i, j)), 0.5, me);
  assert.ok(Math.abs(nearMe() - was) < 1.1, `${was} to ${nearMe()}`);
  w.dispose();
});
