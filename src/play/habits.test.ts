import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anyHabits, forget, habitsOn, KEEP, LAYOUTS, learn, type Played, remember, Watch } from './habits.ts';

const line = (x: number, y: number) => Array.from({ length: 12 }, (_, i) => [4 + ((x - 4) * i) / 11, 60 + ((y - 60) * i) / 11]).flat();
const snake = (won = 0): Played => ({ run: line(50, 105), on: [], at: [[52, 106, 9, 4]], won, opps: [100, 20] });
const dorito = (won = 0): Played => ({ run: line(45, 15), on: [], at: [[46, 14, 9, -4]], won, opps: [100, 20] });
const times = (n: number, p: Played) => Array.from({ length: n }, () => p);
const shelf = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

test('the same run over and over gets more and more guns, all on that side', () => {
  const guns = [1, 2, 3, 4, 5, 6].map((n) => learn(times(n, snake()))!.guns);
  assert.deepEqual(guns, [...guns].sort());
  assert.equal(guns[0], 0);
  assert.ok(guns[2] >= 2 && guns[5] === 3, guns.join());
  assert.ok(learn(times(6, snake()))!.cross.every((c) => c.y > 75));
});
test('mixing it up keeps them guessing, and switching sides is noticed in a few points', () => {
  assert.ok(learn([snake(), dorito(), snake(), dorito(), snake(), dorito()])!.guns <= 1);
  const h = learn([...times(8, snake()), ...times(4, dorito())])!;
  assert.ok(h.cross[0].y < 45);
});
test('a point you won teaches them more', () => {
  const s = (won: number) => learn([dorito(), snake(won), dorito(), snake(won)])!.cross.find((c) => c.y > 75)!.s;
  assert.ok(s(1) > s(0));
});
test('they learn which side you lean out, and a slower level learns less', () => {
  const h = learn(times(4, snake()))!;
  assert.deepEqual([h.spots[0].x, h.spots[0].lean], [52, 1]);
  assert.ok(learn(times(4, snake()), 0.6)!.spots[0].s < h.spots[0].s);
  assert.equal(learn([]), null);
});
test('a setup that keeps losing is known to, and so is one that works', () => {
  const h = learn([{ ...snake(1), by: 'a' }, { ...snake(1), by: 'a' }, { ...snake(0), by: 'b', opps: [90, 90] }])!;
  assert.ok(h.plan('a') < -0.4 && h.plan('b') > 0 && h.plan('c') === 0);
  assert.ok(h.first(101, 21) < 0 && h.first(91, 91) > 0);
});
test('it writes down the break, what came after, and the bunkers, but not a teammate’s run as yours', () => {
  const w = new Watch(), b = { x: 50, y: 100 };
  for (let i = 0; i <= 20; i++) w.see(0.1, 4 + i * 2, 60 + i * 2, null, false, 0);
  for (let i = 0; i < 20; i++) w.see(0.1, 48, 100, b, true, 1);
  for (let i = 0; i <= 10; i++) w.see(0.1, 50 + i * 2, 100, null, false, 0);
  const p = w.end(1, []);
  assert.ok(p.run.at(-1)! <= 100 && p.on[0] >= 50 && p.on.length >= 6);
  assert.deepEqual(p.at, [[50, 100, 2, 2]]);
  const v = new Watch();
  v.see(0.1, 20, 60, null, false, 0);
  v.swap();
  v.see(0.1, 40, 20, null, false, 0);
  assert.deepEqual([v.end(0, []).run, v.end(0, []).on], [[20, 60], [40, 20]]);
});
test('kept by layout, only so much of it, and forgotten when asked', () => {
  const s = shelf();
  for (let i = 0; i < KEEP + 4; i++) remember('a', snake(), s);
  assert.equal(habitsOn('a', s).length, KEEP);
  assert.deepEqual(habitsOn('b', s), []);
  for (let i = 0; i < LAYOUTS; i++) remember('l' + i, dorito(), s);
  assert.deepEqual(habitsOn('a', s), []);
  assert.deepEqual([...s.m.keys()], ['dodgy:fps:habits']);
  assert.ok(anyHabits(s));
  forget(s);
  assert.ok(!anyHabits(s));
  s.m.set('dodgy:fps:habits', '[["a",[null,{"run":3}]],7]');
  assert.deepEqual(habitsOn('a', s), []);
  assert.doesNotThrow(() => remember('a', snake(), { ...s, setItem: () => { throw Error('full'); } }));
});
