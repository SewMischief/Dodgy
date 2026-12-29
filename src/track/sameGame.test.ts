// Which scouts' logs are of the same game, when the game has another name on each device.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameParts, matchParts, mayBeSame, say, together } from './sameGame.ts';
import type { Match, Point } from './types';

const T = 1.8e12;
const MIN = 60_000;
/** Points starting this many minutes in, each a minute long. */
const pts = (...at: number[]) => at.map((m, i) => ({ id: `p${i}`, began: T + m * MIN, ended: T + (m + 1) * MIN, events: [] }) as unknown as Point);
const log = (id: string, name: string, points: Point[] = [], more: Partial<Match> = {}) =>
  ({ id, key: `t:x-y:${name}`, tournamentId: 't', teamA: 'x', teamB: 'y', points, createdAt: 1, updatedAt: 1, staff: id, ...more }) as Match;
const games = (...list: Match[]) => matchParts(list).map((g) => g.flat().map((m) => m.id).sort().join('')).sort();
const none = () => false;

test('two logs made while the same points were played are one game, whatever each scout called it', () => {
  assert.deepEqual(games(log('a', 'quarterfinal', pts(0, 5, 10)), log('b', 'quarters', pts(0.1, 5.1, 10.2))), ['ab']);
  assert.deepEqual(games(log('a', 'fri 9', pts(0, 5, 10)), log('b', 'fri 10', pts(5, 10, 15))), ['ab'], 'each missed a point');
  assert.deepEqual(games(log('a', 'final', pts(0)), log('b', 'finals', pts(0)), log('c', 'final', [])), ['abc']);
});

test('the same teams at another time, or other teams at the same time, are two games', () => {
  assert.deepEqual(games(log('a', 'prelim', pts(0, 5)), log('b', 'final', pts(300, 305))), ['a', 'b']);
  assert.deepEqual(games(log('a', 'prelim', pts(0, 5)), log('b', 'prelim', pts(0, 5), { teamB: 'z', key: 't:x-z:prelim' })), ['a', 'b']);
  assert.deepEqual(games(log('a', 'prelim', pts(0, 5)), log('b', 'prelims', pts(0, 5), { tournamentId: 'u' })), ['a', 'b']);
  // One point that happens to fall in with another says too little.
  assert.deepEqual(games(log('a', 'one', pts(0, 5, 10, 15)), log('b', 'two', pts(2.5, 5, 7.5, 12.5))), ['a', 'b']);
});

test('a result tapped a day late doesn’t join the game with the next one those teams played', () => {
  const late = pts(0, 5, 10);
  const DAY = 24 * 60;
  late[2] = { ...late[2], ended: T + (DAY + 60) * MIN };
  assert.deepEqual(games(log('a', 'prelim', late), log('b', 'final', pts(DAY, DAY + 5, DAY + 10))), ['a', 'b']);
  assert.equal(mayBeSame([log('a', 'prelim', late)], [log('b', 'final', pts(DAY))], none), false);
  // Tapped late in the middle, or the same game: still joined.
  assert.deepEqual(games(log('a', 'prelim', late), log('b', 'prelims', pts(0, 5, 10))), ['ab']);
  assert.deepEqual(games(log('a', 'prelim', [{ ...late[0], ended: T + 90 * MIN }, ...late.slice(1)]), log('b', 'final', pts(30, 35, 40))), ['a', 'b']);
});

test('no times: never joined by a guess, but asked about', () => {
  const [a, b] = [log('a', 'quarterfinal', pts(0)), log('b', 'quarters')];
  assert.deepEqual(games(a, b), ['a', 'b']);
  assert.equal(mayBeSame([a], [b], none), true);
  // Played at different times, both on the schedule, the same scout, or the built-in games: they're two.
  assert.equal(mayBeSame([a], [log('b', 'x', pts(300))], none), false);
  assert.equal(mayBeSame([a], [b], () => true), false);
  assert.equal(mayBeSame([a], [{ ...b, staff: 'a' }], none), false);
  assert.equal(mayBeSame([a], [{ ...b, dayOnly: true }], none), false);
});

test('what someone says wins, can be taken back, and isn’t asked again', () => {
  const [a, b] = [log('a', 'quarterfinal'), log('b', 'quarters', [], { imported: true })];
  const yes = say([b], [a], true, 1);
  assert.deepEqual([yes.id, games(yes, b), mayBeSame([yes], [b], none)], ['a', ['ab'], false]);
  const no = say([yes], [b], false, 2);
  assert.deepEqual([games(no, b), mayBeSame([no], [b], none)], [['a', 'b'], false]);
  // On another device, where the older word is on the other log.
  assert.deepEqual(games(no, { ...b, same: { a: { yes: true, at: 1 } } }), ['a', 'b']);
  assert.equal(a.same, undefined, 'a log is never changed');
});

test('two said to be apart stay apart, even when both were played at the same time as a third', () => {
  const [a, b, c] = [log('a', 'one', pts(0)), log('b', 'two', pts(0)), log('c', 'three', pts(0))];
  assert.deepEqual(games(a, b, c), ['abc']);
  assert.equal(games(say([a], [b], false, 1), b, c).length, 2);
});

test('logs with one name stay together as one part', () => {
  const parts = gameParts([log('a', 'one'), log('b', 'one'), { ...log('c', 'two'), same: { a: { yes: true, at: 1 } } }] as never);
  assert.deepEqual(parts.map((g) => g.map((p) => p.length)), [[2, 1]]);
});

test('times that only partly line up say nothing for sure', () => {
  assert.equal(together([[0, 10]], undefined), undefined);
  assert.equal(together([[T, T + MIN]], [[T + 100 * MIN, T + 101 * MIN]]), false);
});
