import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTeam } from './startTeam.ts';
import type { Tournament } from './types';

const tour = { id: 't', name: 'WC', createdAt: 1, updatedAt: 1, teams: [{ id: 'u', name: 'Seattle Uprising', ours: true, players: [] }, { id: 'a', name: 'A', players: [] }, { id: 'b', name: 'B', players: [] }] } as Tournament;
const g = (teamA: string, teamB: string, tournamentId = 't') => ({ tournamentId, teamA, teamB });

test('Stats opens on all teams when we only scouted others (was "0 matches counted")', () => {
  assert.equal(startTeam(tour, [g('a', 'b'), g('u', 'a', 'other')]), '');
});
test('Stats opens on us when we played at this event', () => {
  assert.equal(startTeam(tour, [g('a', 'b'), g('b', 'u')]), 'u');
});
test('a match opened from its row: us only if we played it', () => {
  assert.equal(startTeam(tour, [g('u', 'a')], g('a', 'b')), '');
  assert.equal(startTeam(tour, [], g('u', 'b')), 'u');
});
test('no tournament or no team marked ours: all teams', () => {
  assert.equal(startTeam(undefined, [g('u', 'a')]), '');
});
