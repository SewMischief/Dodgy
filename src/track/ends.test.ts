import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Point, TrackEvent } from './types';

const { newPoint, setResult, switchEnds } = await import('./logic.ts');

const move = (x: number, more: Partial<TrackEvent> = {}): TrackEvent => ({ id: 'e' + x, phase: 0, beat: 1, kind: 'move', team: 'A', player: 'a1', x, y: 20, ...more });
const pt = (sideA: 'left' | 'right', winner?: Point['winner'], events: TrackEvent[] = []): Point => ({ id: sideA + winner, sideA, lineupA: ['a1'], lineupB: ['b1'], events, beats: [1, 0, 0], winner, done: !!winner });
const match = (...points: Point[]): Match => ({ id: 'm', key: 'k', tournamentId: 't', teamA: 'A', teamB: 'B', pitA: 'left', points, timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1 });
const sides = (m: Match) => m.points.map((p) => p.sideA);

test('changing a finished point from No point to a win switches the ends of every point after it', () => {
  const m = match(pt('left', 'none'), pt('left', 'A'), pt('right', 'B'), pt('left'));
  const won = setResult(m, 0, { winner: 'B' });
  assert.deepEqual(sides(won), ['left', 'right', 'left', 'right']);
  assert.deepEqual(sides(setResult(won, 0, { winner: 'none' })), sides(m), 'and back');
  assert.deepEqual(sides(setResult(m, 1, { winner: 'B' })), sides(m), 'a different winner changes nothing');
});

test('what was logged goes along to the other end', () => {
  const drawn = move(40, { path: [5, 60, 40, 20], shooting: true });
  const m = match(pt('left', 'none'), pt('left', undefined, [drawn, move(40, { kind: 'aim', tx: 110, ty: 30 }), move(40, { kind: 'cover', split: '80L' })]));
  const [run, aim, cover] = setResult(m, 0, { winner: 'A' }).points[1].events;
  assert.deepEqual([run.x, run.y, run.path], [110, 20, [145, 60, 110, 20]]);
  assert.deepEqual([aim.tx, aim.ty], [40, 30]);
  assert.equal(cover.split, '80R');
});

test('spots someone already drew on the right end stay put', () => {
  const m = match(pt('left', 'none'), pt('left', undefined, [move(110)]));
  const p = setResult(m, 0, { winner: 'A' }).points[1];
  assert.deepEqual([p.sideA, p.events[0].x], ['right', 110]);
});

test('Switch ends fixes this point and the ones after, and new points follow from it', () => {
  const m = switchEnds(match(pt('left', 'A'), pt('right', 'A'), pt('left', 'A')), 1);
  assert.deepEqual(sides(m), ['left', 'left', 'right']);
  assert.equal(newPoint(m).sideA, 'left');
  // Already put right by hand: changing the first result doesn't undo that.
  const fixed = switchEnds(match(pt('left', 'none'), pt('left')), 1);
  assert.deepEqual(sides(setResult(fixed, 0, { winner: 'A' })), ['left', 'right']);
  const first = switchEnds(match(pt('left')), 0);
  assert.deepEqual([first.pitA, first.points[0].sideA], ['right', 'right']);
});

test('changing an earlier result leaves the ends someone set by hand after it', () => {
  const m = switchEnds(match(pt('left', 'none'), pt('left', 'B'), pt('right', 'A', [move(5)]), pt('left')), 2);
  assert.deepEqual(sides(m), ['left', 'left', 'left', 'right']);
  const fixed = setResult(m, 0, { winner: 'A' });
  assert.deepEqual(sides(fixed), ['left', 'right', 'left', 'right']);
  assert.deepEqual(fixed.points.slice(2), m.points.slice(2), 'spots stay too');
});

test('new points start on the pit side, and change ends only after a scored point', () => {
  assert.equal(newPoint(match()).sideA, 'left');
  assert.equal(newPoint(match(pt('left', 'none'))).sideA, 'left');
  assert.equal(newPoint(match(pt('left', 'B'))).sideA, 'right');
});

test('the same players again after a point that started short: the team is back to five', () => {
  const five = ['a1', 'a2', 'a3', 'a4', 'a5'];
  const four = five.slice(0, 4);
  const on = (lineupA: string[], shortA?: number): Point => ({ ...pt('left', 'A'), lineupA, shortA });
  const next = (...points: Point[]) => newPoint(match(...points), points.at(-1)).lineupA;
  assert.deepEqual(next(on(five), on(four, 1)), five);
  assert.deepEqual(next(on(five), on(['a1', 'a2', 'a4', 'a5'], 1)), five, 'whoever sat out');
  assert.deepEqual(next(on(five), on(four, 1), on(five.slice(0, 3), 2)), five, 'after two short points');
  // Someone else came on, or nobody saw who played before: the fifth isn't known, and isn't made up.
  assert.deepEqual(next(on(five), on(['a1', 'a2', 'a3', 'a9'], 1)), ['a1', 'a2', 'a3', 'a9', '?1']);
  assert.deepEqual(next(on(four, 1)), [...four, '?1']);
  assert.deepEqual(next(on(five), on([...four.slice(0, 3), '?1'], 1)), [...four.slice(0, 3), '?1', '?2']);
  // Four with no penalty is what the scout picked. New players start empty, and a line picked for the next point stays.
  assert.deepEqual(next(on(five), on(four)), four);
  assert.deepEqual(newPoint(match(on(five), on(four, 1))).lineupA, []);
  assert.deepEqual(newPoint(match(on(five), on(four, 1)), { ...on(['a1', 'a6', 'a7', 'a8', 'a9']) }).lineupA, ['a1', 'a6', 'a7', 'a8', 'a9']);
});
