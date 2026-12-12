// Adds the outlines a bunker shows from above when it lies down or stands on end, so the 2D
// editor draws the same shape as the 3D view (Goldy, Dec 12: no more dashed boxes).
//   node scripts/side-outlines.mjs [model ids...]
// For each model it stores, in src/lib/shapes/outlines.json:
//   side: the shape seen from the side (along the length x the height, height centered)
//   end:  the shape seen from one end (along the height x the width, height centered)
// Both are in the same 1 x 1 units as `outline`; library.ts turns them the way scene3d.ts turns the 3D shape.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../src/lib/shapes');
const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['can-full', 'mini-wedge-full', 'mini-brick-full', 'giant-brick-full', 'giant-wedge-full'];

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
// Thin to points at least 2% apart, like stl-import.mjs, so the 2D outline stays light.
const thin = (h) => h.filter((p, i) => i === 0 || Math.hypot(p[0] - h[i - 1][0], p[1] - h[i - 1][1]) > 0.02);
const flat = (h) => h.flatMap(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);

const outFile = resolve(dir, 'outlines.json');
const all = JSON.parse(readFileSync(outFile, 'utf8'));
for (const id of ids) {
  const { q = 1, position: P } = JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'));
  const side = [];
  const end = [];
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] / q, y = P[i + 1] / q - 0.5, z = P[i + 2] / q;
    side.push([x, y]);
    end.push([y, z]);
  }
  all[id].side = flat(thin(hull(side)));
  all[id].end = flat(thin(hull(end)));
  console.log(`${id}: side ${all[id].side.length / 2} points, end ${all[id].end.length / 2} points`);
}
writeFileSync(outFile, JSON.stringify(all) + '\n');
