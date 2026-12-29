import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { between, hull, layersOf } from './blockShape.ts';
import { hiddenGround, seesPoint, type SightBlocker } from './sight.ts';

/** A bunker's own 3D file at its size in library.ts: length, height, width in feet. */
function shape(id: string, l: number, h: number, w: number) {
  const { q, position, index } = JSON.parse(readFileSync(new URL(`./shapes/${id}.json`, import.meta.url), 'utf8'));
  const pos = position.map((v: number, i: number) => (v * [l, h, w][i % 3]) / q);
  let low = Infinity;
  for (let i = 1; i < pos.length; i += 3) low = Math.min(low, pos[i]);
  for (let i = 1; i < pos.length; i += 3) pos[i] -= low;
  return { pos: pos as number[], index: index as number[], layers: layersOf(pos, index) };
}
const SHAPES = {
  Dorito: shape('dorito-full', 7.6, 7, 7),
  temple: shape('temple-full', 5.2, 61 / 12, 5.2),
  brick: shape('giant-brick-full', 124 / 12, 5.25, 6),
};

/** Whether the straight line between two points goes through the 3D shape itself. */
function through({ pos, index }: { pos: number[]; index: number[] }, a: number[], b: number[]): boolean {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => pos.slice(index[i + k] * 3, index[i + k] * 3 + 3));
    const e = q.map((v, k) => v - p[k]), f = r.map((v, k) => v - p[k]), h = cross(d, f), det = dot(e, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = a.map((v, k) => v - p[k]), u = dot(s, h) / det, c = cross(s, e), v = dot(d, c) / det, t = dot(f, c) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && t > 0 && t < 1) return true;
  }
  return false;
}
const random = (seed: number) => (a: number, b: number) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
const inside = (o: number[], x: number, y: number) => {
  let hit = false;
  for (let i = 0, n = o.length, j = n - 2; i < n; j = i, i += 2)
    if (o[i + 1] > y !== o[j + 1] > y && x < ((o[j] - o[i]) * (y - o[i + 1])) / (o[j + 1] - o[i + 1]) + o[i]) hit = !hit;
  return hit;
};
const open = (w: { x: number; y: number }) => ({ ...w, dir: (Math.atan2(-w.y, -w.x) * 180) / Math.PI, width: 170 });

for (const [name, s] of Object.entries(SHAPES)) {
  test(`${name}: the slices block the same lines as the 3D shape`, () => {
    const rnd = random(5);
    let same = 0, all = 0;
    for (let k = 0; k < 1500; k++) {
      const a = rnd(0, 2 * Math.PI), b = a + Math.PI + rnd(-0.25, 0.25), far = rnd(12, 60), back = rnd(7, 25);
      const eye = rnd(1, 6), up = rnd(0.5, 6);
      const w = open({ x: Math.cos(a) * far, y: Math.sin(a) * far }), p = [Math.cos(b) * back, Math.sin(b) * back];
      all++;
      if (seesPoint(w, eye, s.layers, p[0], p[1], up) !== through(s, [w.x, eye, w.y], [p[0], up, p[1]])) same++;
    }
    assert.ok(same / all > 0.98, `${((same / all) * 100).toFixed(1)}% the same`);
  });

  test(`${name}: the painted ground agrees with the markers`, () => {
    const rnd = random(9);
    for (let k = 0; k < 1500; k++) {
      const a = rnd(0, 2 * Math.PI), w = open({ x: Math.cos(a) * rnd(12, 60), y: Math.sin(a) * rnd(12, 60) });
      const eye = rnd(1, 6), up = rnd(0.5, 6), px = rnd(-30, 30), py = rnd(-30, 30);
      // On the bunker's own ground the two are allowed to differ: nobody stands there.
      if (Math.hypot(px, py) < 7 || Math.hypot(w.x, w.y) < 10) continue;
      if (!seesPoint(w, eye, [], px, py, up)) continue;
      // Skip spots within an inch of the edge.
      const hid = (x: number, y: number) => hiddenGround(w, eye, s.layers, undefined, up).some((o) => inside(o, x, y));
      const h = hid(px, py);
      if ([[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([x, y]) => hid(px + x, py + y) !== h)) continue;
      assert.equal(!h, seesPoint(w, eye, s.layers, px, py, up), `spot ${k}`);
    }
  });
}

for (const [name, s] of Object.entries(SHAPES))
  test(`${name}: the ground a prone, kneeling, or standing opp can't see is painted hidden`, () => {
    const rnd = random(3);
    let hidden = 0;
    for (const eye of [1, 3, 5.5])
      for (let k = 0; k < 1500; k++) {
        const a = rnd(0, 2 * Math.PI), far = rnd(10, 60), b = a + Math.PI + rnd(-0.4, 0.4), back = rnd(7, 25);
        const w = open({ x: Math.cos(a) * far, y: Math.sin(a) * far }), px = Math.cos(b) * back, py = Math.sin(b) * back;
        const hid = (x: number, y: number) => hiddenGround(w, eye, s.layers).some((o) => inside(o, x, y));
        const h = hid(px, py);
        // Skip spots within two inches of the edge.
        if ([[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([x, y]) => hid(px + x, py + y) !== h)) continue;
        assert.equal(!h, seesPoint(w, eye, s.layers, px, py, 0), `eye ${eye}, spot ${k}`);
        if (h) hidden++;
      }
    assert.ok(hidden > 100, `${hidden} hidden spots checked`);
  });

test('A Dorito blocks less the higher you look, and nothing beside its tip', () => {
  const wide = (h: number) => {
    const l = SHAPES.Dorito.layers.find((b) => b.height >= h)!, y = between(l.outline, l.top!, (h - l.from!) / (l.height - l.from!)).filter((_, i) => i % 2);
    return Math.max(...y) - Math.min(...y);
  };
  assert.ok(wide(1) > 5.5 && wide(3) < 4.8 && wide(6) < 1.3, [1, 3, 6].map(wide).join());
  const w = open({ x: 0, y: -50 });
  // Eyes 5.5 ft up, looking at a head 5.5 ft up right behind it, 2 ft to the side of the tip: over the shoulder of it.
  assert.equal(seesPoint(w, 5.5, SHAPES.Dorito.layers, 5, 12, 5.5), true);
});

test('Straight sides stay one piece', () => {
  const box = [[0, 0], [4, 0], [4, 3], [0, 3]];
  const pos: number[] = [], index: number[] = [];
  for (const y of [0, 6]) for (const [x, z] of box) pos.push(x, y, z);
  for (let i = 0; i < 4; i++) index.push(i, (i + 1) % 4, i + 4, (i + 1) % 4, ((i + 1) % 4) + 4, i + 4);
  const l: SightBlocker[] = layersOf(pos, index);
  assert.equal(l.length, 1);
  assert.equal(l[0].height, 6);
  assert.equal(l[0].outline.length, 8);
  assert.equal(l[0].top!.length, 8);
});

test('Halfway up a slice is halfway between its two outlines', () => {
  const box = hull([0, 0, 4, 0, 4, 4, 0, 4]), tri = hull([1, 1, 3, 1, 2, 3]);
  const mid = between(box, tri, 0.5), all: number[] = [];
  for (let i = 0; i < box.length; i += 2) for (let j = 0; j < tri.length; j += 2) all.push((box[i] + tri[j]) / 2, (box[i + 1] + tri[j + 1]) / 2);
  assert.deepEqual(hull(mid), hull(all));
});

test('A hull drops the dents and the points inside', () => {
  assert.equal(hull([0, 0, 4, 0, 2, 1, 4, 4, 0, 4, 2, 0]).length, 8);
});
