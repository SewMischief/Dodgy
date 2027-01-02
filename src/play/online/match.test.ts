import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { News } from './link.ts';
import { dice, Match, type Ball, type Way } from './match.ts';
import { MS } from './smooth.ts';
import type { Call, Move, Shot, Update } from './wire.ts';

const move = (m: Partial<Move> = {}): Move => ({
  x: 35, y: 60, a: 0, pi: 0, lx: 0, ly: 0, vx: 0, vy: 0, lift: 0, sunk: 0, step: 0, tk: 0, tw: 0, cr: 0, sw: 0,
  dive: 0, slide: 0, glide: 0, sT: 0, rise: 0, l0: 0, air: 0, arc: 0, rl: 0, st: 0, out: false, left: false, gun: false, full: false, hk: 0, ...m,
});
const news = (n: Partial<News> = {}): News => ({ phase: 'play', point: 1, go: 1000, score: [0, 0], won: null, hits: [null, null], idle: false, set: { decide: 'target', look: 'slow' }, here: [1, 2], up: [true, true], ...n });
type Sent = Omit<Update, 'gen' | 'seq' | 'clear'>;
function phone(n: News | null = news(), seat = 0) {
  const sent: Sent[] = [], said: Array<Record<string, unknown>> = [];
  const way: Way = { clock: { ready: true, at: (now) => now }, seat, news: n, get other() { return this.news?.here[1 - seat] ?? 0; }, send: (u) => void sent.push(u), say: (m) => void said.push(m as Record<string, unknown>) };
  const m = new Match(way);
  return { m, way, sent, said };
}
/** On to this tick, with the friend's updates coming in this many ticks late, standing at their bunker. */
function to(m: Match, k: number, late = 0, them: Partial<Move> = {}, point = m.point) {
  while (m.k < k) {
    m.tick();
    if (late && m.k % 2 === 0) m.got([update({ k: m.k - late, point, move: move(them) })], m.k);
  }
}
const update = (u: Partial<Update> = {}): Update => ({ gen: 2, seq: 0, k: 1000, point: 1, clear: false, move: move(), shots: [], calls: [], ...u });
const shot = (s: Partial<Shot> = {}): Shot => ({ id: 1, k: 1000, x: 35, y: 60, z: 5, vx: 290, vy: 0, vz: 0, paint: 1, ...s });
const call = (c: Partial<Call> = {}): Call => ({ id: 1, k: 1000, out: true, own: false, x: 35, y: 60, z: 4, ...c });
const bullet = { x: 35, y: 60, z: 5, vx: 290, vy: 0, vz: 0, paint: 1 };
/** In the middle of a live point, with the friend shown this long ago. */
function live(late = 6, set: Partial<News['set']> = {}) {
  const p = phone(news({ set: { decide: 'target', look: 'slow', ...set } }));
  p.m.k = 700;
  to(p.m, 1100, late, {}, 1);
  p.sent.length = p.said.length = 0;
  return p;
}
const flown = (m: Match, b: Ball, ticks: number) => Array.from({ length: ticks }, () => (m.tick(), m.steps(b)));
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

test('each picture runs the ticks that passed on the room’s clock', () => {
  const { m } = phone();
  m.run(10_000);
  const k = (m.k += 1);
  const { ticks, part } = m.run(10_000 + 2.5 / MS);
  assert.equal(k, 600);
  assert.equal(ticks, 2);
  assert.ok(Math.abs(part - 0.5) < 0.01);
});

test('after a sleep it goes straight to now', () => {
  const { m } = phone();
  m.run(1000);
  m.k++;
  assert.equal(m.run(61_000).ticks, 1);
  assert.equal(m.k, 61_000 * MS - 1);
});

test('before the room’s clock is known, the game still runs', () => {
  const { m, way } = phone(null);
  way.clock = { ready: false, at: () => NaN };
  m.run(5000);
  const k = m.k;
  for (let i = m.run(5000 + 10 / MS).ticks; i; i--) m.tick();
  assert.ok(m.k - k >= 9 && m.k - k <= 11, `${m.k - k} ticks`);
});

test('alone until the friend is in, and alone again when they leave', () => {
  const { m, way } = phone(news({ phase: 'wait', here: [1, 0] }));
  m.tick();
  assert.equal(m.stage, 'alone');
  m.fresh = false;
  way.news = news({ go: 1000 });
  m.k = 900;
  m.tick();
  assert.equal(m.stage, 'count');
  m.fresh = false;
  way.news = news({ phase: 'wait', here: [1, 0] });
  m.tick();
  assert.deepEqual([m.stage, m.fresh], ['alone', true]);
});

test('a point begins with a 3 second count, and is live at go', () => {
  const { m } = phone(news({ go: 1000 }));
  m.k = 818;
  m.tick();
  assert.deepEqual([m.stage, m.point], ['over', -1]);
  m.fresh = false;
  m.tick();
  assert.deepEqual([m.stage, m.point, m.left, m.fresh], ['count', 1, 180, true]);
  m.k = 998;
  m.tick();
  assert.equal(m.stage, 'count');
  m.tick();
  assert.equal(m.stage, 'live');
});

test('the last point stays up, with who won it, until the next count', () => {
  const { m, way } = live();
  m.out[1] = true;
  m.fresh = false;
  way.news = news({ point: 2, go: m.k + 260, won: 0, score: [1, 0] });
  m.tick();
  assert.deepEqual([m.stage, m.result, m.out[1], m.fresh, m.point], ['over', 'won', true, false, 1]);
  m.k += 80;
  m.tick();
  assert.deepEqual([m.stage, m.out[1], m.fresh, m.point], ['count', false, true, 2]);
});

test('who won is said from this phone’s side', () => {
  for (const [won, result] of [[0, 'lost'], [1, 'won'], [-1, 'again']] as const) {
    const { m, way } = phone(news(), 1);
    m.k = 999;
    m.tick();
    way.news = news({ point: 2, go: 1300, won });
    m.tick();
    assert.equal(m.result, result);
  }
});

test('updates from another point don’t count', () => {
  const { m } = live();
  m.got([update({ point: 7, k: m.k, move: move({ x: 90 }), shots: [shot({ k: m.k })], calls: [call()] })], m.k);
  m.tick();
  assert.equal(m.arrivals().length, 0);
  assert.equal(m.words().length, 0);
  assert.ok(m.them!.x > 110, `${m.them!.x}`);
});

test('the friend is seen from your own end, a short wait ago', () => {
  const { m } = live(6);
  assert.deepEqual([m.them!.x, m.them!.y], [115, 60]);
  assert.ok(m.k - m.shown > 6 && m.k - m.shown < 14, `${m.k - m.shown} ticks ago`);
});

test('your own paint leaves at once, flies slower, and gets there when it lands on theirs', () => {
  const { m } = live(6), far = 22, { ball } = m.shoot(bullet, far), at = m.k, first = m.steps(ball);
  assert.ok(first > 0 && first < 6, `${first} steps at first`);
  while (m.shown < at + far - 1) flown(m, ball, 1);
  assert.ok(Math.abs(ball.done - far * 6) <= 7, `${ball.done} steps of ${far * 6}`);
  assert.equal(sum(flown(m, ball, 10)), 60, 'after that it’s as fast as any');
});

test('or it leaves late, at full speed', () => {
  const { m } = live(6, { look: 'late' }), { ball } = m.shoot(bullet, 22), wait = m.k - m.shown, l = [m.steps(ball), ...flown(m, ball, 20)];
  assert.ok(Math.abs(l.findIndex((n) => n > 0) - (wait - 1)) <= 1.01, `${l}`);
  assert.deepEqual(l.slice(15), [6, 6, 6, 6, 6, 6]);
});

test('with the shooter deciding, and alone, your own paint is as fast as ever', () => {
  const a = live(6, { decide: 'shooter' }), one = a.m.shoot(bullet, 22).ball;
  assert.deepEqual([a.m.steps(one), ...flown(a.m, one, 3)], [6, 6, 6, 6]);
  const b = phone(null), two = b.m.shoot(bullet, 0).ball;
  assert.deepEqual([b.m.steps(two), ...flown(b.m, two, 3)], [6, 6, 6, 6]);
});

test('their paint catches up when it gets here, then flies as fast as any', () => {
  const { m } = live();
  m.got([update({ k: m.k, shots: [shot({ k: m.k - 5 })] })], m.k);
  m.tick();
  const [{ shot: s, ball }] = m.arrivals();
  assert.deepEqual([s.x, s.y, s.vx], [115, 60, -290]);
  assert.equal(ball.mine, false);
  assert.equal(m.steps(ball), 7 * 6);
  assert.deepEqual(flown(m, ball, 3), [6, 6, 6]);
  assert.equal(m.arrivals().length, 0, 'each one once');
});

test('paint that comes far too late never shows', () => {
  const { m } = live();
  m.got([update({ k: m.k, shots: [shot({ k: m.k - 60 })] })], m.k);
  m.tick();
  assert.equal(m.arrivals().length, 0);
});

test('a ball is put away when the clock jumps', () => {
  const { m } = live(), { ball } = m.shoot(bullet, 22);
  m.steps(ball);
  m.k += 4000;
  m.tick();
  assert.equal(m.steps(ball), -1);
});

test('their paint on you puts you out, and the other phone and the room both hear', () => {
  const { m, sent, said, way } = live();
  m.got([update({ k: m.k, shots: [shot({ id: 9, k: m.k - 20 })] })], m.k);
  m.tick();
  const [{ ball }] = m.arrivals(), at = { x: 35.5, y: 60.2, z: 4 };
  assert.equal(m.touch(ball, at, false), 'out');
  assert.equal(m.out[0], true);
  m.send(move({ out: true }));
  assert.deepEqual(sent.at(-1)!.calls, [{ id: 9, k: m.k, out: true, own: false, ...at }]);
  assert.deepEqual(said, [{ t: 'out', seat: 0, k: m.k, f: ball.k, point: 1 }]);
  to(m, m.k + 65, 6, {}, 1);
  assert.equal(said.length, 3, 'again every half second, until the room has it');
  way.news = news({ hits: [{ k: 1, f: 1 }, null] });
  to(m, m.k + 65, 6, {}, 1);
  assert.equal(said.length, 3);
});

test('a bounce leaves you in, and their phone hears that too', () => {
  const { m, sent, said } = live();
  m.got([update({ k: m.k, shots: [shot({ id: 9, k: m.k - 20 })] })], m.k);
  m.tick();
  assert.equal(m.touch(m.arrivals()[0].ball, { x: 35, y: 60, z: 4 }, true), 'bounce');
  m.send(move());
  assert.deepEqual([m.out[0], sent.at(-1)!.calls[0].out, said.length], [false, false, 0]);
});

test('your paint on them flies on until their phone says it counted', () => {
  const { m } = live(), { ball } = m.shoot(bullet, 22);
  assert.equal(m.touch(ball, { x: 115, y: 60, z: 4 }, false), 'on');
  assert.equal(m.out[1], false);
  m.got([update({ k: m.k, calls: [call({ id: ball.id, k: m.k - 20 })] })], m.k);
  const [w] = m.words();
  assert.deepEqual([w.mine, w.call.id, w.call.x, m.out[1]], [true, ball.id, 115, true]);
});

test('with their word already here, your paint counts as it touches', () => {
  const { m } = live(), { ball } = m.shoot(bullet, 22);
  m.got([update({ k: m.k, calls: [call({ id: ball.id, k: m.k + 30 })] })], m.k);
  assert.equal(m.words().length, 0, 'not before they’re shown at that moment');
  assert.equal(m.touch(ball, { x: 115, y: 60, z: 4 }, false), 'out');
  assert.equal(m.out[1], true);
  to(m, m.k + 60, 6, {}, 1);
  assert.equal(m.words().length, 0, 'once');
});

test('their word waits until they’re shown at that moment', () => {
  const { m } = live(), { ball } = m.shoot(bullet, 22), k = m.k;
  m.got([update({ k, calls: [call({ id: ball.id, k })] })], m.k);
  while (m.shown < k) {
    assert.equal(m.words().length, 0);
    to(m, m.k + 1, 6, {}, 1);
  }
  assert.equal(m.words().length, 1);
});

test('once they say they’re out, they’re out until the next point', () => {
  const { m } = live();
  to(m, m.k + 30, 6, { out: true }, 1);
  assert.equal(m.out[1], true);
  to(m, m.k + 30, 6, { out: false }, 1);
  assert.equal(m.out[1], true);
});

test('when the shooter decides, they’re out as your paint touches them', () => {
  const { m, sent, said } = live(6, { decide: 'shooter' }), { ball } = m.shoot(bullet, 22);
  assert.equal(m.touch(ball, { x: 115, y: 60, z: 4 }, false), 'out');
  assert.equal(m.out[1], true);
  m.send(move());
  const c = sent.at(-1)!.calls[0];
  assert.deepEqual([c.id, c.own, c.out], [ball.id, true, true]);
  assert.ok(Math.abs(c.k - m.shown) <= 1, 'from when they were shown');
  assert.deepEqual([said[0].seat, said[0].f], [1, ball.k]);
});

test('and theirs on you waits for their word', () => {
  const { m } = live(6, { decide: 'shooter' });
  m.got([update({ k: m.k, shots: [shot({ id: 4, k: m.k - 20 })] })], m.k);
  m.tick();
  assert.equal(m.touch(m.arrivals()[0].ball, { x: 35, y: 60, z: 4 }, false), 'on');
  m.got([update({ k: m.k, calls: [call({ id: 4, k: m.k, own: true, x: 115 })] })], m.k);
  const [w] = m.words();
  assert.deepEqual([w.mine, w.call.x, m.out[0]], [false, 35, true]);
});

test('it counts the hits that looked wrong', () => {
  const { m } = live(), { ball: a } = m.shoot(bullet, 22);
  m.touch(a, { x: 115, y: 60, z: 4 }, false);
  to(m, m.k + 20, 6, {}, 1);
  assert.deepEqual([m.looks.right, m.looks.wrong], [0, 1], 'it touched them, and nothing came of it');
  const { ball: b } = m.shoot(bullet, 22);
  m.touch(b, { x: 115, y: 60, z: 4 }, false);
  to(m, m.k + 4, 6, {}, 1);
  m.got([update({ k: m.k, calls: [call({ id: b.id, k: m.k - 20 })] })], m.k);
  m.words();
  to(m, m.k + 30, 6, {}, 1);
  assert.deepEqual([m.looks.right, m.looks.wrong], [1, 1], 'a word a moment later is fine');
});

test('an out that nothing touched looked wrong too, but their paint on you never does', () => {
  const { m } = live();
  m.got([update({ k: m.k, calls: [call({ id: 77, k: m.k - 20 })] })], m.k);
  m.words();
  to(m, m.k + 10, 6, {}, 1);
  assert.deepEqual([m.looks.right, m.looks.wrong], [0, 1]);
  m.got([update({ k: m.k, shots: [shot({ k: m.k - 20 })] })], m.k);
  m.tick();
  m.touch(m.arrivals()[0].ball, { x: 35, y: 60, z: 4 }, false);
  to(m, m.k + 30, 6, {}, 1);
  assert.deepEqual([m.looks.right, m.looks.wrong], [1, 1]);
});

test('the count of hits starts over when either choice changes, so each way to play gets its own', () => {
  const { m, way } = live();
  const miss = () => {
    m.touch(m.shoot(bullet, 22).ball, { x: 115, y: 60, z: 4 }, false);
    to(m, m.k + 20, 6, {}, 1);
  };
  miss();
  assert.equal(m.looks.wrong, 1);
  way.news = news({ set: { decide: 'target', look: 'late' } });
  m.tick();
  assert.equal(m.looks.wrong, 0);
  miss();
  way.news = news({ set: { decide: 'target', look: 'late' }, score: [1, 0] });
  m.tick();
  assert.equal(m.looks.wrong, 1, 'and only then');
});

test('it sends 30 a second at most, but a shot goes out in the next picture', () => {
  const { m, sent } = live();
  for (let i = 0; i < 61; i++) {
    m.tick();
    m.send(move());
  }
  assert.equal(sent.length, 31, 'every other tick, and the last one just now');
  const { shot: s } = m.shoot(bullet, 22);
  m.tick();
  m.send(move());
  m.tick();
  m.send(move());
  assert.equal(sent.length, 32);
  assert.deepEqual([sent[31].shots, sent[31].k, sent[31].point], [[s], m.k - 1, 1]);
});

test('alone, it sends nothing', () => {
  const { m, sent } = phone(news({ phase: 'wait', here: [1, 0] }));
  for (let i = 0; i < 20; i++) {
    m.tick();
    m.shoot(bullet, 0);
    m.send(move());
  }
  assert.equal(sent.length, 0);
});

test('a ball’s luck off a bunker is the same on both phones, and differs from ball to ball', () => {
  const a = dice({ id: 5, k: 900 }), b = dice({ id: 5, k: 900 }), c = dice({ id: 6, k: 900 }), l = Array.from({ length: 50 }, () => a());
  assert.deepEqual(l, Array.from({ length: 50 }, () => b()));
  assert.notEqual(l[0], c());
  assert.ok(l.every((n) => n >= 0 && n < 1) && Math.abs(sum(l) / 50 - 0.5) < 0.15);
});

test('so a ball that bounces off a bunker here does it on the other phone too', () => {
  const a = live(), b = live(), { shot: s, ball } = a.m.shoot(bullet, 22);
  b.m.got([update({ k: b.m.k, shots: [{ ...s, k: b.m.k }] })], b.m.k);
  b.m.tick();
  const there = b.m.arrivals()[0].ball;
  assert.deepEqual([there.rand(), there.rand()], [ball.rand(), ball.rand()]);
});
