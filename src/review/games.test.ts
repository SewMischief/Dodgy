import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameRows, record } from './games.ts';
import type { Combined } from '../track/merge';
import type { Match, Point, Tournament } from '../track/types';

const pt = (winner: Point['winner']): Point => ({ id: Math.random().toString(), sideA: 'left', lineupA: [], lineupB: [], events: [], winner, beats: [0, 0, 0] });
const match = (id: string, teamA: string, teamB: string, w: string, at: number, tournamentId = 't'): Match => ({ id, key: id, tournamentId, teamA, teamB, pitA: 'left', points: [...w].map((c) => pt(c === 'A' ? 'A' : c === 'B' ? 'B' : 'none')), timeoutsA: 0, timeoutsB: 0, createdAt: at, updatedAt: at });
const comb = (m: Match, copies = 1, conflicts = 0): Combined => ({ key: m.key, match: m, copies: Array.from({ length: copies }, (_, i) => ({ ...m, id: m.id + (i ? '-' + i : '') })), conflicts: Array.from({ length: conflicts }, (_, i) => ({ id: String(i), pointIndex: 0, team: 'A', player: 'p', options: [], chosen: '' })) });
const tour: Tournament = { id: 't', name: 'WC', createdAt: 1, updatedAt: 1, teams: [{ id: 'u', name: 'Seattle Uprising', ours: true, players: [] }, { id: 'c', name: 'Jungle Cats', players: [] }, { id: 'x', name: 'Xtreme', players: [] }] };

test('games read from our side, newest first, with notes and things to settle', () => {
  const rows = gameRows([comb(match('m1', 'u', 'c', 'AAB-', 1), 2, 3), comb(match('m2', 'x', 'u', 'AAB', 2)), comb(match('o', 'u', 'c', 'A', 3, 'other'))], tour, new Map([['m1', 2], ['m1-1', 1]]));
  assert.deepEqual(rows.map((r) => [r.opponent, r.us, r.them, r.result, r.copies, r.toSettle, r.notes]), [
    ['Xtreme', 1, 2, 'loss', 1, 0, 0],
    ['Jungle Cats', 2, 1, 'win', 2, 3, 3],
  ]);
  assert.equal(record(rows), '1–1');
});
