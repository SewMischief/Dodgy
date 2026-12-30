import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plant, stride, take, type Steps } from './gait.ts';

/** Runs for a while at one speed, and gives back every picture. */
const go = (speed: number, way: number, pics = 120): Steps[] => { const s = stride(); return Array.from({ length: pics }, () => take(s, speed, way, speed / 60, 1 / 60)); };

test('a foot on the ground holds still, at every speed and going any way', () => {
  for (const speed of [4.2, 8, 13, 20, 28]) for (const way of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const p = go(speed, way).slice(40), slips: number[] = [];
    // on the ground: the ball of the foot is down now, and in the pictures on both sides
    const ball = (q: Steps, s: 0 | 1) => [0, 1, 2].map(i => q.foot[s][i]! + q.toe[s][i]! * .45 - q.sole[s][i]! * .252);
    for (const s of [0, 1] as const) for (let i = 1; i < p.length; i++) {
      const a = ball(p[i - 1]!, s), b = ball(p[i]!, s); if (a[1]! > .05 || b[1]! > .05) continue;
      slips.push(Math.hypot((b[0]! - a[0]!) * 60 + Math.cos(way) * speed, (b[2]! - a[2]!) * 60 + Math.sin(way) * speed) / speed);
    }
    slips.sort((a, b) => a - b);
    assert.ok(slips.length > 8 && slips[slips.length >> 1]! < .12, `${speed} ft/s going ${way.toFixed(1)}: ${slips.length} pictures, slips ${slips[slips.length >> 1]}`);
  }
});

test('nobody bounces: the hips and collar stay level', () => {
  for (const speed of [4.2, 10, 18, 28]) for (const part of ['hip', 'neck'] as const) {
    const y = go(speed, 0).slice(20).map(q => q[part][1]);
    assert.ok(Math.max(...y) - Math.min(...y) < .09, `${speed} ft/s: the ${part} moves ${((Math.max(...y) - Math.min(...y)) * 12).toFixed(1)} in`);
  }
});

test('the hips turn toward where you run, never all the way around', () => {
  const turn = (way: number) => { const a = go(28, way).at(-1)!.ahead; return Math.atan2(a[2], a[0]) * 180 / Math.PI; };
  assert.ok(turn(Math.PI / 2) > 40 && turn(-Math.PI / 2) < -40);
  assert.ok(Math.abs(turn(Math.PI)) < 40, 'running straight back, you keep facing ahead');
});

test('turning right around starts from where everything was', () => {
  const s = stride(); let was: Steps | null = null;
  for (let i = 0; i < 90; i++) { const q = take(s, 12, i < 45 ? 0 : Math.PI, .2, 1 / 60); if (was && i > 10) for (const f of [0, 1] as const) assert.ok(Math.hypot(...q.foot[f].map((v, k) => v - was!.foot[f][k]!)) < .9, `picture ${i}`); was = q; }
});

test('a stride can start with either foot planted ahead', () => {
  for (const right of [true, false]) { const s = stride(); plant(s, right, 20); const q = take(s, 20, 0, 0, 1 / 60), f = right ? 1 : 0; assert.ok(q.foot[f][0] > q.foot[1 - f]![0] + 1 && q.foot[f][1] < .45); }
});
