// Import it after test-device.mjs, then load the app's own files with `await import(...)`: they come as Field Day's build
// (npm run build:field) has them, so a test sees what Field Day shows. Without it, a test sees Dodgy.
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function load(u, c, next) {
  const r = await next(u, c);
  return u.includes('/src/') && r.source ? { ...r, source: String(r.source).replace(/import\\.meta\\.env(\\?)?\\.MODE/g, "'field'") } : r;
}`),
);
