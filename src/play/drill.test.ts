import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestOf, bunkerLabel, loadTimes, MAX_REPS, saveTimes, type BreakRep } from './drill.ts';

const rep = (id: string, secs: number): BreakRep => ({ id, at: 1, secs, to: 'Can', route: [4, 60, 20, 50] });
const box = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

test('breakout times saved by the older Play still open, under the same name', () => {
  const s = box();
  s.m.set('dodgy:drills:f1', JSON.stringify([rep('a', 3.21), null, { secs: 'x' }]));
  assert.deepEqual(loadTimes('f1', s).map((r) => r.id), ['a']);
  saveTimes('f1', [...loadTimes('f1', s), rep('b', 2.5)], s);
  assert.deepEqual([...s.m.keys()], ['dodgy:drills:f1']);
  assert.equal(bestOf(loadTimes('f1', s))!.id, 'b');
  s.m.set('dodgy:drills:f2', '{oops');
  assert.deepEqual(loadTimes('f2', s), []);
});

test('a full list drops the oldest time, never the best one', () => {
  const s = box();
  const kept = saveTimes('f', [rep('best', 1), ...Array.from({ length: MAX_REPS }, (_, i) => rep('r' + i, 3))], s);
  assert.equal(kept.length, MAX_REPS);
  assert.equal(kept[0].id, 'best');
  assert.equal(kept.at(-1)!.id, 'r' + (MAX_REPS - 1));
});

test('a bunker is called by its own name, or its kind and place', () => {
  assert.equal(bunkerLabel({ x: 40.2, y: 100, name: 'Dallas' }, 'Can'), 'Dallas');
  assert.equal(bunkerLabel({ x: 40.2, y: 100 }, 'Can'), 'Can (bottom, 40 ft)');
});
