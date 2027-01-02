// Swells the middle of a bunker's big sides, so it reaches Goldy's measured size only at its fattest spot
// (Dec 22) while its edges and corners stay where the 3D file has them.
//
//   node scripts/belly.mjs            # redo all of them, from the shapes as imported
//
// Reads the shape as stl-import.mjs wrote it (from git, at SOURCE, so running it twice never swells twice)
// and writes src/lib/shapes/<id>.json. Sizes are feet: `body` is the shape as imported, `to` its fattest spot
// (length, height, width). library.ts holds the same numbers (`belly` = to - body).
// `rise` makes a bunker taller in its straight part only: the extra height goes in between those two heights, and
// everything above moves up unchanged, so the wedge's slant keeps its shape (Goldy, Dec 22). outlines.json follows.
// `longer` does the same front to back: the extra length goes in between those two spots, measured from the middle, so
// only the box behind the mini wedge's slant gets longer (Goldy, Jan 1).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = 'd7936eb'; // the last commit before the swell
const JOBS = {
  'giant-wedge-full': { body: [5.6, 7.7, 4.6], to: [5.6, 95 / 12, 6], rise: [1, 3.9] },
  'mini-wedge-full': { body: [3.5, 6, 3], to: [4.5, 6, 4], longer: [0.16, 1.31] },
  'giant-brick-full': { body: [10, 5.2, 5.5], to: [124 / 12, 5.2, 6] },
  'mini-wall-full': { body: [7.9, 5, 2.7], to: [7.9, 5, 3] },
};
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The long straight sides of a set of points' rubber-band outline, as [nx, ny, c]: inside is nx x + ny y < c. */
function sides(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  const hull = [...half(p), ...half(p.reverse())];
  // Group edges that face nearly the same way (24 directions), and keep the groups that are really a side.
  const groups = new Map();
  let around = 0;
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
    const k = Math.round(Math.atan2(n[1], n[0]) / (Math.PI / 12) + 24) % 24;
    const g = groups.get(k) ?? { len: 0, n: [0, 0] };
    groups.set(k, { len: g.len + len, n: [g.n[0] + n[0] * len, g.n[1] + n[1] * len] });
    around += len;
  });
  return [...groups.values()].filter((g) => g.len > around * 0.07).map(({ n }) => {
    const l = Math.hypot(...n);
    const u = [n[0] / l, n[1] / l];
    return [...u, Math.max(...hull.map((q) => q[0] * u[0] + q[1] * u[1]))];
  });
}

/** Pushes the two sides facing along `axis` out by `extra` ft in all: most in the middle, nothing at the edges. */
function swell(P, axis, extra) {
  const [u, v] = [0, 1, 2].filter((k) => k !== axis);
  const edges = sides(P.map((p) => [p[u], p[v]]));
  const half = Math.max(...P.map((p) => Math.abs(p[axis])));
  const reach = Math.min(...[u, v].map((k) => Math.max(...P.map((p) => p[k])) - Math.min(...P.map((p) => p[k])))) / 2;
  const dome = (p) => edges.reduce((m, [a, b, c]) => m * (1 - Math.exp(-Math.max(0, c - a * p[u] - b * p[v]) / (reach * 0.45))), 1);
  const lift = P.map((p) => dome(p) * Math.min(1, Math.abs(p[axis]) / (half * 0.7)));
  // Each side is pushed until its own fattest spot reaches the full size.
  for (const sign of [-1, 1]) {
    const on = P.map((p, i) => i).filter((i) => Math.sign(P[i][axis]) === sign);
    const at = (k) => Math.max(...on.map((i) => Math.abs(P[i][axis]) + k * lift[i]));
    const goal = at(0) + extra / 2;
    let lo = 0, hi = 10 * extra;
    for (let s = 0; s < 50; s++) at((lo + hi) / 2) < goal ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
    for (const i of on) P[i][axis] += sign * lo * lift[i];
  }
}

const atSource = (file) => JSON.parse(execFileSync('git', ['show', `${SOURCE}:${file}`], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }));
const outlineFile = 'src/lib/shapes/outlines.json';
const outlines = JSON.parse(readFileSync(resolve(root, outlineFile), 'utf8'));

for (const [id, { body, to, rise, longer }] of Object.entries(JOBS)) {
  const file = `src/lib/shapes/${id}.json`;
  const shape = atSource(file);
  const q = shape.q;
  const P = [];
  for (let i = 0; i < shape.position.length; i += 3) P.push([0, 1, 2].map((k) => (shape.position[i + k] / q) * body[k]));
  for (const axis of longer ? [2] : [0, 2]) if (to[axis] > body[axis]) swell(P, axis, to[axis] - body[axis]);
  if (rise) {
    const lift = (y) => {
      const u = Math.min(1, Math.max(0, (y - rise[0]) / (rise[1] - rise[0])));
      return y + (to[1] - body[1]) * u * u * (3 - 2 * u);
    };
    for (const p of P) p[1] = lift(p[1]);
    // The outlines' heights are around the middle, in a box 1 tall.
    const h = (v) => Math.round((lift((v + 0.5) * body[1]) / to[1] - 0.5) * 1000) / 1000;
    const { side, end } = atSource(outlineFile)[id];
    outlines[id].side = side.map((v, i) => (i % 2 ? h(v) : v));
    outlines[id].end = end.map((v, i) => (i % 2 ? v : h(v)));
  }
  if (longer) {
    const more = to[0] - body[0];
    const out = (x) => {
      const u = Math.min(1, Math.max(0, (x - longer[0]) / (longer[1] - longer[0])));
      return x + more * u * u * (3 - 2 * u) - more / 2;
    };
    for (const p of P) p[0] = out(p[0]);
    // These outlines run along the length, in a box 1 long.
    const src = atSource(outlineFile)[id];
    for (const key of ['outline', 'top', 'peak', 'side']) outlines[id][key] = src[key].map((v, i) => (i % 2 ? v : Math.round((out(v * body[0]) / to[0]) * 1000) / 1000));
  }
  shape.position = P.flatMap((p) => p.map((v, k) => Math.round((v / to[k]) * q)));
  writeFileSync(resolve(root, file), JSON.stringify(shape));
  console.log(`${id}: ${body.map((v) => v.toFixed(2)).join(' x ')} ft swells to ${to.map((v) => v.toFixed(2)).join(' x ')} ft`);
}
writeFileSync(resolve(root, outlineFile), JSON.stringify(outlines) + '\n');
