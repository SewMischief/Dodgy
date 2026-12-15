import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thingsLeft } from './thingsLeft.ts';
import type { Tournament } from '../track/types';

const p = (n: string) => ({ id: n, number: '1', name: n });
const tour = (extra: Partial<Tournament> = {}): Tournament => ({
  id: 't', name: 'World Cup 2026', createdAt: 1, updatedAt: 1,
  teams: [{ id: 'u', name: 'Seattle Uprising', ours: true, players: [p('a')] }, { id: 'c', name: 'Jungle Cats', players: [p('b')] }],
  games: [{ round: 'A', a: 'u', b: 'c', sa: 0, sb: 0, upcoming: true }],
  ...extra,
});

test('a brand-new event lists the layout, the teams, and the schedule', () => {
  assert.deepEqual(thingsLeft({}).map((x) => x.id), ['layout', 'teams', 'schedule']);
});

test('a ready event has nothing left', () => {
  assert.deepEqual(thingsLeft({ main: { bunkers: 30, breakouts: 4 }, tour: tour() }), []);
});

test('the layout steps come one at a time: bunkers, then breakouts', () => {
  assert.equal(thingsLeft({ main: { bunkers: 0, breakouts: 0 }, tour: tour() })[0].fix, 'build');
  assert.equal(thingsLeft({ main: { bunkers: 9, breakouts: 0 }, tour: tour() })[0].fix, 'plan');
});

test('rosters: our team first, then the empty ones by name', () => {
  const t = tour({ teams: [{ id: 'u', name: 'Seattle Uprising', ours: true, players: [] }, ...['Cats', 'Xtreme', 'Infamous', 'Dynasty'].map((n) => ({ id: n, name: n, players: [] }))] });
  const left = thingsLeft({ main: { bunkers: 1, breakouts: 1 }, tour: t });
  assert.deepEqual(left.map((x) => x.id), ['our-roster', 'rosters']);
  assert.equal(left[1].text, '4 rosters are empty');
  assert.equal(left[1].detail, 'Cats, Xtreme, Infamous, and 1 more');
  const noOurs = thingsLeft({ main: { bunkers: 1, breakouts: 1 }, tour: tour({ teams: [{ id: 'c', name: 'Cats', players: [p('x')] }] }) });
  assert.deepEqual(noOurs.map((x) => x.id), ['ours']);
});

test('no games means the schedule is left', () => {
  assert.deepEqual(thingsLeft({ main: { bunkers: 1, breakouts: 1 }, tour: tour({ games: [] }) }).map((x) => x.id), ['schedule']);
});
