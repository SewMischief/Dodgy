import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchBuild } from './wc26Match.ts';
import type { PlacedBunker } from '../lib/types.ts';

// Goldy (Dec 24): Dodgy's World Cup 2026 was an older copy than Field Day's. Both now use Goldy's own build.
const BUILT = JSON.parse(readFileSync(new URL('../field/examples/world-cup-2026.json', import.meta.url), 'utf8')) as PlacedBunker[];
const b = (id: string, typeId: string, x: number, y: number, more: Partial<PlacedBunker> = {}): PlacedBunker => ({ id, typeId, x, y, rot: 0, orientation: 'upright', ...more });
const start = [b('w1', 'can', 12, 35, { name: 'Dallas', twinId: 'w2' }), b('w2', 'can', 138, 35, { twinId: 'w1' }), b('w3', 'pin', 75, 28)];
const goal = [b('g2', 'can', 137, 36, { rot: 180, set: true, twinId: 'g1' }), b('g1', 'can', 13, 36, { set: true, twinId: 'g2' }), b('g3', 'pin', 75, 27.5, { set: true })];

test('bunkers move onto the build and keep their own ids, names, and twins', () => {
  const out = matchBuild(start, start, goal);
  assert.deepEqual(out.map((x) => [x.id, x.x, x.y, x.rot, x.name, x.twinId, x.set]), [
    ['w1', 13, 36, 0, 'Dallas', 'w2', true],
    ['w2', 137, 36, 180, undefined, 'w1', true],
    ['w3', 75, 27.5, 0, undefined, undefined, true],
  ]);
});

test('a bunker someone moved or turned stays where they put it; one they added or staked is kept', () => {
  const mine = [{ ...start[0], x: 14 }, { ...start[1], set: true }, { ...start[2], rot: 45 }, b('mine', 'can', 40, 40)];
  const out = matchBuild(mine, start, goal);
  assert.deepEqual([out[0], out[2], out[3]], [mine[0], mine[2], mine[3]]);
  assert.deepEqual([out[1].x, out[1].set], [137, true]);
});

test('running it again changes nothing', () => {
  const once = matchBuild(start, start, goal);
  assert.equal(matchBuild(once, start, goal), once);
});

test('the build has 51 bunkers, and its Center wedge still lies across the field (Goldy’s pick C)', () => {
  assert.equal(BUILT.length, 51);
  const wedges = BUILT.filter((x) => x.typeId === 'giantwedge');
  assert.equal(wedges.length, 2);
  for (const w of wedges) assert.deepEqual([w.orientation, w.rot % 180], ['lying', 90]);
});
