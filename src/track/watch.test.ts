import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beatSeconds, clockMs, momentAt, runClock, setClockMs, slotsIn, enough, everyoneWatched, gameWatched, notEnough, ord, pointSeconds, setGameWatched, shiftForInsert, toggleWatch, watched } from './watch.ts';
import type { Match, Point } from './types.ts';

const blank = (): Point => ({ id: 'p', sideA: 'left', lineupA: ['a1', 'a2'], lineupB: ['b1'], events: [], beats: [2, 2, 0] });

test('hold to watch a player from this beat on, hold again to stop', () => {
  let p = toggleWatch(blank(), { team: 'A', player: 'a1' }, ord(0, 2));
  assert.equal(watched(p, 'A', 'a1', ord(0, 1)), false, 'not before it started');
  assert.equal(watched(p, 'A', 'a1', ord(1, 2)), true);
  assert.equal(watched(p, 'A', 'a2', ord(1, 2)), false, 'only that player');
  p = toggleWatch(p, { team: 'A', player: 'a1' }, ord(1, 2));
  assert.equal(watched(p, 'A', 'a1', ord(1, 1)), true);
  assert.equal(watched(p, 'A', 'a1', ord(1, 2)), false, 'stopped from this beat on');
});

test('a mis-tap held again on the same beat leaves nothing behind', () => {
  const p = toggleWatch(toggleWatch(blank(), { team: 'B', player: 'b1' }, ord(1, 1)), { team: 'B', player: 'b1' }, ord(1, 1));
  assert.equal(p.watch, undefined);
});

test('watch everyone covers every player, and stops on its own toggle', () => {
  let p = toggleWatch(blank(), undefined, ord(0, 1));
  assert.ok(everyoneWatched(p, ord(1, 1)));
  assert.ok(watched(p, 'B', 'b1', ord(1, 1)));
  p = toggleWatch(p, undefined, ord(1, 1));
  assert.equal(everyoneWatched(p, ord(1, 1)), false);
  assert.ok(everyoneWatched(p, ord(0, 2)));
});

test('a moment slotted in after a rewind is stamped, and later stamps move with their moments', () => {
  const p0: Point = { ...blank(), clock: { '0:1': 0, '0:2': 2000, '1:1': 4000, '1:2': 6000, end: 9000 } };
  const p = shiftForInsert(p0, 1, 2, 5000);
  assert.deepEqual(p.clock, { '0:1': 0, '0:2': 2000, '1:1': 4000, '1:2': 5000, '1:3': 6000, end: 9000 });
  const beats = [{ phase: 0 as const, beat: 1 }, { phase: 0 as const, beat: 2 }, { phase: 1 as const, beat: 1 }, { phase: 1 as const, beat: 2 }];
  assert.deepEqual(momentAt(p0, beats, 5000), { phase: 1, beat: 1 }, 'the clock at 0:05 is in mid game moment 1');
  assert.equal(slotsIn(p0, 1, 1, 5000), true, 'Next there slots a new moment in');
  assert.equal(slotsIn(p0, 1, 1, 7000), false, 'past the next stamp, Next just steps on');
  assert.equal(slotsIn(p0, 1, 1, undefined), false);
});

test('the game clock runs on its own, can be set while running, and pauses', () => {
  let c = runClock(undefined, true, 1000);
  assert.equal(clockMs(c, 4000), 3000);
  c = setClockMs(c, 60000, 4000);
  assert.equal(clockMs(c, 5000), 61000, 'set, and still running');
  c = runClock(c, false, 6000);
  assert.equal(clockMs(c, 99000), 62000, 'paused');
  assert.equal(clockMs(setClockMs(c, -5, 0), 0), 0, 'never below zero');
});

test('a squeezed-in beat moves watch marks and drops the beat clock, which can no longer be trusted', () => {
  const p0: Point = { ...toggleWatch(blank(), { team: 'A', player: 'a1' }, ord(1, 2)), clock: { '0:1': 0, '0:2': 2000, '1:1': 4000, '1:2': 6000, end: 9000 } };
  const p = shiftForInsert(p0, 1, 1);
  assert.equal(p.watch![0].from, ord(1, 3));
  assert.deepEqual(p.clock, { '0:1': 0, end: 9000 });
  assert.equal(pointSeconds(p), 9);
});

test('beat seconds come only from a full set of clock stamps, never guessed', () => {
  const beats = [{ phase: 0 as const, beat: 1 }, { phase: 0 as const, beat: 2 }, { phase: 1 as const, beat: 1 }];
  const p: Point = { ...blank(), clock: { '0:1': 1000, '0:2': 4000, '1:1': 5000, end: 11000 } };
  assert.deepEqual(beatSeconds(p, beats), [3, 1, 6]);
  assert.equal(beatSeconds({ ...p, clock: { '0:1': 1000, '1:1': 5000, end: 11000 } }, beats), undefined, 'one beat not stamped');
  assert.equal(beatSeconds({ ...p, clock: { '0:1': 1000, '0:2': 4000, '1:1': 5000 } }, beats), undefined, 'no end');
});

test("a point's true length: game clock first, else the video's start and end", () => {
  assert.equal(pointSeconds({ ...blank(), clock: { '0:1': 2000, end: 47000 } }), 45);
  assert.equal(pointSeconds({ ...blank(), stream: 600, streamEnd: 652 }), 52);
  assert.equal(pointSeconds({ ...blank(), stream: 600 }), undefined);
  assert.equal(pointSeconds({ ...blank(), stream: 600, streamEnd: 590 }), undefined, 'end before start is a typo, not a time');
  const late = { ...blank(), beats: [1, 0, 0] as [number, number, number], clock: { '0:1': 2000, end: 2000 + 25 * 60000 } };
  assert.equal(pointSeconds(late), undefined, 'its result was tapped long after it ended');
  assert.equal(pointSeconds({ ...late, stream: 600, streamEnd: 652 }), 52);
  assert.equal(beatSeconds(late, [{ phase: 0, beat: 1 }]), undefined);
});

test('a percent needs 5 sightings from 2 games', () => {
  assert.equal(enough(1, 1), false);
  assert.equal(enough(5, 1), false);
  assert.equal(enough(5, 2), true);
  assert.equal(notEnough(1, 1), 'not enough data (needs 5)');
  assert.equal(notEnough(6, 1), 'all in 1 game · needs 2+ games');
});

test('the whole-game button marks every point watched start to end, and takes it off again', () => {
  const own = toggleWatch(blank(), { team: 'A', player: 'a1' }, ord(1, 1));
  const m: Match = { id: 'm', key: 'k', tournamentId: 't', teamA: 'x', teamB: 'y', pitA: 'left', points: [own, blank()], timeoutsA: 0, timeoutsB: 0, createdAt: 0, updatedAt: 0 };
  assert.equal(gameWatched(m), false);
  const on = setGameWatched(m, true);
  assert.equal(gameWatched(on), true);
  assert.ok(everyoneWatched(on.points[1], ord(0, 1)) && everyoneWatched(on.points[1], ord(2, 9)));
  const off = setGameWatched(on, false);
  assert.equal(gameWatched(off), false);
  assert.equal(off.points[1].watch, undefined);
  assert.ok(watched(off.points[0], 'A', 'a1', ord(1, 2)), "a player's own watch stays");
});
