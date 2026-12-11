// Turns a 3D-printer STL file of a bunker into a small shape file the app can load.
//
//   node scripts/stl-import.mjs <file.stl> <bunker id> [--front=+x] [--tris=1600] [--error=0.0025] [--turn=0] [--outline=hull] [--out=dir]
//
// --front says which way in the STL file is the bunker's "front" (the tall end of a wedge,
//   the tip of a Dorito). It becomes the bunker's +x, the same way the app already draws it.
//   One of +x, -x, +y, -y. The file's +z is always up (how printers lay files out).
// --tris is the most triangles to keep, so the iPad stays fast. Plain shapes keep fewer (see --error).
// --out writes the shape files to another folder (for trying settings without touching the app).
// --turn first spins the file this many degrees (counterclockwise seen from above), for a file
//   whose bunker sits at a slant (the snake beam sits about 12 degrees off).
// --outline=silhouette traces the real outline seen from above (the clover's plus shape) instead
//   of the default rubber-band outline, which fills in any notches.
//
// Writes src/lib/shapes/<bunker id>.json (the 3D shape) and adds the bunker to
// src/lib/shapes/outlines.json. The shape is squeezed into a 1 x 1 x 1 box (the app
// stretches it to the bunker's length, width and height), the outline seen from above for the
// 2D editor, and the file's own proportions so the library can start at the right sizes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';

const args = process.argv.slice(2);
const opts = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const [file, id] = args.filter((a) => !a.startsWith('--'));
if (!file || !id || !/^[a-z0-9-]+$/.test(id)) {
  console.error('Usage: node scripts/stl-import.mjs <file.stl> <bunker id> [--front=+x] [--tris=2000]');
  process.exit(1);
}
const front = opts.front || '+x';
const targetTris = Number(opts.tris || 1600);
const turnDeg = Number(opts.turn || 0);
const outlineMode = opts.outline || 'hull';
// --error is the most the 3D shape may drift from the file, as a share of its size (0.25% = about
//   a third of an inch on a 10' bunker). A plain
//   shape (a wedge, a box) needs far fewer triangles than --tris to stay within it, so it gets fewer.
const maxError = Number(opts.error ?? 0.0025);
if (outlineMode !== 'hull' && outlineMode !== 'silhouette') throw new Error('--outline must be hull or silhouette');

// ---- Read the STL (binary or text) ----
function readStl(buf) {
  const n = buf.readUInt32LE(80);
  const tris = [];
  if (84 + n * 50 === buf.length) {
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k++) tris.push(buf.readFloatLE(o + k * 4));
    }
  } else {
    const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
    let m;
    const s = buf.toString('utf8');
    while ((m = re.exec(s))) tris.push(+m[1], +m[2], +m[3]);
  }
  return tris;
}

const raw = readStl(readFileSync(file));
console.log(`${file}: ${raw.length / 9} triangles`);
if (turnDeg) {
  const a = (turnDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let i = 0; i < raw.length; i += 3) {
    const [x, y] = [raw[i], raw[i + 1]];
    raw[i] = x * c - y * s;
    raw[i + 1] = x * s + y * c;
  }
}

// ---- Turn so the front is +x and up is +y (the app's frame), as a rotation, never a mirror ----
const F = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] }[front];
if (!F) throw new Error('--front must be +x, -x, +y or -y');
// app x = front, app y = file z, app z = front x up = (F.y, -F.x) in the file's xy plane.
const turned = new Float64Array(raw.length);
for (let i = 0; i < raw.length; i += 3) {
  const [x, y, z] = [raw[i], raw[i + 1], raw[i + 2]];
  turned[i] = x * F[0] + y * F[1];
  turned[i + 1] = z;
  turned[i + 2] = x * F[1] - y * F[0];
}

// ---- Weld shared corners ----
let min = [Infinity, Infinity, Infinity];
let max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < turned.length; i += 3) for (let k = 0; k < 3; k++) {
  min[k] = Math.min(min[k], turned[i + k]);
  max[k] = Math.max(max[k], turned[i + k]);
}
const size = max.map((v, k) => v - min[k]);
const tol = Math.max(...size) * 1e-5;
const map = new Map();
const pos = [];
const idx = [];
for (let i = 0; i < turned.length; i += 3) {
  const key = [0, 1, 2].map((k) => Math.round(turned[i + k] / tol)).join(',');
  let v = map.get(key);
  if (v === undefined) {
    v = pos.length / 3;
    map.set(key, v);
    pos.push(turned[i], turned[i + 1], turned[i + 2]);
  }
  idx.push(v);
}
// Drop triangles that welded flat.
const clean = [];
for (let i = 0; i < idx.length; i += 3) {
  const [a, b, c] = idx.slice(i, i + 3);
  if (a !== b && b !== c && a !== c) clean.push(a, b, c);
}

// ---- Slim it down ----
await MeshoptSimplifier.ready;
const positions = new Float32Array(pos);
// Keep slimming while the shape stays within --error of the file, but never keep more than --tris.
let [slim, err] = MeshoptSimplifier.simplify(new Uint32Array(clean), positions, 3, 3, maxError, []);
if (slim.length > targetTris * 3) [slim, err] = MeshoptSimplifier.simplify(new Uint32Array(clean), positions, 3, Math.min(clean.length, targetTris * 3), 1, []);
// Keep only the corners the triangles use, numbered in the order they're first used.
function compact(list) {
  const used = new Map();
  const p = [];
  const ix = [];
  for (const v of list) {
    let u = used.get(v);
    if (u === undefined) {
      u = p.length / 3;
      used.set(v, u);
      p.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    }
    ix.push(u);
  }
  return [p, ix];
}
const [shapePos, shapeIdx] = compact(slim);
console.log(`kept ${shapeIdx.length / 3} triangles (shape error ${(err * 100).toFixed(2)}% of its size)`);
// The 2D outline, middle, top, and peak come from the --tris version (as they always have), so a
// leaner 3D shape never moves a bunker's outline or middle in saved layouts.
const [outPos] = compact(MeshoptSimplifier.simplify(new Uint32Array(clean), positions, 3, Math.min(clean.length, targetTris * 3), 0.01, [])[0]);

// ---- Outline from above (convex hull of the shape, in the app's x and z) ----
function hull(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const p of pts) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up = [];
  for (const p of pts.reverse()) {
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// The real outline seen from above: paint every triangle onto a fine grid, then walk its edge.
function silhouette(P, I, n = 200) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) {
    x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]);
    z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]);
  }
  const cell = Math.max(x1 - x0, z1 - z0) / n;
  const W = Math.ceil((x1 - x0) / cell) + 3;
  const H = Math.ceil((z1 - z0) / cell) + 3;
  const grid = new Uint8Array(W * H);
  const gx = (x) => (x - x0) / cell + 1;
  const gz = (z) => (z - z0) / cell + 1;
  for (let t = 0; t < I.length; t += 3) {
    const v = [0, 1, 2].map((k) => [gx(P[I[t + k] * 3]), gz(P[I[t + k] * 3 + 2])]);
    const area = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * (v[1][1] - v[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let j = Math.floor(Math.min(...v.map((q) => q[1]))); j <= Math.ceil(Math.max(...v.map((q) => q[1]))); j++)
      for (let i = Math.floor(Math.min(...v.map((q) => q[0]))); i <= Math.ceil(Math.max(...v.map((q) => q[0]))); i++) {
        const px = i + 0.5, pz = j + 0.5;
        let inside = true;
        for (let k = 0; k < 3 && inside; k++) {
          const [a, b] = [v[k], v[(k + 1) % 3]];
          const e = ((b[0] - a[0]) * (pz - a[1]) - (b[1] - a[1]) * (px - a[0])) * Math.sign(area);
          if (e < -0.75) inside = false; // a little slack so thin slivers still paint
        }
        if (inside && i >= 0 && j >= 0 && i < W && j < H) grid[j * W + i] = 1;
      }
  }
  // Walk the edge of the painted area (Moore neighbour tracing), starting at its lowest-left cell.
  let start = grid.findIndex((g) => g);
  const on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && grid[j * W + i] === 1;
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  let [ci, cj] = [start % W, Math.floor(start / W)];
  const [si, sj] = [ci, cj];
  let d = 6;
  const path = [];
  for (let guard = 0; guard < W * H * 4; guard++) {
    path.push([ci, cj]);
    let moved = false;
    for (let k = 0; k < 8; k++) {
      const nd = (d + 6 + k) % 8;
      const [ni, nj] = [ci + dirs[nd][0], cj + dirs[nd][1]];
      if (on(ni, nj)) { [ci, cj, d] = [ni, nj, nd]; moved = true; break; }
    }
    if (!moved || (ci === si && cj === sj)) break;
  }
  // Drop the stair steps (Douglas-Peucker), keeping corners within a cell and a half.
  const dp = (pts, tol) => {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    let far = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const dist = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
      if (dist > far) { far = dist; at = i; }
    }
    if (far <= tol) return [a, b];
    return dp(pts.slice(0, at + 1), tol).slice(0, -1).concat(dp(pts.slice(at), tol));
  };
  const half = Math.floor(path.length / 2);
  const simple = dp(path.slice(0, half + 1), 1.5).slice(0, -1).concat(dp(path.slice(half).concat([path[0]]), 1.5).slice(0, -1));
  // Back to file units (cell centres).
  return simple.map(([i, j]) => [x0 + (i - 0.5) * cell, z0 + (j - 0.5) * cell]);
}

const xz = [];
for (let i = 0; i < outPos.length; i += 3) xz.push([outPos[i], outPos[i + 2]]);
let outline = outlineMode === 'silhouette' ? silhouette(pos, clean) : hull(xz);
// Thin it to points at least 2% of the size apart, so the 2D outline stays light.
const step = Math.max(size[0], size[2]) * 0.02;
outline = outline.filter((p, i) => i === 0 || Math.hypot(p[0] - outline[i - 1][0], p[1] - outline[i - 1][1]) > step);

// Middle = the middle of the outline's area (like the Dorito's middle point in the app).
let A = 0, cx = 0, cz = 0;
for (let i = 0; i < outline.length; i++) {
  const [x0, z0] = outline[i];
  const [x1, z1] = outline[(i + 1) % outline.length];
  const c = x0 * z1 - x1 * z0;
  A += c;
  cx += (x0 + x1) * c;
  cz += (z0 + z1) * c;
}
cx /= 3 * A;
cz /= 3 * A;

// ---- Squeeze into a 1 x 1 x 1 box around the middle, standing on y = 0 ----
const norm = (x, y, z) => [(x - cx) / size[0], (y - min[1]) / size[1], (z - cz) / size[2]];
const r4 = (v) => Math.round(v * 1000) / 1000;
const P = [];
// Stored as whole thousandths (311, not 0.311): the same detail in fewer characters.
for (let i = 0; i < shapePos.length; i += 3) P.push(...norm(shapePos[i], shapePos[i + 1], shapePos[i + 2]).map((v) => Math.round(v * 1000)));
const flat = (pts) => pts.flatMap(([x, z]) => [r4((x - cx) / size[0]), r4((z - cz) / size[2])]);
const O = flat(outline);
// The top seen from above: everything in the top 5% of the height (the blue top on most bunkers).
const topPts = [];
let peak = [0, 0, -Infinity];
for (let i = 0; i < outPos.length; i += 3) {
  const h = (outPos[i + 1] - min[1]) / size[1];
  if (h >= 0.95) topPts.push([outPos[i], outPos[i + 2]]);
  if (outPos[i + 1] > peak[2]) peak = [outPos[i], outPos[i + 2], outPos[i + 1]];
}
const top = topPts.length >= 3 ? flat(hull(topPts)) : [];

const here = dirname(fileURLToPath(import.meta.url));
const dir = opts.out ? resolve(opts.out) : resolve(here, '../src/lib/shapes');
mkdirSync(dir, { recursive: true });
// The 3D shape, loaded with the 3D view.
writeFileSync(resolve(dir, `${id}.json`), JSON.stringify({ q: 1000, position: P, index: shapeIdx }));
// The small part (outline and proportions) goes in one shared file the 2D editor reads.
const outFile = resolve(dir, 'outlines.json');
let all = {};
try {
  all = JSON.parse(readFileSync(outFile, 'utf8'));
} catch {}
all[id] = {
  source: file.split('/').pop(),
  // Length (front to back), height and width in the file's own units.
  size: size.map((v) => Math.round(v * 100) / 100),
  outline: O,
  top,
  // The highest point seen from above (the tip of a Dorito).
  peak: flat([[peak[0], peak[1]]]),
};
writeFileSync(outFile, JSON.stringify(all) + '\n');
console.log(`wrote ${id}.json and outlines.json (L x H x W in file units: ${size.map((v) => v.toFixed(1)).join(' x ')})`);
