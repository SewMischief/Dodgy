import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCopy, emptyCopy, nextStart, type WatchCopy } from './copy.ts';

test('the next point starts from the last one’s start and result', () => {
  assert.deepEqual(nextStart([]), [0, 0]);
  assert.deepEqual(nextStart([{ start: [2, 1], outs: [], notes: [], win: 0 }]), [3, 1]);
  assert.deepEqual(nextStart([{ start: [2, 1], outs: [], notes: [], win: 1 }]), [2, 2]);
  assert.deepEqual(nextStart([{ start: [2, 1], outs: [], notes: [], win: -1 }]), [2, 1]);
});

const good = (): WatchCopy => ({
  ...emptyCopy('wc26', 'dev1'),
  by: 'Sam',
  at: 1,
  games: [{ g: 3, teams: ['Uprising', 'Cats'], points: [{ start: [0, 0], outs: [{ side: 1, num: '7', s: 12.5 }], win: 0, notes: ['snake side heavy'] }], jumps: [{ at: 5, text: 'they rush the dorito' }] }],
  notes: [{ team: 'Cats', text: 'always run the snake', at: 2 }],
});

test('a good copy is let in; a broken or oversized one is turned away', () => {
  assert.ok(checkCopy(good()));
  assert.ok(!checkCopy({ ...good(), kind: 'other' }));
  assert.ok(!checkCopy(null));
  const big = good();
  big.games[0].points[0].notes = ['x'.repeat(3000)];
  assert.ok(!checkCopy(big));
  const badScore = good();
  badScore.games[0].points[0].start = [-1, 0];
  assert.ok(!checkCopy(badScore));
  const badOut = good();
  (badOut.games[0].points[0].outs[0] as { side: number }).side = 2;
  assert.ok(!checkCopy(badOut));
});
