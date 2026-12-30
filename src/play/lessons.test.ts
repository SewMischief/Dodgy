import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose, otherEnd, parts, teach, within, type Do } from './lessons.ts';
import type { Breakout } from '../track/types';
import { FAN } from '../track/runs.ts';

const five = (...steps: Breakout['slots'][0]['steps'][]) => Array.from({ length: 5 }, (_, i) => ({ label: `P${i + 1}`, steps: steps[i] ?? [] }));
const b = (o: Partial<Breakout>): Breakout => ({ id: 'a', layoutId: 'l', name: 'A', slots: five(), updatedAt: 1, ai: 1, ...o });
const corner = { beat: 1, x: 22, y: 98, path: [3.2, 46, 12, 80, 22, 98] };

test('only the breakouts picked for the AI are taught, and one with nothing in it isn’t', () => {
  const slots = five([corner]);
  assert.equal(teach([b({ slots, ai: undefined }), b({}), b({ slots, ai: 2 })]).lessons.length, 1);
});

test('a run keeps its drawn way, and shots along it stay where they were drawn', () => {
  const t = teach([b({ slots: five([{ ...corner, shots: [{ a: 0.2, b: 0.6, tx: 100, ty: 90 }, { a: 1, b: 1, tx: 120, ty: 80, still: true, fan: 80 }] }]) })]);
  const [run, shot] = t.lessons[0].slots[0];
  assert.ok(run.k === 'run' && shot.k === 'shoot');
  assert.deepEqual(run.path.at(-1), [22, 98]);
  assert.equal(run.shots.length, 1);
  assert.ok(Math.abs(run.shots[0].a - 0.2) < 0.01 && Math.abs(run.shots[0].b - 0.6) < 0.01);
  assert.equal(run.shots[0].fan, FAN.usual);
  assert.equal(shot.fan, 80);
  // and it's the way they face from there after the break
  assert.deepEqual(t.lines, [{ k: 'shoot', from: [22, 98], to: [120, 80], fan: 80, often: 1 }]);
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

test('the second run is one they take after the break too, and a shot from the box isn’t a fan from anywhere', () => {
  const t = teach([b({ own: false, slots: five([corner, { beat: 2, x: 53, y: 104, path: [22, 98, 53, 104] }], [{ beat: 1, x: 3.2, y: 53, shots: [{ a: 0, b: 0, tx: 104, ty: 88, still: true }] }]) })]);
  assert.deepEqual(t.lines, [{ k: 'run', from: [22, 98], to: [53, 104], often: 1 }]);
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

test('how often: by itself, Often is half the time, and with no idea of their own, always', () => {
  const l = [{ often: 1 as const }];
  assert.equal(choose(l, 3, () => 0.49), l[0]);
  assert.equal(choose(l, 3, () => 0.51), null);
  assert.equal(choose(l, 0, () => 0.99), l[0]);
  assert.equal(choose([], 0), null);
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

test('parts stay in order across the box, and there is one for every player', () => {
  const l = teach([b({ slots: five([corner], [], [{ beat: 1, x: 9, y: 60 }], [], [{ beat: 1, x: 22, y: 20 }]) })]).lessons[0];
  for (let i = 0; i < 50; i++) {
    const got = parts(l, 5).filter((s) => s.length).map((s) => (s[0] as Do & { k: 'run' }).path.at(-1)![0]);
    assert.deepEqual(got, [22, 9, 22]);
    assert.equal(parts(l, 5).length, 5);
    assert.equal(parts(l, 2).filter((s) => s.length).length, 2);
  }
});
