import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWAY, BETWEEN, closed, due, enter, FREE, heard, IDLE, LEAD, newRoom, out, pick, ready, SETTLE, step, tickAt, TO, touch, type Room } from './rules.ts';

/** Two phones in, ready, and a point on its way. */
function two(now = 1000): Room {
  const r = newRoom();
  assert.equal(enter(r, 'phone', 'v1', now)!.seat, 0);
  assert.equal(enter(r, 'pad', 'v1', now)!.seat, 1);
  for (const s of [0, 1]) ready(r, s, true, now);
  step(r, now);
  return r;
}
/** Both keep talking, and time goes on. */
const pass = (r: Room, from: number, to: number) => {
  for (let t = from; t <= to; t += 100) {
    for (const s of [0, 1]) heard(r, s, t);
    step(r, t);
  }
};
/** One point: seat s is hit `after` ms into it, and it settles. */
function point(r: Room, s: number, after = 2000) {
  const go = (r.go / 60) * 1000, at = go + after;
  pass(r, go - 1000, at);
  out(r, s, tickAt(at), tickAt(at - 300), r.point, at);
  pass(r, at, at + SETTLE + 100);
}

test('alone, you wait, and nothing needs a timer', () => {
  const r = newRoom();
  enter(r, 'phone', 'v1', 0);
  ready(r, 0, true, 0);
  step(r, 0);
  assert.equal(r.phase, 'wait');
  assert.equal(due(r), 0);
});

test('the point starts once both are ready, and both get the same go', () => {
  const r = newRoom();
  enter(r, 'phone', 'v1', 0);
  enter(r, 'pad', 'v1', 500);
  ready(r, 0, true, 600);
  step(r, 600);
  assert.equal(r.phase, 'wait', 'the second one isn’t loaded yet');
  ready(r, 1, true, 2000);
  step(r, 2000);
  assert.equal(r.phase, 'play');
  assert.equal(r.go, tickAt(2000 + LEAD));
  assert.deepEqual(r.score, [0, 0]);
});

test('whoever isn’t hit gets the point, after paint in the air has landed', () => {
  const r = two(), was = r.point, at = (r.go / 60) * 1000 + 3000;
  pass(r, 1000, at);
  const n = r.n;
  out(r, 1, tickAt(at), tickAt(at) - 20, was, at);
  assert.ok(r.n > n, 'both phones hear that it counted');
  step(r, at + SETTLE - 50);
  assert.deepEqual(r.score, [0, 0], 'not yet');
  pass(r, at + SETTLE, at + SETTLE + 100);
  assert.deepEqual(r.score, [1, 0]);
  assert.equal(r.won, 0);
  assert.equal(r.point, was + 1);
  assert.equal(r.go, tickAt(at + SETTLE + BETWEEN));
});

test('both hit with paint shot while they were still in: the point is played again', () => {
  const r = two(), at = (r.go / 60) * 1000 + 3000, k = tickAt(at);
  pass(r, 1000, at);
  out(r, 1, k, k - 25, r.point, at);
  out(r, 0, k + 20, k - 2, r.point, at + 400);
  pass(r, at + 400, at + SETTLE + 100);
  assert.deepEqual(r.score, [0, 0]);
  assert.equal(r.won, -1);
});

test('paint shot after you’re out doesn’t count, whichever news comes first', () => {
  for (const first of [0, 1]) {
    const r = two(), at = (r.go / 60) * 1000 + 3000, k = tickAt(at);
    pass(r, 1000, at);
    const news = [() => out(r, 1, k, k - 25, r.point, at), () => out(r, 0, k + 30, k + 4, r.point, at)];
    news[first]();
    news[1 - first]();
    pass(r, at, at + SETTLE + 100);
    assert.deepEqual(r.score, [1, 0]);
  }
});

test('news about an earlier point, or from before the buzzer, is left out', () => {
  const r = two(), at = (r.go / 60) * 1000;
  out(r, 0, r.go - 5, r.go - 9, r.point, at);
  out(r, 0, r.go + 5, r.go + 1, r.point - 1, at);
  pass(r, at, at + 3000);
  assert.deepEqual(r.score, [0, 0]);
  assert.equal(r.phase, 'play');
});

test('first to 11 wins, then a new match starts by itself', () => {
  const r = two();
  for (let i = 0; i < 10; i++) point(r, 1);
  point(r, 0);
  assert.deepEqual(r.score, [10, 1]);
  point(r, 1);
  assert.deepEqual(r.score, [TO, 1]);
  assert.equal(r.phase, 'done');
  const t = due(r);
  assert.ok(t > 0);
  pass(r, t, t + 100);
  assert.equal(r.phase, 'play');
  assert.deepEqual(r.score, [0, 0]);
});

test('a phone that goes quiet for 3 seconds stops the point, and the score stays', () => {
  const r = two();
  point(r, 1);
  const t = (r.go / 60) * 1000 + 1000;
  pass(r, t - 2000, t);
  heard(r, 0, t + AWAY - 100);
  step(r, t + AWAY - 100);
  assert.equal(r.phase, 'play');
  heard(r, 0, t + AWAY + 100);
  step(r, t + AWAY + 100);
  assert.equal(r.phase, 'wait');
  heard(r, 1, t + 6000);
  heard(r, 0, t + 6000);
  step(r, t + 6000);
  assert.equal(r.phase, 'play');
  assert.deepEqual(r.score, [1, 0]);
  assert.equal(r.go, tickAt(t + 6000 + LEAD));
});

test('a phone that says it’s away stops the point at once', () => {
  const r = two();
  ready(r, 1, false, 5000);
  step(r, 5000);
  assert.equal(r.phase, 'wait');
});

test('a phone that reloads gets its own seat back, and the score stays. The point stops, because its page starts from nothing', () => {
  const r = two();
  point(r, 1);
  const t = (r.go / 60) * 1000, was = r.seats[1]!.gen;
  closed(r, 1, was, t);
  const back = enter(r, 'pad', 'v2', t + 300)!;
  step(r, t + 300);
  assert.equal(r.phase, 'wait');
  assert.equal(back.seat, 1);
  assert.notEqual(back.gen, was, 'so the other phone knows to forget what came before');
  assert.deepEqual(r.score, [1, 0]);
});

test('a link that drops for a moment changes nothing: the point goes on', () => {
  const r = two(), t = (r.go / 60) * 1000 + 1000, { gen } = r.seats[1]!;
  pass(r, 1000, t);
  const n = r.n;
  closed(r, 1, gen, t);
  step(r, t);
  heard(r, 0, t + 1500);
  step(r, t + 1500);
  assert.equal(r.phase, 'play');
  assert.deepEqual(enter(r, 'pad', 'v1', t + 1600), { seat: 1, gen });
  pass(r, t + 1600, t + 6000);
  assert.equal(r.phase, 'play');
  assert.equal(r.n, n, 'and there’s nothing to tell anyone');
});

test('a link that stays down for 3 seconds: they’ve left, even with nobody else talking', () => {
  const r = newRoom();
  enter(r, 'phone', 'v1', 0);
  ready(r, 0, true, 0);
  const { seat, gen } = enter(r, 'pad', 'v1', 100)!;
  closed(r, seat, gen, 5000);
  step(r, 5000);
  assert.equal(r.seats[1]!.on, true);
  assert.equal(due(r), 5000 + AWAY);
  step(r, due(r));
  assert.equal(r.seats[1]!.on, false);
  assert.equal(due(r), 0);
});

test('back after longer than that, it has to say it’s ready again', () => {
  const r = two(), { gen } = r.seats[1]!, t = (r.go / 60) * 1000 + 1000;
  closed(r, 1, gen, t);
  for (const at of [t + 2000, t + AWAY + 10]) {
    heard(r, 0, at);
    step(r, at);
  }
  enter(r, 'pad', 'v1', t + 8000);
  heard(r, 0, t + 8000);
  step(r, t + 8000);
  assert.equal(r.phase, 'wait');
  ready(r, 1, true, t + 8100);
  step(r, t + 8100);
  assert.equal(r.phase, 'play');
});

test('the old link closing after the new one is in changes nothing', () => {
  const r = two(), old = r.seats[1]!.gen;
  enter(r, 'pad', 'v2', 5000);
  ready(r, 1, true, 5000);
  closed(r, 1, old, 5100);
  step(r, 5100 + AWAY);
  assert.equal(r.seats[1]!.on, true);
});

test('a third phone can’t come in, until someone leaves or has said nothing for 20 seconds. Then the score starts over', () => {
  for (const left of [true, false]) {
    const r = two();
    point(r, 1);
    const t = (r.go / 60) * 1000;
    pass(r, t, t);
    assert.equal(enter(r, 'other', 'v1', t), null);
    if (left) closed(r, 0, r.seats[0]!.gen, t);
    for (const at of [t + 1000, t + AWAY + 10, t + FREE - 100]) {
      heard(r, 1, at);
      step(r, at);
      assert.equal(!!enter(structuredClone(r), 'other', 'v1', at), left && at > t + AWAY, `${left} ${at - t}`);
    }
    heard(r, 1, t + FREE + 100);
    assert.equal(enter(r, 'other', 'v1', t + FREE + 100)!.seat, 0);
    assert.deepEqual(r.score, [0, 0]);
  }
});

test('with nobody touching either phone for 10 minutes, it stops, and a touch starts it again', () => {
  const r = two();
  touch(r, 2000);
  pass(r, 2000, 2000 + IDLE - 1000);
  assert.equal(r.phase, 'play');
  pass(r, 2000 + IDLE, 2000 + IDLE + 200);
  assert.equal(r.phase, 'wait');
  assert.equal(r.idle, true);
  touch(r, 2000 + IDLE + 5000);
  pass(r, 2000 + IDLE + 5000, 2000 + IDLE + 5100);
  assert.equal(r.phase, 'play');
  assert.equal(r.idle, false);
});

test('only the choices there are can be picked, and both phones share them', () => {
  const r = two();
  pick(r, { decide: 'shooter' });
  assert.deepEqual(r.set, { decide: 'shooter', look: 'slow' });
  pick(r, { decide: 'nobody', look: 'late', more: 1 } as never);
  assert.deepEqual(r.set, { decide: 'shooter', look: 'late' });
});

test('picking what’s picked already is no news, so nothing is saved or sent', () => {
  const r = two(), { n } = r;
  pick(r, { decide: 'target', look: 'slow' });
  pick(r, {});
  assert.equal(r.n, n);
  pick(r, { look: 'late' });
  assert.equal(r.n, n + 1);
});
