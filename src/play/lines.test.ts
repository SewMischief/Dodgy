import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asText, choose, loadLines, otherEnd, onBreak, same, saveLines, type Line } from './lines.ts';

const box: Line = { k: 'run', to: [22, 98], often: 2 }, some: Line = { k: 'run', to: [23, 23], often: 0 }, mid: Line = { k: 'shoot', from: [53, 104], to: [118, 84], often: 1 };
const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const share = (f: () => boolean, n = 20000) => { let k = 0; for (let i = 0; i < n; i++) if (f()) k++; return k / n; };

test('each layout keeps its own lines, and an empty one is dropped', () => {
  const m = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage;
  assert.deepEqual(loadLines('a'), []);
  assert.ok(saveLines('a', [box, mid]));
  saveLines('b', [some]);
  assert.deepEqual(loadLines('a'), [box, mid]);
  saveLines('a', []);
  assert.deepEqual(JSON.parse(m.get('dodgy:fps:lines')!), { b: [some] });
  m.set('dodgy:fps:lines', 'broken');
  assert.deepEqual(loadLines('b'), []);
});

test('the other team gets the lines from its own end, and flipping twice changes nothing', () => {
  assert.deepEqual(otherEnd([box, mid]), [{ ...box, to: [128, 98] }, { ...mid, from: [97, 104], to: [32, 84] }]);
  assert.deepEqual(otherEnd(otherEnd([box, mid])), [box, mid]);
});

test('on the break, a line happens as often as it says, and only lines from the box do', () => {
  const r = seeded();
  assert.ok(Math.abs(share(() => onBreak([box], r).length === 1) - 0.85) < 0.02);
  assert.ok(Math.abs(share(() => onBreak([some], r).length === 1) - 0.25) < 0.02);
  assert.equal(share(() => onBreak([mid], r).length > 0, 50), 0);
});

test('after the break, a line is picked as often as it says, with room for their own ideas', () => {
  const r = seeded();
  for (const [often, want] of [[0, 0.25], [1, 0.5], [2, 0.75]] as const) assert.ok(Math.abs(share(() => !!choose([{ ...mid, often }], r)) - want) < 0.02);
  assert.equal(choose([], r), null);
});

test('a bunker is the same one after a small nudge, and the box is only the box', () => {
  assert.ok(same([53, 104], [54, 105]));
  assert.ok(!same([50, 99], [40, 99]));
  assert.ok(same(undefined, undefined));
  assert.ok(!same(undefined, [4, 60]));
});

test('Send is text that can be read back', () => {
  const t = asText('World Cup 2026', [box, mid]);
  assert.match(t, /^Dodgy AI lines for World Cup 2026\n/);
  assert.deepEqual(JSON.parse(t.split('\n')[1]), [box, mid]);
});
