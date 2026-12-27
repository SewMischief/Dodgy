import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { teamLogo } from './teamLogos.ts';
import { UPRISING } from './uprising.ts';

const dir = new URL('../../public/teams/', import.meta.url);
const seed = readFileSync(new URL('./seedWorldCup2026.ts', import.meta.url), 'utf8');
// Uprising's entry is in its own file, since the lock reads it too.
const pros = [...seed.matchAll(/\{ key: '\w+', name: '([^']+)', home:/g)].map((m) => m[1]).concat(UPRISING.name);

test('every 2026 pro team has its logo, except the four Goldy left out (Dec 23)', () => {
  assert.equal(pros.length, 24);
  const none = pros.filter((n) => !teamLogo(n)).sort();
  assert.deepEqual(none, ['ALA Warsaw', 'LTF', 'Puerto Rico tppcrew', 'Ranger Warsaw']);
  const files = pros.flatMap((n) => teamLogo(n)?.file ?? []);
  assert.equal(new Set(files).size, 20, 'no two teams share a logo');
  for (const n of ['New York Wrecking Crew', 'Blast Camp']) assert.ok(teamLogo(n), n);
});

test('a club that only shares a word keeps its initials', () => {
  for (const n of ['New Orleans Hurricanes', 'Baltimore Arsenal', 'TonTon FSU', 'BLACK LEGION', 'Collision II', 'Legacy Factory', '']) assert.equal(teamLogo(n), undefined, n);
});

test('older names and loose typing still find the club', () => {
  assert.equal(teamLogo('Moscow Red Legion')?.file, 'red-legion.webp');
  assert.equal(teamLogo('NY  xtreme ')?.file, 'new-york-xtreme.webp');
  assert.equal(teamLogo('Uprising Gold')?.file, 'uprising.webp');
});

test('the logo files exist and stay small', () => {
  const files = readdirSync(dir);
  for (const n of [...pros, 'New York Wrecking Crew', 'Blast Camp']) {
    const l = teamLogo(n);
    if (l) assert.ok(files.includes(l.file), l.file);
  }
  assert.ok(files.reduce((sum, f) => sum + statSync(new URL(f, dir)).size, 0) < 260_000);
});
