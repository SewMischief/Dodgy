import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combineWatch, withCopy } from './combine.ts';
import { emptyCopy, type WatchCopy, type WatchPoint } from './copy.ts';

const pt = (start: [number, number], win: 0 | 1 | -1 | undefined, outs: Array<[0 | 1, string, number]>, notes: string[] = []): WatchPoint => ({ start, win, outs: outs.map(([side, num, s]) => ({ side, num, s })), notes });
const copy = (dev: string, by: string, points: WatchPoint[], jumps: WatchCopy['games'][0]['jumps'] = []): WatchCopy => ({ ...emptyCopy('wc', dev), by, at: 1, games: [{ g: 4, teams: ['Uprising', 'Cats'], points, jumps }] });

test('the most-agreed answer wins, and only even splits are listed', () => {
  const a = copy('a', 'Ann', [pt([0, 0], 0, [[1, '7', 10], [1, '3', 30]]), pt([1, 0], 1, [[0, '9', 5]])]);
  const b = copy('b', 'Ben', [pt([0, 0], 0, [[1, '7', 14]]), pt([1, 0], 1, [])]);
  const c = copy('c', 'Cy', [pt([0, 0], 0, [[1, '7', 12]]), pt([1, 0], 0, [[0, '9', 7]])]);
  const r = combineWatch([a, b, c], 4)!;
  assert.equal(r.points.length, 2);
  const p0 = r.points[0];
  assert.deepEqual(p0.outs.map((o) => [o.num, o.votes, o.of, o.out, o.split, o.s]), [['7', 3, 3, true, false, 12], ['3', 1, 3, false, false, 30]]);
  assert.equal(p0.win, 0);
  const p1 = r.points[1];
  assert.deepEqual(p1.outs.map((o) => [o.num, o.out]), [['9', true]]);
  assert.equal(p1.win, 1);
  assert.equal(r.splits, 0);
});

test('an even vote is a split for the coach, and dropping a watcher takes their copy out', () => {
  const a = copy('a', 'Ann', [pt([0, 0], 0, [[1, '7', 10]])]);
  const b = copy('b', '', [pt([0, 0], 1, [])]);
  const r = combineWatch([a, b], 4)!;
  assert.equal(r.splits, 2); // #7 out 1–1, and the winner 1–1
  assert.equal(r.points[0].win, undefined);
  assert.deepEqual(r.watchers.map((w) => w.by), ['Ann', 'A watcher']);
  const d = combineWatch([a, b], 4, ['b'])!;
  assert.equal(d.splits, 0);
  assert.equal(d.points[0].outs[0].out, true);
  assert.deepEqual(d.watchers.map((w) => w.dropped), [false, true]);
});

test('a watcher who missed a point leaves a gap, and jump-in notes come in time order', () => {
  const a = copy('a', 'Ann', [pt([0, 0], 0, []), pt([1, 0], 0, []), pt([2, 0], 1, [[0, '2', 3]])]);
  const b = copy('b', 'Ben', [pt([2, 0], 1, [[0, '2', 4]])], [{ at: 9, text: 'zone' }, { at: 2, text: 'rush', score: [2, 0] }]);
  const r = combineWatch([a, b], 4)!;
  assert.deepEqual(r.points.map((p) => p.seenBy), [1, 1, 2]);
  assert.equal(r.points[2].outs[0].votes, 2);
  assert.deepEqual(r.jumps.map((j) => j.text), ['rush', 'zone']);
  assert.equal(combineWatch([a], 5), null);
});

test('a newer copy from the same phone replaces the older one', () => {
  const a1 = copy('a', 'Ann', []);
  const a2 = { ...copy('a', 'Ann', [pt([0, 0], 0, [])]), at: 2 };
  assert.deepEqual(withCopy(withCopy([], a1), a2), [a2]);
  assert.equal(withCopy([a1], { ...a2, ev: 'other' }).length, 2);
});
