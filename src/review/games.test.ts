import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameRows } from './games.ts';
import { bracketView } from './brackets.ts';
import type { Combined } from '../track/merge';
import type { Game, Match, Point, Tournament } from '../track/types';

const pt = (winner: Point['winner']): Point => ({ id: Math.random().toString(), sideA: 'left', lineupA: [], lineupB: [], events: [], winner, done: true, beats: [0, 0, 0] });
const match = (id: string, teamA: string, teamB: string, w: string, at: number, tournamentId = 't'): Match => ({ id, key: id, tournamentId, teamA, teamB, pitA: 'left', points: [...w].map((c) => pt(c === 'A' ? 'A' : c === 'B' ? 'B' : 'none')), timeoutsA: 0, timeoutsB: 0, createdAt: at, updatedAt: at });
const comb = (m: Match, copies = 1, conflicts = 0): Combined => ({ key: m.key, match: m, copies: Array.from({ length: copies }, (_, i) => ({ ...m, id: m.id + (i ? '-' + i : '') })), conflicts: Array.from({ length: conflicts }, (_, i) => ({ id: String(i), pointIndex: 0, team: 'A', player: 'p', options: [], chosen: '', settled: false })), logs: [] });
const tour: Tournament = { id: 't', name: 'WC', createdAt: 1, updatedAt: 1, teams: [{ id: 'u', name: 'Seattle Uprising', ours: true, players: [] }, { id: 'c', name: 'Jungle Cats', players: [] }, { id: 'x', name: 'Xtreme', players: [] }] };

test('games read from our side, newest first, with notes and things to settle', () => {
  const rows = gameRows([comb(match('m1', 'u', 'c', 'AAB-', 1), 2, 3), comb(match('m2', 'x', 'u', 'AAB', 2)), comb(match('o', 'u', 'c', 'A', 3, 'other'))], tour, new Map([['m1', 2], ['m1-1', 1]]));
  assert.deepEqual(rows.map((r) => [r.teams.join(), r.us, r.them, r.copies, r.toSettle, r.notes]), [
    ['u,x', 1, 2, 1, 0, 0],
    ['u,c', 2, 1, 2, 3, 3],
  ]);
  assert.equal(bracketView(tour, rows).ours?.record, '1–1');
});

test('other teams\' games are never our wins or losses', () => {
  // The bug (Dec 16 review): scouted games between two other teams showed as our wins ("Our record 8–0").
  const rows = gameRows([comb(match('s1', 'c', 'x', 'AAA', 1)), comb(match('s2', 'x', 'c', 'AB', 2)), comb(match('m', 'c', 'u', 'AB', 3))], tour, new Map());
  assert.deepEqual(rows.map((r) => [r.ours, r.teams.join(), r.us, r.them]), [
    [true, 'u,c', 1, 1],
    [false, 'x,c', 1, 1],
    [false, 'c,x', 3, 0],
  ]);
  const view = bracketView(tour, rows);
  assert.equal(view.ours?.record, '0–0');
  assert.deepEqual(view.other.map((l) => l.key), ['s2', 's1']);
  assert.equal(bracketView(tour, rows.filter((r) => !r.ours)).ours, undefined);
});

const names = ['u', 'c', 'x', 'd', 'e', 'f'];
const game = (round: string, a: string, b: string, sa: number, sb: number, more: Partial<Game> = {}): Game => ({ round, a, b, sa, sb, ...more });
const wc: Tournament = {
  ...tour,
  teams: names.map((id) => ({ id, name: id, ours: id === 'u' || undefined, players: [] })),
  brackets: [{ id: '1', name: 'Bracket A', kind: 'prelim', teamIds: ['d', 'e', 'f'] }, { id: '2', name: 'Bracket B', kind: 'prelim', teamIds: ['u', 'c', 'x'] }],
  games: [game('Final', 'd', 'u', 3, 5), game('Ocho-finals', 'e', 'd', 1, 6), game('Bracket A', 'd', 'e', 4, 2), game('Bracket B', 'c', 'u', 5, 2), game('Bracket B', 'c', 'x', 3, 1), game('Bracket B', 'x', 'u', 0, 0, { upcoming: true, day: 'Sat', time: '9:00 AM' })],
};
const named = (m: Match, label: string) => comb({ ...m, label });

test('our games and bracket stand apart, and everyone else is under their own bracket or round', () => {
  const v = bracketView(wc, gameRows([comb(match('m', 'c', 'u', 'AA', 1))], wc, new Map()));
  // Us first, and the final score rather than a tracked copy that's missing points.
  assert.deepEqual(v.ours?.lines.map((l) => [l.round, l.teams.join(), l.score?.join('-') ?? '', !!l.row]), [
    ['Bracket B', 'u,x', '', false],
    ['Final', 'u,d', '5-3', false],
    ['Bracket B', 'u,c', '2-5', true],
  ]);
  assert.equal(v.ours?.record, '1–1');
  assert.deepEqual(v.ours?.bracket?.teams, [{ id: 'c', w: 2, l: 0 }, { id: 'u', w: 0, l: 1 }, { id: 'x', w: 0, l: 1 }]);
  assert.deepEqual(v.ours?.bracket?.lines.map((l) => l.teams.join()), ['c,x']);
  assert.deepEqual(v.brackets.map((g) => [g.name, g.lines.length]), [['Bracket A', 1]]);
  assert.deepEqual(v.finals.map((g) => g.name), ['Ocho-finals', 'Final']);
});

test('two teams that met twice: the replay goes with the round in its name, and none is ever lost', () => {
  const rows = gameRows([named(match('w', 'd', 'e', 'A', 1), 'Wild card, set 1 (from the broadcast)'), named(match('p', 'd', 'e', 'A', 2), 'Bracket A'), named(match('q', 'd', 'e', 'A', 3), 'Friendly'), named(match('n', 'c', 'f', 'A', 4), '')], wc, new Map());
  const v = bracketView(wc, rows);
  assert.equal(v.finals[0].lines[0].row?.key, 'w');
  assert.equal(v.brackets[0].lines[0].row?.key, 'p');
  assert.deepEqual(v.other.map((l) => l.key), ['n', 'q']);
});

test('a schedule that says only "Prelims" goes by the teams\' bracket', () => {
  const v = bracketView({ ...wc, games: [game('Prelims', 'd', 'f', 1, 0), game('Prelims', 'd', 'c', 1, 0)] }, []);
  assert.deepEqual(v.brackets.map((g) => [g.name, g.lines.map((l) => l.teams.join())]), [['Bracket A', ['d,f']], ['Prelims', ['d,c']]]);
});

test('a matchup tracked again beyond the schedule is one game in our record, and the extra one still opens', () => {
  // The bug (PR 283): every tracked match between two teams showed their one scheduled game's final score, and counted.
  const once = { ...wc, games: [game('Bracket B', 'c', 'u', 5, 2)] };
  for (const labels of [['Bracket B', 'Practice'], ['Practice', 'Bracket B'], ['set 1', 'set 2']]) {
    const v = bracketView(once, gameRows(labels.map((l, i) => named(match(l, 'c', 'u', i ? 'AAB' : 'ABBB', i), l)), once, new Map()));
    assert.equal(v.ours?.record, '0–1', labels.join());
    assert.deepEqual(v.ours?.lines.map((l) => l.row?.key).sort(), [...labels].sort());
    assert.equal(v.ours?.lines.filter((l) => l.score?.join() === '2,5').length, 1, labels.join());
  }
  const v = bracketView(once, gameRows([named(match('p', 'u', 'c', 'AAAAAA', 1), 'Practice'), named(match('b', 'u', 'c', 'A', 2), 'Bracket B')], once, new Map()));
  assert.deepEqual(v.ours?.lines.map((l) => [l.row?.key, l.round, l.score?.join('-')]), [['b', 'Bracket B', '2-5'], ['p', 'Practice', '6-0']]);
  // Other teams' extra games go under Other games, not twice in their bracket.
  const them = { ...wc, games: [game('Bracket A', 'd', 'e', 4, 2)] };
  const w = bracketView(them, gameRows([named(match('b', 'd', 'e', 'A', 1), 'Bracket A'), named(match('p', 'd', 'e', 'B', 2), 'Practice')], them, new Map()));
  assert.deepEqual([w.brackets[0].lines.map((l) => l.key), w.other.map((l) => l.key)], [['b'], ['p']]);
});

test('the point not played yet isn’t counted', () => {
  const m = match('m', 'u', 'c', 'AAB', 1);
  m.points.push({ ...pt(undefined), done: undefined });
  assert.equal(gameRows([comb(m)], tour, new Map())[0].points, 3);
});
