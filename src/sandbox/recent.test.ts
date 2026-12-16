import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recentLayouts } from './recent.ts';

const l = (id: string, updatedAt: number, start = '', count = 10) => ({ id, name: id, updatedAt, count, start });

test('Home shows free fields first, newest change first, then the newest event layouts', () => {
  const free = [l('f1', 1), l('f2', 5)];
  const all = [...free, l('wc21', 9, '2021-11-11'), l('ls26', 1, '2026-09-17')];
  assert.deepEqual(recentLayouts(free, all).map((r) => [r.id, r.free]), [['f2', true], ['f1', true]]);
  assert.deepEqual(recentLayouts([free[0]], all).map((r) => [r.id, r.free]), [['f1', true], ['ls26', false]]);
});

test('a first visit (no free fields) still shows two event layouts with bunkers, never empty ones', () => {
  const all = [l('empty', 9, '2027-01-01', 0), l('wc21', 9, '2021-11-11'), l('ls26', 1, '2026-09-17'), l('mw26', 1, '2026-06-25')];
  assert.deepEqual(recentLayouts([], all).map((r) => r.id), ['ls26', 'mw26']);
});
