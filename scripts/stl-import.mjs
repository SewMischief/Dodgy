// Turns a 3D-printer STL file of a bunker into a small shape file the app can load.
//
//   node scripts/stl-import.mjs <file.stl> <bunker id> [--front=+x] [--tris=2000]
//
// --front says which way in the STL file is the bunker's "front" (the tall end of a wedge,
//   the tip of a Dorito). It becomes the bunker's +x, the same way the app already draws it.
//   One of +x, -x, +y, -y. The file's +z is always up (how printers lay files out).
// --tris is how many triangles to keep, so the iPad stays fast.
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
const [slim, err] = MeshoptSimplifier.simplify(new Uint32Array(clean), positions, 3, Math.min(clean.length, targetTris * 3), 0.01, []);
const used = new Map();
const outPos = [];
const outIdx = [];
for (const v of slim) {
  let u = used.get(v);
  if (u === undefined) {
    u = outPos.length / 3;
    used.set(v, u);
    outPos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  outIdx.push(u);
}
console.log(`kept ${outIdx.length / 3} triangles (shape error ${(err * 100).toFixed(2)}% of its size)`);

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
const xz = [];
for (let i = 0; i < outPos.length; i += 3) xz.push([outPos[i], outPos[i + 2]]);
let outline = hull(xz);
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
for (let i = 0; i < outPos.length; i += 3) P.push(...norm(outPos[i], outPos[i + 1], outPos[i + 2]).map(r4));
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
const dir = resolve(here, '../src/lib/shapes');
mkdirSync(dir, { recursive: true });
// The 3D shape, loaded with the 3D view.
writeFileSync(resolve(dir, `${id}.json`), JSON.stringify({ position: P, index: outIdx }));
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
