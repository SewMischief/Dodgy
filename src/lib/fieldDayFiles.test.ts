import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Goldy (Dec 20): Field Day's underlay showed "World Cup 2026 (example)" but it opened on no device, because the field
// build ships nothing from public/ but its icons. The NXL field pictures must go with it.
const cfg = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');

test('Field Day ships the 2026 NXL field pictures, and keeps the World Cup one offline', () => {
  assert.match(cfg, /const NXL_MAPS = readdirSync\(new URL\('\.\/public\/maps\/nxl-2026\/'/);
  assert.match(cfg, /const FIELD_FILES = \[[^\]]*\.\.\.NXL_MAPS\]/);
  assert.match(cfg, /'maps\/nxl-2026\/world-cup-grid\.jpg'/);
});

test('Field Day menu has a Home bubble that goes to the fields shelf', () => {
  const src = readFileSync(new URL('../sandbox/FieldMenu.tsx', import.meta.url), 'utf8');
  assert.match(src, /<HomeBubble onClose=\{onClose\} onHome=\{onAll\} \/>/);
});
