import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRACTICE_ID, gameLabel, gameMatch, ownCopy, ownLog, practiceMatch, practiceTour, scoutedOut } from './liveGame.ts';
import { matchKey } from './keys.ts';
import { isPro } from '../events/pro.ts';
import type { Tournament } from './types';

const tour: Tournament = {
  id: 't1',
  name: 'World Cup',
  teams: [
    { id: 'u', name: 'Seattle Uprising', ours: true, players: [{ id: 'p1', number: '7', name: 'Nick Last' }] },
    { id: 'j', name: 'Jungle Cats', players: [] },
    { id: 'x', name: 'Other', players: [] },
  ],
  createdAt: 1,
  updatedAt: 1,
};

test('the next game opens with us as A and the opponent as B, named like the schedule', () => {
  const g = { round: 'Prelim 3', a: 'j', b: 'u', sa: 0, sb: 0, day: 'Sat', time: '1:40 PM', upcoming: true };
  assert.deepEqual(gameMatch(tour, g), { teamA: 'u', teamB: 'j', label: 'Prelim 3 · Sat · 1:40 PM' });
  assert.equal(gameMatch(tour, { ...g, a: 'j', b: 'x' }), undefined);
  assert.equal(gameLabel({ round: 'Final', a: 'u', b: 'j', sa: 0, sb: 0 }), 'Final');
});

test('a game already started on this device opens again; an imported staff copy does not count', () => {
  const list = [
    { id: 'a', key: 'k', createdAt: 1 },
    { id: 'b', key: 'k', createdAt: 3, imported: true },
    { id: 'c', key: 'k', createdAt: 2 },
    { id: 'd', key: 'other', createdAt: 9 },
  ];
  assert.equal(ownCopy(list, 'k')?.id, 'c');
  assert.equal(ownCopy(list, 'none'), undefined);
});

test('practice copies our roster and never counts as a Pro tournament', () => {
  const p = practiceTour(tour.teams[0], 5);
  assert.equal(p.id, PRACTICE_ID);
  assert.equal(isPro(p), false);
  assert.equal(p.teams[0].players[0].name, 'Nick Last');
  p.teams[0].players[0].name = 'Changed';
  assert.equal(tour.teams[0].players[0].name, 'Nick Last', 'practice must not change the real roster');
  assert.equal(practiceTour(undefined, 5).teams[0].players.length, 5);
  const m = practiceMatch(p, 'm1', 5);
  assert.equal(m.tournamentId, PRACTICE_ID);
  assert.deepEqual([m.teamA, m.teamB], ['pu', 'pt']);
});

test('a game whose time was changed still opens the log already started, not an empty one', () => {
  const g = { round: 'Prelims', a: 'u', b: 'j', sa: 0, sb: 0, day: 'Fri', time: '10:00 AM', upcoming: true };
  const log = (label: string) => ({ id: label, key: matchKey('t1', 'u', 'j', label), createdAt: 1 });
  const old = log('Prelims · Fri · 9:00 AM');
  assert.equal(ownLog([old], { ...tour, games: [g] }, g), old);
  // Another day or round, or two games that day: nobody can tell, so it's a new log.
  assert.equal(ownLog([log('Prelims · Sat · 9:00 AM'), log('Final · Fri · 9:00 AM')], { ...tour, games: [g] }, g), undefined);
  assert.equal(ownLog([old], { ...tour, games: [g, { ...g, time: '3:00 PM' }] }, g), undefined);
});

test('a game is finished once Game over is tapped on this device, not on someone else’s log', () => {
  const g = { round: 'Prelims', day: 'Fri', time: '9:00 AM', a: 'u', b: 'j', sa: 0, sb: 0, upcoming: true };
  const t = { ...tour, games: [g] };
  const log = { key: matchKey('t1', 'u', 'j', gameLabel(g)), createdAt: 1, endedAt: 5 as number | undefined };
  assert.deepEqual([scoutedOut([log], t, g), scoutedOut([{ ...log, endedAt: undefined }], t, g), scoutedOut([{ ...log, imported: true }], t, g), scoutedOut([], t, g)], [true, false, false, false]);
});
