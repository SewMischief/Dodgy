import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Point } from './types';
import type { Own } from './ownSteps.ts';

const { atBoxes, newPoint, stateAt } = await import('./logic.ts');
const { playedOf } = await import('./ownSteps.ts');
const { inBox } = await import('./startSpot.ts');
const { cleanMatch } = await import('../lib/importCheck.ts');
const { hormesis2023 } = await import('../lib/duelLayouts.ts');

const duel = hormesis2023();
const point = (more: Partial<Point> = {}): Point => ({ id: 'p', sideA: 'left', lineupA: ['a'], lineupB: ['b'], events: [], beats: [1, 0, 0], ...more });
const match = (points: Point[]) => ({ id: 'm', key: 'k', tournamentId: 't', teamA: 'x', teamB: 'y', pitA: 'left', points }) as unknown as Match;
const at = (p: Point) => [...stateAt(p, 0, 1).values()].map((s) => [Math.round(s.x * 10) / 10, s.y]);

test('a game on a layout with its boxes moved in lines both teams up there, and on any other at the ends', () => {
  assert.deepEqual(at(atBoxes(match([point()]), duel).points[0]), [[38.2, 60], [111.8, 60]]);
  assert.deepEqual(at(atBoxes(match([point({ sideA: 'right' })]), duel).points[0]), [[111.8, 60], [38.2, 60]]);
  const plain = match([point()]);
  assert.equal(atBoxes(plain, {}), plain, 'nothing changes on a normal layout');
  assert.deepEqual(at(plain.points[0]), [[3.2, 60], [146.8, 60]]);
  const own = atBoxes(match([point({ steps: {} })]), duel).points[0] as Own;
  assert.deepEqual(playedOf(own).starts!.map(([x]) => Math.round(x * 10) / 10), [38.2, 111.8]);
});

test('the next point keeps the boxes, a scouted one is never moved, and a file keeps good boxes only', () => {
  const m = atBoxes(match([point()]), duel);
  assert.deepEqual(newPoint(m).startBoxes, duel.startBoxes);
  assert.ok(!('startBoxes' in newPoint(match([point()]))));
  const scouted = match([point({ events: [{ id: 'e', phase: 0, beat: 1, kind: 'move', team: 'A', player: 'a', x: 20, y: 20 }] })]);
  assert.equal(atBoxes(scouted, duel), scouted);
  assert.deepEqual(cleanMatch(m)!.points[0].startBoxes, duel.startBoxes);
  assert.equal(cleanMatch(match([point({ startBoxes: 'x' as never })]))!.points[0].startBoxes, undefined);
});

test('who is still in the box goes by where the box is', () => {
  const p = point({ startBoxes: duel.startBoxes });
  assert.deepEqual([3.9, 4.1, 145.9, 146.1].map((x) => inBox(x)), [true, false, false, true]);
  assert.deepEqual([38.2, 39.5, 110.5, 111.8].map((x) => inBox(x, p)), [true, false, false, true]);
});
