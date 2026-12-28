import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillSchedule, gamesSaid, mixSchedules as mix, stampSchedule } from './mixSchedules.ts';
import type { Game } from './types.ts';

const g = (a: string, b: string, round: string, day: string, time: string, score?: [number, number]): Game =>
  ({ a, b, round, day, time, sa: score?.[0] ?? 0, sb: score?.[1] ?? 0, ...(!score && { upcoming: true }) });
const show = (games?: Game[]) => games?.map((x) => `${x.a}${x.b} ${x.round} ${x.day} ${x.time}${x.upcoming ? '' : ` ${x.sa}-${x.sb}`}`);

test('only a change to when, where, or who counts as a new schedule, never a score', () => {
  const was = { games: [g('u', 'h', 'A', 'Fri', '9')], scheduleAt: 5 };
  assert.equal(stampSchedule(was, { ...was, games: [g('u', 'h', 'A', 'Fri', '9', [4, 2])] }, 9).scheduleAt, 5);
  assert.equal(stampSchedule(was, { ...was, games: [g('u', 'h', 'A', 'Fri', '10')] }, 9).scheduleAt, 9);
});

/** Both had `was`, then each changed its own. */
const mix3 = (was: Game[], mine: Game[], theirs: Game[]) => {
  const known = new Set(gamesSaid(was));
  const { next, kept, gone } = mix({ games: mine, scheduleAt: 1 }, { games: theirs, scheduleAt: 1 }, (v) => known.has(v), (v) => known.has(v));
  return { games: show(next.games), kept, gone };
};
const was = [g('u', 'h', 'A', 'Fri', '9'), g('u', 'd', 'A', 'Fri', '3'), g('u', 'x', 'A', 'Sat', '9')];

test('what only one of them changed is the change that counts, and results typed in stay', () => {
  const mine = [g('u', 'h', 'A', 'Fri', '9', [4, 2]), was[1], g('u', 'x', 'A', 'Sat', '11')];
  const theirs = [g('h', 'u', 'A', 'Fri', '10'), was[1], was[2], g('u', 'z', 'Quarterfinals', 'Sun', '9')];
  assert.deepEqual(mix3(was, mine, theirs), { games: ['hu A Fri 10 2-4', 'ud A Fri 3', 'ux A Sat 11', 'uz Quarterfinals Sun 9'], kept: 0, gone: 0 });
});

test('changed on both: mine stays, and it’s counted', () => {
  assert.deepEqual(mix3(was, [g('u', 'h', 'A', 'Fri', '10'), was[1]], [g('u', 'h', 'A', 'Fri', '11'), g('u', 'd', 'A', 'Fri', '3')]), { games: ['uh A Fri 10', 'ud A Fri 3'], kept: 1, gone: 0 });
  const played = [g('u', 'h', 'A', 'Fri', '9', [4, 2])];
  assert.deepEqual(mix3(was, played, [g('h', 'u', 'A', 'Fri', '9', [2, 5])]), { games: ['uh A Fri 9 4-2'], kept: 1, gone: 0 });
  assert.deepEqual(mix3(played, played, [g('h', 'u', 'A', 'Fri', '9', [2, 5])]).games, ['uh A Fri 9 5-2'], 'a score only they corrected comes over');
});

test('a game taken off there stays here and is counted, and one taken off here doesn’t come back', () => {
  assert.deepEqual(mix3(was, was, was.slice(0, 2)), { games: show(was), kept: 0, gone: 1 });
  assert.deepEqual(mix3(was, was.slice(0, 2), was), { games: show(was.slice(0, 2)), kept: 0, gone: 0 });
});

test('a schedule nobody ever changed by hand gives way to one somebody did', () => {
  const [mine, theirs] = [{ games: [g('u', 'h', 'A', 'Fri', '9')] }, { games: [g('u', 'h', 'A', 'Fri', '10')] }];
  const never = () => false;
  assert.deepEqual(show(mix(mine, { ...theirs, scheduleAt: 1 }, never, never).next.games), ['uh A Fri 10']);
  assert.deepEqual([show(mix({ ...mine, scheduleAt: 1 }, theirs, never, never).next.games), mix(mine, theirs, never, never).kept], [['uh A Fri 9'], 1]);
});

test('the same two teams twice: a result goes to neither when nobody can tell which game it was', () => {
  const mine = { games: [g('u', 'h', 'A', 'Fri', '9'), g('u', 'h', 'A', 'Fri', '3')], scheduleAt: 2 };
  assert.deepEqual(show(fillSchedule(mine, { games: [g('u', 'h', 'A', 'Fri', '5', [4, 2])], scheduleAt: 1 }).games), show(mine.games));
  assert.deepEqual(show(fillSchedule(mine, { games: [g('u', 'h', 'A', 'Fri', '3', [4, 2])], scheduleAt: 1 }).games), ['uh A Fri 9', 'uh A Fri 3 4-2']);
});

test('a scout’s log never changes a schedule that’s here, however new its own is', () => {
  const mine = { games: [g('u', 'h', 'A', 'Fri', '9'), g('u', 'd', 'A', 'Fri', '3')], scheduleAt: 1 };
  const theirs = { games: [g('u', 'h', 'A', 'Fri', '10', [4, 2]), g('u', 'q', 'A', 'Sat', '1')], scheduleAt: 9 };
  const m = fillSchedule(mine, theirs);
  assert.deepEqual([show(m.games), m.scheduleAt], [['uh A Fri 9 4-2', 'ud A Fri 3'], 1]);
  assert.deepEqual(show(fillSchedule({}, theirs).games), show(theirs.games), 'with none here, it’s a start');
});
