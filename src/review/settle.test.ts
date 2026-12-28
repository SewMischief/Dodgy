import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickOf, shortPlace, sidesOf, stillOpen, toSettle, withKeep, withOff, withPick, withSwap, withoutFix } from './settle.ts';
import type { Combined, Conflict } from '../track/merge';
import type { Match } from '../track/types';

const side = (...copyIds: string[]) => ({ copyIds, names: copyIds, text: copyIds[0] });
const spot = (id: string, more: Partial<Conflict> = {}): Conflict => ({ id, pointIndex: 0, team: 'A', player: '1', what: 'breakout', options: [side('s1', 's2'), side('s3')], chosen: '', settled: false, ...more });
const game = (conflicts: Conflict[], mixed: string[] = []) =>
  ({ conflicts, logs: mixed.map((copyId) => ({ copyId, mixed: { ids: ['a', 'b'], at: [], count: 9 } })) }) as unknown as Combined;
const m = { id: 'm', picks: { old: 's1' } } as unknown as Match;

test('whole logs are asked about first, then breakouts, outs, and later spots, without what’s settled', () => {
  const c = game([spot('later', { what: 'spot' }), spot('out', { what: 'out' }), spot('b2', { pointIndex: 2 }), spot('done', { settled: true }), spot('b1', { pointIndex: 1, team: 'B' })], ['s3']);
  const ids = (list: ReturnType<typeof toSettle>) => list.map((a) => (a.kind === 'mixed' ? a.copyId : a.id));
  assert.deepEqual(ids(toSettle(c)), ['s3', 'b1', 'b2', 'out', 'later']);
  assert.deepEqual(ids(toSettle(c, 'B')), ['s3', 'b1']);
  assert.deepEqual([stillOpen(c, { kind: 'spot', id: 'b1' }), stillOpen(c, { kind: 'spot', id: 'gone' }), stillOpen(c, { kind: 'mixed', copyId: 's1' })], [true, false, false]);
});

test('an answer is one side, both in the order they went, or left open', () => {
  const k = spot('x');
  assert.deepEqual([[1], [1, 0], 'open' as const].map((s) => pickOf(k, s)), ['s3', 's3+s1', '?']);
  assert.deepEqual(['s2', 's3+s1', '?', ''].map((chosen) => sidesOf({ ...k, chosen })), [[0], [1, 0], [], []]);
});

test('answers are added to what’s there, and never change the copy itself', () => {
  assert.deepEqual(withPick(m, 'x', 's2').picks, { old: 's1', x: 's2' });
  const all = withOff(withKeep(withSwap(m, 's2', ['b', 'a']), 's2', ['d', 'c']), 's3', true);
  assert.deepEqual(all.fixes, { s2: { swap: [['b', 'a']], keep: ['c|d'] }, s3: { off: true } });
  assert.deepEqual(withoutFix(withoutFix(all, 's2', 'swap', 0), 's2', 'keep', 0).fixes!.s2, { swap: [], keep: [] });
  assert.equal(withOff(all, 's3', false).fixes!.s3.off, false);
  assert.deepEqual(m, { id: 'm', picks: { old: 's1' } });
});

test('names are cut to fit a small cell', () => {
  assert.deepEqual(['dorito 1', 'snake 2', 'snake', 'dallas', 'giant wedge', 'mini brick 2', 'can 2', undefined].map(shortPlace), ['D1', 'S2', 'S1', 'Dallas', 'Giant W', 'Mini B2', 'Can 2', 'Spot']);
});

test('who played and who won are asked about first, and who won belongs to both teams', () => {
  const whole = (what: 'won' | 'five', team?: 'A') => spot(what, { what, team, player: undefined });
  const c = game([spot('b1', { team: 'B' }), whole('won'), whole('five', 'A')]);
  const ids = (list: ReturnType<typeof toSettle>) => list.map((a) => (a.kind === 'spot' ? a.id : ''));
  assert.deepEqual([ids(toSettle(c)), ids(toSettle(c, 'B'))], [['five', 'won', 'b1'], ['won', 'b1']]);
});
