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
  const s = seasonOf(tours, [], []);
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
  const s = seasonOf([x, y], [{ id: 'pro', name: 'Seattle Uprising' }, { id: 'semi', name: 'Seattle Uprising' }], []);
  assert.equal(s.teams.length, 3);
});

test('a team or player taken off and added again at one event is still the one at the others', () => {
  // At the first event Heat and Bo were deleted after a game, then added again: both of its games stay as they were scouted.
  const heat = (id: string, who: string) => ({ id, name: 'Houston Heat', players: [p(who, 'Dee', '4')] });
  const first: Tournament = {
    ...tour('x', [p('xb2', 'Bo', '7')]),
    past: [{ id: 'xus', name: 'Seattle Uprising', ours: true, players: [p('xb', 'Bo', '7')] }, heat('xheat', 'xd')],
  };
  first.teams[1] = heat('xheat2', 'xd2');
  const next = tour('y', [p('yb', 'Bo', '7')]);
  next.teams[1] = heat('yheat', 'yd');
  const games = [game('x', 'xb'), { ...game('x', 'xb2'), id: 'xg2', teamB: 'xheat2' }, game('y', 'yb')];
  for (const tours of [[first, next], [next, first]]) {
    const s = seasonOf(tours, [], games);
    const who = (m: Match) => [s.match(m).teamA, s.match(m).teamB, s.match(m).points[0].lineupA[0]];
    const [before, after, other] = games.map(who);
    assert.deepEqual(after, other, 'the two events are joined by who is on their lists');
    assert.equal(before[0], after[0]);
    // And the ones taken off still have a name.
    const uprising = s.teams.find((t) => t.id === before[0])!;
    assert.deepEqual([s.teams.find((t) => t.id === before[1])?.name, uprising.players.find((q) => q.id === before[2])?.name], ['Houston Heat', 'Bo']);
    assert.deepEqual(s.teams.map((t) => [t.name, t.players.length]), [['Seattle Uprising', 2], ['Houston Heat', 1], ['Houston Heat', 1]]);
  }
});

test('someone taken off at one event is the same one at another', () => {
  const first: Tournament = { ...tour('x', []), past: [{ id: 'xus', name: 'Seattle Uprising', ours: true, players: [p('xb', 'Bo', '7')] }] };
  const next = tour('y', [p('yb', 'Bo', '9')]);
  const games = [game('x', 'xb'), game('y', 'yb')];
  for (const tours of [[first, next], [next, first]]) {
    const s = seasonOf(tours, [], games);
    assert.equal(new Set(games.map((m) => s.match(m).points[0].lineupA[0])).size, 1);
    assert.deepEqual(s.teams[0].players.map((q) => q.name), ['Bo']);
    assert.ok(s.tours.every((t) => t.teams[0].players.length === 1));
  }
});
