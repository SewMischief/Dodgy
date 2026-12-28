import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Own, playedOf, putMove, setStep } from './ownSteps.ts';
import { spotAfter } from './breakoutPlay.ts';
import { toReal, spreadOut } from './spread.ts';
import type { Pt } from './runs.ts';

const point = (): Own => ({ id: 'p', sideA: 'left', lineupA: ['a', 'b', 'c', 'd', 'e'], lineupB: ['f', 'g', 'h', 'i', 'j'], events: [], beats: [1, 0, 0], steps: {}, started: true }) as unknown as Own;
let n = 0;
const id = () => 'e' + n++;
const run = (p: Own, path: Pt[], step = 1) => putMove(p, { team: 'A', player: 'a' }, step, toReal({ path, shots: [] }, spotAfter(playedOf(p), 0, step - 1)), id);

test('start spots are only drawn apart: the real ones are saved', () => {
  const real = playedOf(point());
  const drawn = spreadOut(real);
  assert.ok(Math.abs(drawn.starts![1][1] - drawn.starts![0][1] - 12.6) < 0.01);
  assert.equal(drawn.starts![0][0], real.starts![0][0]);
  const p = run(point(), [drawn.starts![0], [20, 30], [40, 22]]);
  const e = p.events.find((q) => q.kind === 'move')!;
  assert.deepEqual(e.path!.slice(0, 2), real.starts![0].map((v) => Math.round(v * 100) / 100));
  assert.deepEqual([e.x, e.y], [40, 22], 'the run still ends where the finger did');
  assert.deepEqual(spotAfter(spreadOut(playedOf(p)), 0, 1), [40, 22]);
});

test('drawing a run again and again from what is shown does not move it', () => {
  let p = run(point(), [spreadOut(playedOf(point())).starts![0], [20, 30], [30, 18], [40, 22]]);
  const first = p.events[0].path!;
  for (let k = 0; k < 10; k++) {
    const f = spreadOut(playedOf(p)).slots[0].steps[0].path!;
    p = run(p, Array.from({ length: f.length / 2 }, (_, i): Pt => [f[i * 2], f[i * 2 + 1]]));
  }
  const last = p.events[0].path!;
  assert.equal(last.length, first.length);
  first.forEach((v, i) => assert.ok(Math.abs(v - last[i]) < 0.15, `${i}: ${v} became ${last[i]}`));
});

test('someone who only shot from the start box is drawn apart too, and their next run starts there', () => {
  const w = { team: 'A' as const, player: 'a' };
  let p = putMove(point(), w, 1, { path: [], shots: [{ a: 0, b: 0, tx: 0, ty: 0, still: true, way: 'S' }] }, id);
  p = setStep(p, w, undefined);
  p = run(p, [spreadOut(playedOf(p)).starts![0], [30, 20]], 2);
  const d = spreadOut(playedOf(p));
  assert.deepEqual(spotAfter(d, 0, 1), d.starts![0]);
  assert.deepEqual(d.slots[0].steps[1].path!.slice(0, 2).map((v) => +v.toFixed(2)), d.starts![0].map((v) => +v.toFixed(2)));
  assert.deepEqual(p.events.find((q) => q.kind === 'move')!.path!.slice(0, 2), playedOf(point()).starts![0].map((v) => Math.round(v * 100) / 100));
});
