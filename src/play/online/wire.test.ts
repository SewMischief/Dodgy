import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asSent, pack, turnedCall, turnedMove, turnedShot, unpack, type Call, type Move, type Shot, type Update } from './wire.ts';

const move = (m: Partial<Move> = {}): Move => ({
  x: 33.27, y: 61.4, a: -2.9, pi: -0.31, lx: -1.9, ly: 2.6, vx: -29.7, vy: 30.3, lift: 0.5, sunk: 1.33, step: 812.35, tk: 1, tw: -0.8, cr: 0.25, sw: 0.45,
  dive: 0.42, slide: 1.1, glide: 31.4, sT: 1.3, rise: 0.2, l0: 1, air: 0.6, arc: 1.5, rl: 1.7, st: 1, out: false, left: true, gun: true, full: false, hk: 3, ...m,
});
const shot = (s: Partial<Shot> = {}): Shot => ({ id: 65535, k: 1000, x: 34.123, y: 61.987, z: 5.011, vx: 288.11, vy: -11.47, vz: 9.99, paint: 2, ...s });
const call = (c: Partial<Call> = {}): Call => ({ id: 7, k: 1001, out: true, own: false, x: 36.5, y: 58.25, z: 4.4, ...c });
const update = (u: Partial<Update> = {}): Update => ({ gen: 3, seq: 40000, k: 1003, point: 9, clear: false, move: move(), shots: [], calls: [], ...u });
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);

test('a move comes back as it was, to within what the eye can’t see', () => {
  const m = move();
  const back = unpack(pack(update({ move: m })))[0].move;
  const by: Partial<Record<keyof Move, number>> = { x: 0.005, y: 0.005, a: 0.0001, pi: 0.005, lx: 0.015, ly: 0.015, vx: 0.15, vy: 0.15, step: 0.025, glide: 0.1, arc: 0.01, sT: 0.005, slide: 0.005, rl: 0.005, sunk: 0.005, tw: 0.005 };
  for (const k of Object.keys(m) as Array<keyof Move>) {
    if (typeof m[k] === 'number') near(back[k] as number, m[k] as number, (by[k] ?? 0.0025) + 1e-9, k);
    else assert.equal(back[k], m[k], k);
  }
});

test('a move with nothing else is 39 bytes', () => assert.equal(pack(update()).length, 39));

test('who sent it, when, and which point come along', () => {
  const [u] = unpack(pack(update({ k: 4_000_000_123 }))), [c] = unpack(pack(update({ clear: true, shots: [asSent(shot())] })));
  assert.deepEqual([u.gen, u.seq, u.k, u.point, u.clear], [3, 40000, 4_000_000_123, 9, false]);
  assert.deepEqual([c.clear, c.shots.length], [true, 1]);
});

test('numbers past the edge stop at the edge, and never wrap around', () => {
  const back = unpack(pack(update({ move: move({ vx: -90, lx: 9, rl: 7, pi: -3 }) })))[0].move;
  near(back.vx, -38.1, 0.31, 'vx');
  near(back.lx, 3.81, 0.031, 'lx');
  near(back.rl, 2.55, 0.011, 'rl');
  near(back.pi, -1.27, 0.011, 'pi');
});

test('the distance run wraps around every 3,276.8 ft, and only that wraps', () => near(unpack(pack(update({ move: move({ step: 3276.8 + 12.5 }) })))[0].move.step, 12.5, 0.026, 'step'));

test('a shot flies the same on both phones: what’s sent is what comes back', () => {
  const s = asSent(shot());
  const back = unpack(pack(update({ shots: [s] })))[0].shots[0];
  assert.deepEqual(back, s);
  near(s.x, 34.123, 0.0051, 'x');
  near(s.vx, 288.11, 0.011, 'vx');
});

test('shots and calls keep their order, and their own times', () => {
  const u = update({ shots: [shot({ id: 1, k: 998 }), shot({ id: 2, k: 1003 })].map(asSent), calls: [call(), call({ id: 8, out: false, own: true, k: 1003 })] });
  const [back] = unpack(pack(u));
  assert.deepEqual(back.shots.map((s) => [s.id, s.k]), [[1, 998], [2, 1003]]);
  assert.deepEqual(back.calls.map((c) => [c.id, c.k, c.out, c.own]), [[7, 1001, true, false], [8, 1003, false, true]]);
});

test('several updates in one packet all come out', () => {
  const a = pack(update({ seq: 5, shots: [asSent(shot())] }));
  const b = pack(update({ seq: 4, calls: [call()] }));
  const both = new Uint8Array(a.length + b.length);
  both.set(a);
  both.set(b, a.length);
  assert.deepEqual(unpack(both).map((u) => u.seq), [5, 4]);
});

test('a broken packet gives what could be read, and never throws', () => {
  const a = pack(update({ shots: [asSent(shot())] }));
  assert.deepEqual(unpack(a.subarray(0, a.length - 3)), []);
  assert.deepEqual(unpack(new Uint8Array([9, 9, 9])), []);
  assert.deepEqual(unpack(new Uint8Array()), []);
});

test('from the other end, the field is turned half a turn', () => {
  const m = turnedMove(move({ x: 35, y: 60, a: 0, lx: 1, ly: -2, vx: 3, vy: 4 }));
  assert.deepEqual([m.x, m.y, m.lx, m.ly, m.vx, m.vy], [115, 60, -1, 2, -3, -4]);
  near(Math.abs(m.a), Math.PI, 1e-9, 'a');
  assert.equal(m.left, true, 'their left hand is still their left hand');
  const s = turnedShot(shot({ x: 36, y: 61, vx: 290, vy: 5, vz: 7, z: 5 }));
  assert.deepEqual([s.x, s.y, s.z, s.vx, s.vy, s.vz], [114, 59, 5, -290, -5, 7]);
  const c = turnedCall(call({ x: 100, y: 20, z: 3 }));
  assert.deepEqual([c.x, c.y, c.z], [50, 100, 3]);
});

test('turned twice, it’s back where it was', () => {
  const m = move();
  const back = turnedMove(turnedMove(m));
  near(back.x, m.x, 1e-9, 'x');
  near(Math.sin(back.a), Math.sin(m.a), 1e-9, 'a');
  near(Math.cos(back.a), Math.cos(m.a), 1e-9, 'a');
});
