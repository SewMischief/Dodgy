import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixSchedules, stampSchedule } from './mixSchedules.ts';
import type { Game } from './types.ts';

const g = (a: string, b: string, round: string, day: string, time: string, score?: [number, number]): Game =>
  ({ a, b, round, day, time, sa: score?.[0] ?? 0, sb: score?.[1] ?? 0, ...(!score && { upcoming: true }) });
const show = (games?: Game[]) => games?.map((x) => `${x.a}${x.b} ${x.round} ${x.day} ${x.time}${x.upcoming ? '' : ` ${x.sa}-${x.sb}`}`);

test('only a change to when, where, or who counts as a new schedule, never a score', () => {
  const was = { games: [g('u', 'h', 'A', 'Fri', '9')], scheduleAt: 5 };
  assert.equal(stampSchedule(was, { ...was, games: [g('u', 'h', 'A', 'Fri', '9', [4, 2])] }, 9).scheduleAt, 5);
  assert.equal(stampSchedule(was, { ...was, games: [g('u', 'h', 'A', 'Fri', '10')] }, 9).scheduleAt, 9);
});

test('a newer schedule comes over, and results typed in here stay', () => {
  const mine = { games: [g('u', 'h', 'A', 'Fri', '9', [4, 2]), g('u', 'd', 'A', 'Fri', '3'), g('u', 'x', 'A', 'Sat', '9')], scheduleAt: 1 };
  const theirs = { games: [g('h', 'u', 'A', 'Fri', '10'), g('u', 'd', 'A', 'Sat', '8'), g('u', 'z', 'Quarterfinals', 'Sun', '9')], scheduleAt: 2 };
  const m = mixSchedules(mine, theirs);
  assert.deepEqual(show(m.games), ['hu A Fri 10 2-4', 'ud A Sat 8', 'uz Quarterfinals Sun 9']);
  assert.equal(m.scheduleAt, 2);
});

test('a result here is never lost or replaced, even for a game the new schedule doesn’t have', () => {
  const mine = { games: [g('u', 'h', 'A', 'Fri', '9', [4, 2]), g('u', 'x', 'A', 'Fri', '1', [3, 4])], scheduleAt: 1 };
  assert.deepEqual(show(mixSchedules(mine, { games: [g('u', 'h', 'A', 'Fri', '9', [5, 2])], scheduleAt: 2 }).games), ['uh A Fri 9 4-2', 'ux A Fri 1 3-4']);
});

test('an older schedule changes nothing here, but brings results that are missing', () => {
  const mine = { games: [g('u', 'h', 'A', 'Fri', '10'), g('u', 'd', 'A', 'Fri', '3', [1, 0])], scheduleAt: 3 };
  const old = { games: [g('u', 'h', 'A', 'Fri', '9', [4, 2]), g('u', 'd', 'A', 'Fri', '3', [0, 1]), g('u', 'q', 'A', 'Sat', '1')], scheduleAt: 2 };
  assert.deepEqual(show(mixSchedules(mine, old).games), ['uh A Fri 10 4-2', 'ud A Fri 3 1-0']);
  assert.deepEqual(show(mixSchedules({ games: mine.games }, { games: old.games }).games), ['uh A Fri 10 4-2', 'ud A Fri 3 1-0'], 'nobody knows which is newer: mine');
});

test('the same two teams twice: a result goes to neither when nobody can tell which game it was', () => {
  const mine = { games: [g('u', 'h', 'A', 'Fri', '9'), g('u', 'h', 'A', 'Fri', '3')], scheduleAt: 2 };
  assert.deepEqual(show(mixSchedules(mine, { games: [g('u', 'h', 'A', 'Fri', '5', [4, 2])], scheduleAt: 1 }).games), show(mine.games));
  assert.deepEqual(show(mixSchedules(mine, { games: [g('u', 'h', 'A', 'Fri', '3', [4, 2])], scheduleAt: 1 }).games), ['uh A Fri 9', 'uh A Fri 3 4-2']);
});
