// The bunkers' real 3D shapes for `npm test`: Vite reads them in by itself, and Node can't. Import it first, then load the
// app's own files with `await import(...)`.
import './test-device.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { register } from 'node:module';

const dir = new URL('../src/lib/shapes/', import.meta.url);
globalThis.testShapes = Object.fromEntries(
  readdirSync(dir).filter((f) => f !== 'outlines.json').map((f) => ['./shapes/' + f, JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]),
);
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function load(u, c, next) {
  const r = await next(u, c);
  if (!u.includes('/src/') || !u.endsWith('.ts')) return r;
  const source = Buffer.from(r.source).toString().replace(/import\\.meta\\.glob[^(]*\\([^)]*\\)/, 'globalThis.testShapes').replace(/import\\.meta\\.env/g, "({ MODE: 'test', BASE_URL: './' })");
  return { ...r, source };
}`),
);
