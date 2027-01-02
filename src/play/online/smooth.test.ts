import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Friend, MS } from './smooth.ts';
import type { Move } from './wire.ts';

const move = (m: Partial<Move> = {}): Move => ({
  x: 115, y: 60, a: 0, pi: 0, lx: 0, ly: 0, vx: 0, vy: 0, lift: 0, sunk: 0, step: 0, tk: 0, tw: 0, cr: 0, sw: 0,
  dive: 0, slide: 0, glide: 0, sT: 0, rise: 0, l0: 0, air: 0, arc: 0, rl: 0, st: 0, out: false, left: false, gun: false, full: false, hk: 0, ...m,
});
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not within ${by} of ${b}`);
/** Someone running at 20 ft a second, whose updates leave every `gap` ticks and take `late(i)` milliseconds. Pictures are 30 a second. */
function play(secs: number, late: (i: number) => number, { gap = 2, at = (t: number) => move({ x: 100 + t / 3, vx: 20, step: t / 3 }), each = (_f: Friend, _now: number) => {} } = {}) {
  const f = new Friend(), mail: Array<[number, number]> = [];
  for (let k = 0, i = 0; k < secs * 60; k += gap, i++) if (late(i) < 1e6) mail.push([k + late(i) * MS, k]);
  mail.sort((a, b) => a[0] - b[0]);
  let n = 0;
  for (let now = 0; now < secs * 60; now += 2) {
    while (n < mail.length && mail[n][0] <= now) f.got(mail[n][1], at(mail[n][1]), mail[n++][0]);
    each(f, now);
  }
  return f;
}

test('nobody is shown until their first update', () => assert.equal(new Friend().show(10), null));

test('a friend is shown where they really were, a short wait ago', () => {
  play(8, () => 40, {
    each: (f, now) => {
      const s = f.show(now);
      if (now > 120) near(s!.move.x, 100 + s!.k / 3, 0.01, 'x');
      if (s) near(s.k, now - f.wait, 1e-9, 'k');
    },
  });
});

test('the wait is as long as the slowest 1 in 20 takes, and one more update', () => near(play(20, () => 50, { each: (f, now) => void f.show(now) }).wait / MS, 50 + 38, 3));
test('a phone whose pictures fall right between two ticks isn’t shown later for it', () => {
  const f = new Friend();
  let now = 0;
  for (let i = 0; i < 600; i++) {
    // they leave evenly, but what's in them is from 3 ticks later, then 1, then 3
    const left = i * 2 + (i % 2 ? 1.01 : 0.99);
    for (; now < left + 6; now++) f.show(now);
    f.got(Math.floor(left), move(), left + 6);
  }
  near(f.wait / MS, 155, 2); // 100 on the way, 33 until the next one, and 17 because a tick is the closest they can say
  assert.equal(f.freezes, 0);
});
test('on a fast link the wait stops at 60 ms', () => near(play(20, () => 5, { each: (f, now) => void f.show(now) }).wait / MS, 60, 0.1));
test('on a bad link the wait stops at 260 ms', () => near(play(20, () => 500, { each: (f, now) => void f.show(now) }).wait / MS, 260, 0.1));
test('updates that come after newer ones don’t make the wait longer', () => near(play(20, (i) => (i % 3 ? 500 : 50), { each: (f, now) => void f.show(now) }).wait / MS, 50 + 100 + 5, 3));
test('a phone that draws 20 pictures a second gets a longer wait, so nobody stutters', () => {
  const f = play(20, () => 40, { gap: 3, each: (f, now) => void f.show(now) });
  near(f.wait / MS, 40 + 50 + 5, 4);
  assert.equal(f.freezes, 0);
});

test('the wait grows by 15% of the time that passes at most, and shrinks by 5%', () => {
  let was = 0, grew = 0, shrank = 0;
  play(30, (i) => (i > 300 && i < 600 ? 180 : 20), {
    each: (f, now) => {
      f.show(now);
      if (now > 2) { grew = Math.max(grew, (f.wait - was) / 2); shrank = Math.max(shrank, (was - f.wait) / 2); }
      was = f.wait;
    },
  });
  near(grew, 0.15, 1e-6);
  near(shrank, 0.05, 1e-6);
});

test('a turn past straight back goes the short way', () => {
  const f = new Friend();
  f.got(0, move({ a: 3.1 }), 2);
  f.got(20, move({ a: -3.1 }), 22);
  f.wait = 10;
  near(Math.abs(f.at(10)!.a), Math.PI, 0.001);
});

test('a dive, slide, glide, or rise is never blended from its start', () => {
  const f = new Friend(), t = { dive: 0.6, slide: 1, glide: 24, rise: 0.2 };
  f.got(0, move(), 2);
  f.got(4, move(t), 6);
  f.got(8, move({ dive: 0.5, slide: 0.9, glide: 20, rise: 0.1 }), 10);
  f.got(12, move(), 14);
  for (const k of ['dive', 'slide', 'glide', 'rise'] as const) {
    assert.equal(f.at(2)![k], 0, k + ' before it starts');
    near(f.at(6)![k], (t[k] + { dive: 0.5, slide: 0.9, glide: 20, rise: 0.1 }[k]) / 2, 1e-9, k);
    near(f.at(10)![k], { dive: 0.5, slide: 0.9, glide: 20, rise: 0.1 }[k], 1e-9, k + ' as it ends');
  }
});

test('the distance run carries on when it wraps around', () => {
  const f = new Friend();
  f.got(0, move({ step: 3276.5 }), 2);
  f.got(4, move({ step: 0.7 }), 6);
  near(f.at(2)!.step, 3277, 0.01);
});

test('a missing update: they carry on for 130 ms, then hold, and it counts as one freeze', () => {
  const xs: number[] = [];
  const f = play(6, (i) => (i > 90 && i < 110 ? 1e9 : 40), { each: (f, now) => { const s = f.show(now); if (s && now > 178 && now < 222) xs.push(s.move.x); } });
  assert.equal(f.freezes, 1);
  const steps = xs.slice(1).map((x, i) => x - xs[i]);
  assert.ok(steps.every((d) => d > -0.05 && d < 1.9), 'no step back, and no big jump: ' + steps.map((d) => d.toFixed(2)).join(' '));
});

test('lost, late, doubled, and out of order updates never freeze a friend when the next one comes in time', () => {
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const f = play(60, () => (r() < 0.05 ? 1e9 : 40 + r() * 25), { each: (f, now) => void f.show(now) });
  f.got(3, move(), 3601);
  assert.equal(f.freezes, 0);
});

test('starting a new point across the field, they’re there at once, and never slide over', () => {
  const at = (k: number) => move({ x: k < 120 ? 90 : 115, vx: 0 });
  play(4, () => 40, { at, each: (f, now) => { const s = f.show(now); if (s) assert.ok(s.move.x === 90 || s.move.x === 115, 'at ' + s.move.x); } });
});

test('asking twice for the same moment gives the same place', () => {
  play(3, (i) => 30 + (i % 5) * 20, { each: (f, now) => assert.deepEqual(f.show(now), f.show(now)) });
});

test('it says how late updates really came: the middle one, 9 in 10, 99 in 100, and the latest, in ms', () => {
  const f = play(3, (i) => (i === 80 ? 200 : 30 + (i % 10)));
  assert.deepEqual(f.spread(), [35, 39, 200, 200]);
  assert.deepEqual(new Friend().spread(), [0, 0, 0, 0]);
});
