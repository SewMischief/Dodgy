import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Player, Tournament } from './types.ts';

const { seasonOf } = await import('./season.ts');
const { computeStats } = await import('./stats.ts');

const p = (id: string, name: string, number: string): Player => ({ id, name, number });
const tour = (d: string, players: Player[]): Tournament => ({
  id: `${d}t`, name: d, createdAt: 1, updatedAt: 1,
  teams: [{ id: `${d}us`, name: 'Seattle Uprising', ours: true, players }, { id: `${d}heat`, name: 'Houston Heat', players: [] }],
  games: [{ round: 'A', a: `${d}us`, b: `${d}heat`, sa: 5, sb: 2 }],
});
const game = (d: string, who: string): Match => ({
  id: `${d}g`, key: `${d}g`, tournamentId: `${d}t`, teamA: `${d}us`, teamB: `${d}heat`, pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1,
  points: [{ id: `${d}p`, sideA: 'left', lineupA: [who], lineupB: [], events: [], winner: 'A', beats: [1, 0, 0], started: true, done: true, steps: { [`A:${who}`]: [null] } }],
});

test('a season has each team and player once, whatever their ids at each event', () => {
  // Bo's number changed, Cy only went to the first event, and Di took Cy's number at the second.
  const tours = [tour('x', [p('xb', 'Bo', '7'), p('xc', 'Cy', '3')]), tour('y', [p('yb', 'Bo', '9'), p('yd', 'Di', '3')])];
  const s = seasonOf(tours, []);
  assert.deepEqual(s.teams.map((t) => [t.name, t.players.map((q) => q.name)]), [['Seattle Uprising', ['Bo', 'Cy', 'Di']], ['Houston Heat', []]]);
  const list = [game('x', 'xb'), game('y', 'yb')].map((m) => ({ match: s.match(m), tour: s.tours.find((t) => t.id === m.tournamentId) }));
  const stats = computeStats(list, { teamId: s.teams[0].id });
  const bo = stats.players.filter((r) => r.name === 'Bo');
  assert.deepEqual(bo.map((r) => [r.played, r.teamPoints]), [[2, 2]]);
  assert.equal(stats.team!.won, 2);
  // The results loaded with each event are found under the one team too.
  assert.ok(s.tours.every((t) => t.games![0].a === s.teams[0].id));
  // And the saved ones are as they were.
  assert.equal(tours[1].teams[0].id, 'yus');
});

test('two teams the Library knows apart stay two', () => {
  const [x, y] = [tour('x', []), tour('y', [])];
  x.teams[0].lib = 'pro';
  y.teams[0].lib = 'semi';
  const s = seasonOf([x, y], [{ id: 'pro', name: 'Seattle Uprising' }, { id: 'semi', name: 'Seattle Uprising' }]);
  assert.equal(s.teams.length, 3);
});
