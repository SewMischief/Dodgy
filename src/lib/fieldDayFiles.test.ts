import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Goldy (Dec 20): Field Day's underlay showed "World Cup 2026 (example)" but it opened on no device, because the field
// build ships nothing from public/ but its icons. The NXL field pictures must go with it.
const cfg = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');

test('Field Day ships the 2026 NXL field pictures, and keeps every one offline', () => {
  assert.match(cfg, /const NXL_MAPS = readdirSync\(new URL\('\.\/public\/maps\/nxl-2026\/'/);
  assert.match(cfg, /const FIELD_FILES = \[[^\]]*\.\.\.NXL_MAPS\]/);
  assert.match(cfg, /globPatterns: \[[^\]]*'maps\/nxl-2026\/\*\.jpg'/);
  // Every 2026 event the underlay list offers has both its pictures.
  const ids = [...readFileSync(new URL('./fieldMaps.ts', import.meta.url), 'utf8').matchAll(/\{ id: '([^']+)'/g)].map((m) => m[1]);
  assert.equal(ids.length, 5);
  for (const id of ids) for (const style of ['grid', 'clean']) assert.ok(existsSync(new URL(`../../public/maps/nxl-2026/${id}-${style}.jpg`, import.meta.url)), `${id}-${style}`);
});

// Goldy (Dec 22): Field Day has Play. Since Dec 24 its files are in the offline copy, as in Dodgy; they load only when Play opens.
test('Field Day stores every Play file for offline', () => {
  const field = cfg.slice(cfg.indexOf('const field = '), cfg.indexOf('const dodgy = '));
  assert.match(field, /globIgnores: \['\*\*\/firebase-\*\.js'\]/);
  assert.match(field, /globPatterns: \['\*\*\/\*\.\{js,css,html,/);
});

test('Field Day menu has a Home bubble that goes to the fields shelf', () => {
  const src = readFileSync(new URL('../sandbox/FieldMenu.tsx', import.meta.url), 'utf8');
  assert.match(src, /<HomeBubble onClose=\{onClose\} \/>/);
  const app = readFileSync(new URL('../field/FieldApp.tsx', import.meta.url), 'utf8');
  assert.match(app, /open: 'shelf'/);
});

// Field Day was rebuilt every hour with nothing new in it. The build's own time was in its code, so each one was a new
// version, and everyone's app went and got it (Dec 29).
test('building the same code again makes the same version', () => {
  assert.doesNotMatch(cfg, /new Date\(\)|Date\.now/);
  assert.match(cfg, /const built = new Date\(execFileSync\('git', \['log', '-1', '--format=%cI'\]/);
});
