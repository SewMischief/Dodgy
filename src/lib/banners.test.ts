import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { GAP, SIDES, bannerGeometry, wide } from './banners.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

test("Goldy's mix (Dec 22): Uprising most, the old brands together, one each", () => {
  const all = SIDES.flat();
  const count = (re: RegExp) => all.filter((n) => re.test(n)).length;
  const main = [/^uprising/, /^eclipse/, /^findlay/, /^dbs/].map(count);
  assert.deepEqual(main, [...main].sort((a, b) => b - a));
  assert.ok(main[3] > count(/^nw/));
  assert.equal(count(/^dirtyDan$/), 3);
  assert.equal(count(/^parkerBoyes$/), 2);
  for (const n of ['aka', 'icd', 'agd', 'angel', 'pbn', 'pbrack', 'wanted', 'kinetic', 'northernLights', 'moBettahs', 'hormesis']) assert.equal(count(new RegExp(`^${n}$`)), 1, n);
  assert.ok(SIDES.some((s) => s.join(' ').includes('aka icd agd angel pbn pbrack')), 'the old brands hang side by side');
});

test('every side fits on its boards', () => {
  const boards = [FIELD_LENGTH + 14, FIELD_LENGTH + 14, FIELD_WIDTH + 14, FIELD_WIDTH + 14];
  SIDES.forEach((s, i) => {
    const len = s.reduce((sum, n) => sum + wide(n) + GAP, -GAP);
    assert.ok(len < boards[i] - 1 && len > boards[i] - 10, `side ${i}: ${len} ft on ${boards[i]} ft`);
  });
});

test('every banner faces the field and reads left to right', () => {
  const geo = bannerGeometry();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  assert.equal(p.count, SIDES.flat().length * 4);
  for (let i = 0; i < p.count; i += 4) {
    const [nx, nz] = [n.getX(i), n.getZ(i)];
    assert.ok(nx * p.getX(i) + nz * p.getZ(i) < 0, 'faces in');
    // Right for a viewer looking against the normal.
    const right = (p.getX(i + 1) - p.getX(i)) * nz - (p.getZ(i + 1) - p.getZ(i)) * nx;
    assert.ok(right > 0 && uv.getX(i + 1) > uv.getX(i), 'not mirrored');
  }
  for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
});

test('the picture stays small, and Dodgy and Field Day both ship it and keep it offline', () => {
  assert.ok(statSync(new URL('../../public/banners.webp', import.meta.url)).size < 60_000);
  const cfg = read('../../vite.config.ts');
  assert.equal([...cfg.matchAll(/globPatterns: \[[^\]]*'banners\.webp'[^\]]*\]/g)].length, 2);
  assert.match(cfg, /const FIELD_FILES = \[[^\]]*'banners\.webp'/);
});
