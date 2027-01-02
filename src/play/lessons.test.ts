import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose, otherEnd, parts, teach as teachAll, takeTurns, within, type Do } from './lessons.ts';
import type { Breakout } from '../track/types';
import { FAN } from '../track/runs.ts';

const five = (...steps: Breakout['slots'][0]['steps'][]) => Array.from({ length: 5 }, (_, i) => ({ label: `P${i + 1}`, steps: steps[i] ?? [] }));
const b = (o: Partial<Breakout>): Breakout => ({ id: 'a', layoutId: 'l', name: 'A', slots: five(), updatedAt: 1, ...o });
const teach = (l: Breakout[], on = true) => teachAll(l.map((b) => ({ b, name: b.name, on })));
const corner = { beat: 1, x: 22, y: 98, path: [3.2, 46, 12, 80, 22, 98] };

test('one with nothing in it isn’t taught, and one that takes no turns is there only to be picked', () => {
  const slots = five([corner, { beat: 2, x: 53, y: 104 }]);
  assert.equal(teach([b({ slots }), b({})]).lessons.length, 1);
  const off = teach([b({ slots })], false);
  assert.deepEqual([off.lessons[0].on, off.lines.length], [false, 0]);
});

test('a run keeps its drawn way, and shots along it stay where they were drawn', () => {
  const t = teach([b({ slots: five([{ ...corner, shots: [{ a: 0.2, b: 0.6, tx: 100, ty: 90 }, { a: 1, b: 1, tx: 120, ty: 80, still: true, fan: 80 }] }]) })]);
  const [run, shot] = t.lessons[0].slots[0];
  assert.ok(run.k === 'run' && shot.k === 'shoot');
  assert.deepEqual(run.path.at(-1), [22, 98]);
  assert.equal(run.shots.length, 1);
  assert.ok(Math.abs(run.shots[0].a - 0.2) < 0.01 && Math.abs(run.shots[0].b - 0.6) < 0.01);
  assert.equal(run.shots[0].fan, 0); // a lane, right where it's drawn
  assert.equal(shot.fan, 80);
  // and it's the way they face from there after the break
  assert.deepEqual(t.lines, [{ k: 'shoot', from: [22, 98], to: [120, 80], fan: 80 }]);
});

test('a run drawn onto the tape ends a foot inside it, where players stop', () => {
  const t = teach([b({ slots: five([{ beat: 1, x: 60, y: 0, path: [3.2, 46, 30, 0, 60, 0] }, { beat: 2, x: 0, y: 120 }]) })]);
  const run = t.lessons[0].slots[0].find((d) => d.k === 'run');
  assert.ok(run?.k === 'run');
  assert.deepEqual(run.path.at(-1), [60, 1]);
  assert.ok(t.lessons[0].slots.flat().every((d) => d.k !== 'run' || d.path.every(([x, y]) => x >= 1 && x <= 149 && y >= 1 && y <= 119)));
});

test('stopping halfway to shoot splits the run in two', () => {
  const L = teach([b({ slots: five([{ ...corner, shots: [{ a: 0.5, b: 0.5, tx: 100, ty: 90, still: true }] }]) })]).lessons[0].slots[0];
  assert.deepEqual(L.map((d) => d.k), ['run', 'shoot', 'run']);
});

test('a delay lasts as long as it says, and each part of a run has its own marks', () => {
  const still = { a: 0.5, b: 0.5, tx: 100, ty: 90, still: true };
  const go = (shots: object[], marks?: object[]) => teach([b({ slots: five([{ ...corner, shots, ...(marks && { marks }) } as never]) })]).lessons[0].slots[0];
  assert.deepEqual(go([still]).map((d) => d.k === 'shoot' && d.t), [false, 0.8, false], 'as it was before they could be picked');
  assert.ok(go([still]).every((d) => !('marks' in d)));
  const [run, shoot, on] = go([{ ...still, secs: 1.5 }], [{ k: 'dive', at: 0.25 }, { k: 'run', at: 0.75 }, { k: 'slide', at: 1 }]);
  assert.ok(run.k === 'run' && shoot.k === 'shoot' && on.k === 'run');
  assert.equal(shoot.t, 1.5);
  assert.deepEqual(run.marks, [{ k: 'dive', at: 0.5 }]);
  assert.deepEqual(on.marks, [{ k: 'crawl', at: 0 }, { k: 'run', at: 0.5 }, { k: 'slide', at: 1 }]);
});

test('the second run is one they take after the break too, and a shot from the box isn’t a fan from anywhere', () => {
  const t = teach([b({ own: false, slots: five([corner, { beat: 2, x: 53, y: 104, path: [22, 98, 53, 104] }], [{ beat: 1, x: 3.2, y: 53, shots: [{ a: 0, b: 0, tx: 104, ty: 88, still: true }] }]) })]);
  assert.deepEqual(t.lines, [{ k: 'run', from: [22, 98], to: [53, 104] }]);
  assert.ok(t.lessons[0].waits);
  assert.deepEqual(t.lessons[0].slots[0].map((d) => d.beat), [1, 2]);
  assert.equal(t.lessons[0].slots[1][0].k, 'shoot');
});

test('the other team does the same from its own end', () => {
  const t = otherEnd(teach([b({ slots: five([{ ...corner, shots: [{ a: 1, b: 1, tx: 120, ty: 80, still: true }] }]) })]));
  assert.deepEqual((t.lessons[0].slots[0][0] as Do & { k: 'run' }).path.at(-1), [128, 98]);
  assert.deepEqual(t.lines[0].from, [128, 98]);
  assert.deepEqual(t.lines[0].to, [30, 80]);
});

test('after the break, a drawn way counts as much as an idea of their own', () => {
  assert.equal(choose(['a'], 1, () => 0.49), 'a');
  assert.equal(choose(['a'], 1, () => 0.51), null);
  assert.equal(choose([], 1, () => assert.fail('no roll')), null);
});

test('after the break they face that way, not right at the lane', () => {
  const t = teach([b({ slots: five([{ ...corner, shots: [{ a: 1, b: 1, tx: 120, ty: 80, still: true }] }]) })]);
  assert.equal((t.lines[0]).fan, FAN.usual);
  assert.deepEqual(within([22, 98], { to: [120, 80], fan: 0 }), [120, 80]);
});

test('breakouts take turns: none twice until all had one, and never two in a row', () => {
  const next = takeTurns();
  const L = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  let last = '';
  for (let round = 0; round < 200; round++) {
    const got = L.map(() => next(L)!.id);
    assert.equal(new Set(got).size, 4);
    assert.notEqual(got[0], last);
    last = got[3];
  }
  assert.equal(next([]), null);
  const one = takeTurns();
  assert.deepEqual([one([L[0]]), one([L[0]])], [L[0], L[0]]);
});

test('a fan: never outside it, and more often near the middle', () => {
  let mid = 0;
  for (let i = 0; i < 4000; i++) {
    const [x, y] = within([10, 20], { to: [110, 20], fan: 60 });
    const off = Math.abs(Math.atan2(y - 20, x - 10) * 180) / Math.PI;
    assert.ok(off <= 30.001);
    if (off < 15) mid++;
  }
  assert.ok(mid / 4000 > 0.7 && mid / 4000 < 0.8, String(mid / 4000));
});

test('parts stay in order across the box, and yours is only yours', () => {
  const at = (n: number) => [{ beat: 1, x: 20 + n, y: 20 + n * 20 }];
  const end = (d: Do[]) => (d.length ? (d[0] as Do & { k: 'run' }).path.at(-1)![0] - 20 : null);
  const all = teach([b({ slots: five(at(0), at(1), at(2), at(3), at(4)) })]).lessons[0];
  assert.deepEqual(parts(all, 5).map(end), [0, 1, 2, 3, 4]);
  assert.deepEqual(parts(all, 4, 2).map(end), [0, 1, 3, 4]);
  const some = teach([b({ slots: five(at(0), [], at(2), [], at(4)) })]).lessons[0];
  for (let i = 0; i < 50; i++) {
    assert.deepEqual(parts(some, 5).map(end), [0, null, 2, null, 4]);
    assert.ok(!parts(all, 2, 1).map(end).includes(1));
    assert.equal(parts(some, 2).filter((s) => s.length).length, 2);
  }
  assert.equal(parts(some, 0, 2).length, 0);
});
