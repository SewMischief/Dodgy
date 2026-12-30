import test from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Point, TrackEvent } from './types.ts';

const { nextFives, startsShort, withLines } = await import('./lines.ts');
const { newPoint } = await import('./logic.ts');

const L1 = ['a', 'b', 'c', 'd', 'e'];
const L2 = ['f', 'g', 'h', 'i', 'j'];
const roster = [...L1, ...L2, 'k'];
const point = (A: string[], B: string[] = ['x', '?1'], more: Partial<Point> = {}): Point => ({ id: A.join(''), sideA: 'left', lineupA: A, lineupB: B, events: [], beats: [1, 0, 0], started: true, done: true, ...more });
const match = (...points: Point[]) => ({ id: 'm', points }) as unknown as Match;
const pen = (text?: string): TrackEvent => ({ id: 'e', phase: 0, beat: 1, kind: 'penalty', team: 'A', player: 'a', x: 0, y: 0, level: 'minor', text });

test('the five just on comes first, then earlier fives, newest first', () => {
  const m = match(point(L2), point(['a', 'b', 'c', 'd', 'k']), point(L1));
  assert.deepEqual(nextFives(m, 2, 'A', roster), { now: L1, before: [['a', 'b', 'c', 'd', 'k'], L2] });
});

test('the same five in another order is one line, and never the one just on', () => {
  const m = match(point([...L1].reverse()), point(L2), point([...L2].reverse()), point(L1));
  assert.deepEqual(nextFives(m, 3, 'A', roster).before, [[...L2].reverse()]);
});

test('only a whole five of known players is remembered', () => {
  const m = match(point(['f', 'g', 'h', 'i', '?1']), point(['f', 'g', 'h', 'i']), point(['f', 'g', 'h', 'i', 'gone']), point(L1));
  assert.deepEqual(nextFives(m, 3, 'A', roster).before, []);
});

test('the five just on may have someone nobody knew, but is never a short team', () => {
  assert.deepEqual(nextFives(match(point(['a', 'b', 'c', '?1', '?2'])), 0, 'A', roster).now, ['a', 'b', 'c', '?1', '?2']);
  assert.equal(nextFives(match(point(L1.slice(0, 4))), 0, 'A', roster).now, undefined);
});

test('at most two earlier fives, and none from later points or ones that never started', () => {
  const l = (x: string) => ['a', 'b', 'c', x, 'k'];
  const m = match(point(l('f')), point(l('g')), point(l('h')), point(l('i'), undefined, { started: false, done: undefined }), point(L1), point(L2));
  assert.deepEqual(nextFives(m, 4, 'A', roster).before, [l('h'), l('g')]);
});

test('team B has its own', () => {
  const m = match(point(L1, L2), point(L1, ['?1', '?2', '?3', '?4', '?5']));
  assert.deepEqual(nextFives(m, 1, 'B', roster), { now: ['?1', '?2', '?3', '?4', '?5'], before: [L2] });
});

test('a team that starts the next point short is offered nothing: four play, and nobody said which', () => {
  const m = match(point(L2), point(L1, undefined, { events: [pen('carry')] }));
  assert.equal(startsShort(m.points[1], 'A'), 1);
  assert.equal(startsShort(m.points[1], 'B'), 0);
  assert.deepEqual(nextFives(m, 1, 'A', roster), { before: [] });
  assert.equal(startsShort(point(L1, undefined, { events: [pen()] }), 'A'), 0);
});

test('what comes back is a copy, so changing the next point never changes an old one', () => {
  const m = match(point(L2), point(L1));
  nextFives(m, 1, 'A', roster).before[0].pop();
  assert.equal(m.points[0].lineupA.length, 5);
});

test('a team nobody picked stays empty, even after a point it started short with nobody picked', () => {
  const m = match(point(L1, L2), point([], L2, { shortA: 1, winner: 'A' }));
  assert.deepEqual(withLines(newPoint(m), {}).lineupA, []);
  const p = withLines(newPoint(m), { B: L2 });
  assert.deepEqual([p.lineupA, p.lineupB], [[], L2]);
});
