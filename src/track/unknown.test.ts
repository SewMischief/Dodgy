import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnknown, nameUnknown, togglePlayer, unknownCount, withUnknowns } from './unknown.ts';
import type { Point } from './types.ts';

test('blanks are ?n ids, never real ids', () => {
  assert.equal(isUnknown('?1'), true);
  assert.equal(isUnknown('p12'), false);
});

test('I don\'t know count adds and removes blanks, within 5', () => {
  assert.deepEqual(withUnknowns(['a', 'b', 'c'], 2), ['a', 'b', 'c', '?1', '?2']);
  assert.deepEqual(withUnknowns(['a', 'b', 'c', '?1', '?2'], 1), ['a', 'b', 'c', '?1']);
  assert.deepEqual(withUnknowns(['a', 'b', 'c', 'd'], 3), ['a', 'b', 'c', 'd', '?1']);
  assert.deepEqual(withUnknowns(['a', '?2'], 2), ['a', '?2', '?1']);
  assert.equal(unknownCount(['a', '?1', '?3']), 2);
  // Starting short: max 4.
  assert.deepEqual(withUnknowns(['a', 'b', 'c'], 2, 4), ['a', 'b', 'c', '?1']);
});

test('picking a player never goes past 5; a pick takes a blank\'s place when full', () => {
  assert.deepEqual(togglePlayer(['a', '?1'], 'b'), ['a', 'b', '?1']);
  assert.deepEqual(togglePlayer(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(togglePlayer(['a', 'b', 'c', 'd', 'e'], 'f'), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(togglePlayer(['a', 'b', 'c', '?1', '?2'], 'f'), ['a', 'b', 'c', 'f', '?1']);
});

test('naming a blank later moves only that blank\'s actions to the player', () => {
  const p: Point = {
    id: 'p', sideA: 'left', lineupA: ['a', '?1'], lineupB: ['x', '?1'], beats: [1, 0, 0], started: true,
    events: [
      { id: '1', kind: 'move', team: 'A', player: '?1', phase: 0, beat: 1, x: 1, y: 1 },
      { id: '2', kind: 'out', team: 'B', player: 'x', phase: 0, beat: 1, x: 1, y: 1, by: { team: 'A', player: '?1' } },
      { id: '3', kind: 'move', team: 'B', player: '?1', phase: 0, beat: 1, x: 1, y: 1 },
    ],
    watch: [{ team: 'A', player: '?1', from: 1 }],
  } as Point;
  const q = nameUnknown(p, 'A', '?1', 'b');
  assert.deepEqual(q.lineupA, ['a', 'b']);
  assert.deepEqual(q.lineupB, ['x', '?1']);
  assert.equal(q.events[0].player, 'b');
  assert.equal(q.events[1].by?.player, 'b');
  assert.equal(q.events[2].player, '?1');
  assert.equal(q.watch?.[0].player, 'b');
  // Never onto a player already on the field.
  assert.equal(nameUnknown(p, 'A', '?1', 'a'), p);
});
