import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointSlots, startScores } from './pointMatch.ts';

const pts = (w: string) => [...w].map((c) => ({ winner: c === 'A' ? 'A' : c === 'B' ? 'B' : 'none' }) as const);

test('the score at each point’s start is counted from earlier points', () => {
  assert.deepEqual(startScores(pts('AAB')), [[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual(startScores(pts('A-B')), [[0, 0], [1, 0], [1, 0]]);
});

test('a scoreboard fix wins, and counting carries on from it', () => {
  assert.deepEqual(startScores([{ winner: 'A' }, { winner: 'B', start: [2, 0] }, { winner: 'A' }]), [[0, 0], [2, 0], [2, 1]]);
});

test('identical copies line up point for point', () => {
  assert.deepEqual(pointSlots([{ points: pts('AAB') }, { points: pts('AAB') }]), [[0, 0], [1, 1], [2, 2]]);
});

test('a copy that missed a point leaves a gap instead of shifting the rest', () => {
  // The second copy missed point 2 (1-0), and fixed its score to the board for the next one.
  const missed = [{ winner: 'A' as const }, { winner: 'B' as const, start: [2, 0] as [number, number] }];
  assert.deepEqual(pointSlots([{ points: pts('AAB') }, { points: missed }]), [[0, 0], [1, -1], [2, 1]]);
});

test('copies with the same number of points line up as they are, even if one forgot a winner', () => {
  assert.deepEqual(pointSlots([{ points: pts('AAB') }, { points: [{ winner: 'A' }, {}, { winner: 'B' }] }]), [[0, 0], [1, 1], [2, 2]]);
});

test('a point with no score falls back to its order within that score', () => {
  assert.deepEqual(pointSlots([{ points: pts('A-B') }, { points: pts('AB') }]), [[0, 0], [1, 1], [2, -1]]);
  assert.deepEqual(pointSlots([{ points: pts('A-BA') }, { points: pts('A-A') }]), [[0, 0], [1, 1], [2, 2], [3, -1]]);
});

test('a point only another copy has is put in score order', () => {
  assert.deepEqual(pointSlots([{ points: pts('A') }, { points: pts('AB') }]), [[0, 0], [-1, 1]]);
});
