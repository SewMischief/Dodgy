import type { SightBlocker } from './sight.ts';

/**
 * A bunker's real 3D shape as sight and paint meet it: a stack of flat layers, each the cut through the shape at its middle
 * and as tall as the layer's top. So a Dorito blocks a lot down low and next to nothing at its tip, and everything that works
 * with a plain outline and height (sight.ts, shotSim2d.ts) works with the real shape too.
 * A layer counts as solid to the ground, so the open space under a lying wedge's lean still blocks.
 *
 * This file is pure math (no three.js) so it can be tested on its own. realBlockers.ts feeds it the app's 3D shapes.
 */
const LAYER = 0.5;
/** Outlines closer than this (ft) count as the same, so straight sides stay one layer. */
const SAME = 0.1;

const toEdge = (o: number[], x: number, y: number) => {
  let best = Infinity;
  for (let i = 0, n = o.length, j = n - 2; i < n; j = i, i += 2) {
    const dx = o[i] - o[j], dy = o[i + 1] - o[j + 1];
    const t = Math.max(0, Math.min(1, ((x - o[j]) * dx + (y - o[j + 1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - o[j] - dx * t, y - o[j + 1] - dy * t));
  }
  return best;
};
const holds = (o: number[], x: number, y: number) => {
  let hit = false;
  for (let i = 0, n = o.length, j = n - 2; i < n; j = i, i += 2)
    if (o[i + 1] > y !== o[j + 1] > y && x < ((o[j] - o[i]) * (y - o[i + 1])) / (o[j + 1] - o[i + 1]) + o[i]) hit = !hit;
  return hit;
};
const every = (o: number[], ok: (x: number, y: number) => boolean) => {
  for (let i = 0; i < o.length; i += 2) if (!ok(o[i], o[i + 1])) return false;
  return true;
};
const near = (a: number[], b: number[]) => every(a, (x, y) => toEdge(b, x, y) < SAME) && every(b, (x, y) => toEdge(a, x, y) < SAME);
const areaOf = (o: number[]) => {
  let a = 0;
  for (let i = 0, n = o.length, j = n - 2; i < n; j = i, i += 2) a += o[j] * o[i + 1] - o[i] * o[j + 1];
  return Math.abs(a) / 2;
};

/** The tightest outline with no dents around some points (x, y pairs). */
export function hull(p: number[]): number[] {
  const s: Array<[number, number]> = [];
  for (let i = 0; i < p.length; i += 2) s.push([p[i], p[i + 1]]);
  s.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: typeof s) => {
    const h: typeof s = [];
    for (const q of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 1e-9) break;
        h.pop();
      }
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(s), ...half(s.reverse())].flat();
}

/** Drops points that sit within `by` feet of the line between their neighbors that stay. */
function thin(o: number[], by: number): number[] {
  const n = o.length / 2;
  const keep = new Set<number>();
  const go = (a: number, b: number) => {
    let far = by, at = -1;
    for (let i = a + 1; i < b; i++) {
      const p = i % n, d = toEdge([o[a * 2], o[a * 2 + 1], o[(b % n) * 2], o[(b % n) * 2 + 1]], o[p * 2], o[p * 2 + 1]);
      if (d > far) [far, at] = [d, i];
    }
    if (at < 0) return;
    keep.add(at);
    go(a, at);
    go(at, b);
  };
  // Split at the point farthest from the first one, so both halves have real ends.
  let m = 0, best = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(o[i * 2] - o[0], o[i * 2 + 1] - o[1]);
    if (d > best) [best, m] = [d, i];
  }
  keep.add(0).add(m);
  go(0, m);
  go(m, n);
  return [...keep].sort((a, b) => a - b).flatMap((i) => [o[i * 2], o[i * 2 + 1]]);
}

/** The outlines where a level cut `h` feet up goes through the shape. `corner` names each corner, so shared ones match. */
function cut(pos: ArrayLike<number>, tris: number[], h: number): number[][] {
  const at = new Map<string, [number, number]>();
  const next = new Map<string, string[]>();
  for (let i = 0; i < tris.length; i += 3) {
    const ends: string[] = [];
    for (let k = 0; k < 3; k++) {
      const a = Math.min(tris[i + k], tris[i + ((k + 1) % 3)]), b = Math.max(tris[i + k], tris[i + ((k + 1) % 3)]);
      const ya = pos[a * 3 + 1], yb = pos[b * 3 + 1];
      if (ya > h === yb > h) continue;
      const key = `${a},${b}`, f = (h - ya) / (yb - ya);
      at.set(key, [pos[a * 3] + (pos[b * 3] - pos[a * 3]) * f, pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * f]);
      ends.push(key);
    }
    if (ends.length !== 2) continue;
    for (const [p, q] of [ends, [ends[1], ends[0]]]) next.set(p, [...(next.get(p) ?? []), q]);
  }
  const loops: number[][] = [];
  while (next.size) {
    const loop: number[] = [];
    let p: string | undefined = next.keys().next().value;
    while (p !== undefined) {
      loop.push(...at.get(p)!);
      const to: string[] = next.get(p)!;
      next.delete(p);
      p = to.find((q) => next.has(q));
    }
    if (loop.length >= 6) loops.push(loop);
  }
  return loops;
}

/** The layers of a shape (corners x, up, y in feet, three to a triangle through `index`), standing on the ground around (0, 0). */
export function layersOf(pos: ArrayLike<number>, index: ArrayLike<number> | null): SightBlocker[] {
  // Corners in the same place become one, so the cut's pieces join up.
  const first = new Map<string, number>();
  const tris: number[] = [];
  const count = index ? index.length : pos.length / 3;
  let H = 0;
  for (let i = 0; i < count; i++) {
    const v = index ? index[i] : i;
    const key = [0, 1, 2].map((k) => Math.round(pos[v * 3 + k] * 2000)).join();
    if (!first.has(key)) first.set(key, v);
    tris.push(first.get(key)!);
    H = Math.max(H, pos[v * 3 + 1]);
  }
  const n = Math.max(1, Math.ceil(H / LAYER));
  const out: SightBlocker[] = [];
  let below: SightBlocker[] = [];
  for (let k = 0; k < n; k++) {
    const height = (H * (k + 1)) / n;
    const here: SightBlocker[] = [];
    // A hair off the middle, so the cut never runs along a flat face.
    for (const raw of cut(pos, tris, (H * (k + 0.5)) / n + 1.3e-4)) {
      let outline = thin(raw, 0.06);
      if (outline.length < 6 || areaOf(outline) < 0.02) continue;
      const round = hull(outline);
      if (areaOf(round) < areaOf(outline) * 1.06) outline = round;
      const same = below.find((b) => near(outline, b.outline));
      if (same) {
        same.height = height;
        here.push(same);
        continue;
      }
      const on = below.find((b) => every(outline, (x, y) => holds(b.outline, x, y) || toEdge(b.outline, x, y) < SAME));
      const layer: SightBlocker = on ? { outline, height, on } : { outline, height };
      out.push(layer);
      here.push(layer);
    }
    below = here;
  }
  return out;
}
