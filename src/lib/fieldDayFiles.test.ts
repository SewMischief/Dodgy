import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Goldy (Dec 20): Field Day's underlay showed "World Cup 2026 (example)" but it opened on no device, because the field
// build ships nothing from public/ but its icons. The NXL field pictures must go with it.
const cfg = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');

test('Field Day ships the 2026 NXL field pictures, and keeps every one offline', () => {
  assert.match(cfg, /const NXL_MAPS = readdirSync\(new URL\('\.\/public\/maps\/nxl-2026\/'/);
  assert.match(cfg, /const FIELD_FILES = \[[^\]]*\.\.\.NXL_MAPS\]/);
  assert.match(cfg, /globPatterns: \[[^\]]*'maps\/nxl-2026\/\*\.jpg'\]/);
  // Every 2026 event the underlay list offers has both its pictures.
  const ids = [...readFileSync(new URL('./fieldMaps.ts', import.meta.url), 'utf8').matchAll(/\{ id: '([^']+)'/g)].map((m) => m[1]);
  assert.equal(ids.length, 5);
  for (const id of ids) for (const style of ['grid', 'clean']) assert.ok(existsSync(new URL(`../../public/maps/nxl-2026/${id}-${style}.jpg`, import.meta.url)), `${id}-${style}`);
});

// Goldy (Dec 22): Field Day has Play. Its large files load the first time Play opens, never with the page or the offline copy.
test('Field Day ships Play’s model, and keeps Play’s files out of the first download but offline once used', () => {
  assert.match(cfg, /const FIELD_FILES = \[[^\]]*'play\/player\.glb'/);
  const field = cfg.slice(cfg.indexOf('const field = '), cfg.indexOf('const dodgy = '));
  for (const f of ['physics', 'avatar', 'opponents']) assert.ok(field.includes(`'**/${f}-*.js'`), f);
  // Both apps can sit at one address, so Field Day's stored Play files carry its own name.
  assert.match(field, /\.\.\.playCache\('fieldday-'\)/);
});

test('Field Day menu has a Home bubble that goes to the fields shelf', () => {
  const src = readFileSync(new URL('../sandbox/FieldMenu.tsx', import.meta.url), 'utf8');
  assert.match(src, /<HomeBubble onClose=\{onClose\} onHome=\{onAll\} \/>/);
});
