// Two phones and the room, on a pretend network, with a game as small as it gets: two people who step side to side and shoot at each other as they see them.
// Whatever the network does, both phones must tell the same story: who was out, who won the point, and the score.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match, type Ball } from './match.ts';
import { enter, heard, newRoom, out, pick, ready, step, type Choices, type Room } from './rules.ts';
import { MS } from './smooth.ts';
import { pack, unpack, type Move, type Shot, type Update } from './wire.ts';

/** The same luck each time. */
const luck = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const body = { pi: 0, lx: 0, ly: 0, lift: 0, sunk: 0, step: 0, tk: 0, tw: 0, cr: 0, sw: 0, dive: 0, slide: 0, glide: 0, sT: 0, rise: 0, l0: 0, air: 0, arc: 0, rl: 0, st: 0, left: false, gun: true, full: false, hk: 0 };

/** They play for this many seconds. trip gives each message's way, in ms. rest says when a phone stops drawing for a while. */
function play({ seconds = 60, trip, set = {}, picture = () => 33.3, rest = () => 0 }: { seconds?: number; trip: (r: () => number) => number; set?: Partial<Choices>; picture?: (seat: number, r: () => number) => number; rest?: (seat: number, t: number) => number }) {
  const rand = luck(7), r: Room = newRoom(), mail: Array<{ at: number; f: () => void }> = [];
  let t = 0, told = -1;
  const post = (f: () => void) => mail.push({ at: t + trip(rand), f });
  pick(r, set);
  const phones = [0, 1].map((seat) => {
    const gen = enter(r, 'abc'[seat], 'v', 0)!.gen, story = new Map<number, { out: [boolean, boolean]; result: string | null }>();
    let seq = 0;
    const way: ConstructorParameters<typeof Match>[0] = {
      clock: { ready: true, at: (now) => now }, seat, news: null, other: 2 - seat,
      send: (u) => {
        const b = pack({ ...u, gen, seq: seq++, clear: false });
        post(() => phones[1 - seat].got(unpack(b)));
      },
      say: (m) => post(() => {
        const o = m as { seat: number; k: number; f: number; point: number };
        out(r, o.seat, o.k, o.f, o.point, t);
      }),
    };
    const m = new Match(way);
    let box: Update[] = [], balls: Array<{ b: Ball; x: number; y: number; vx: number; vy: number; hit: boolean }> = [], next = 0, y = 60, vy = 0;
    const add = ({ shot, ball }: { shot: Shot; ball: Ball }) => balls.push({ b: ball, x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, hit: false });
    return {
      m, way, story, next: () => next,
      got: (l: Update[]) => void box.push(...l),
      picture() {
        next = t + picture(seat, rand) + rest(seat, t);
        const { ticks } = m.run(t);
        m.got(box.splice(0), t * MS);
        for (let i = 0; i < ticks; i++) {
          m.tick();
          if (m.fresh) {
            m.fresh = false;
            balls = [];
          }
          const on = m.stage === 'live' || m.stage === 'over', was = y;
          if (on && !m.out[0]) y = 60 + 3 * Math.sin(m.k / (20 + seat * 7) + seat);
          vy = (y - was) * 60;
          if (m.stage === 'live' && !m.out[0] && m.them && m.k % 9 === seat * 4) {
            const time = 78 / 290;
            add(m.shoot({ x: 37, y, z: 5, vx: 290, vy: (m.them.y + m.them.vy * time - y + (rand() - 0.5) * 3) / time, vz: 0, paint: 1 }, time * 60));
          }
          m.arrivals().forEach(add);
          balls = balls.filter((q) => {
            const n = m.steps(q.b);
            if (n < 0) return false;
            for (let j = 0; j < n; j++) {
              q.x += q.vx / 360;
              q.y += q.vy / 360;
              const [who, ty] = q.b.mine ? [1, m.them?.y ?? 0] : [0, y], past = q.b.mine ? q.x >= 115 : q.x <= 35;
              if (q.hit || !past) continue;
              q.hit = true;
              if (Math.abs(q.y - ty) < 0.7 && !m.out[who] && m.stage === 'live' && m.touch(q.b, { x: q.x, y: q.y, z: 4 }, rand() < 0.2) !== 'on') return false;
            }
            return q.x > 0 && q.x < 150;
          });
          for (const w of m.words()) balls = balls.filter((q) => q.b.id !== w.call.id || q.b.mine !== w.mine);
          if (m.point >= 0) story.set(m.point, { out: [...m.out], result: m.stage === 'over' || m.stage === 'done' ? m.result : null });
        }
        m.send({ ...body, x: 35, y, a: 0, vx: 0, vy, out: m.out[0] } as Move);
      },
    };
  });
  for (const s of [0, 1]) ready(r, s, true, 0);
  for (; t < seconds * 1000; t++) {
    for (const s of [0, 1]) heard(r, s, t);
    step(r, t);
    if (told !== r.n) {
      told = r.n;
      const n = { phase: r.phase, point: r.point, go: r.go, score: [...r.score] as [number, number], won: r.won, hits: [...r.hits] as Room['hits'], idle: false, set: r.set, here: [1, 2] as [number, number], up: [true, true] as [boolean, boolean] };
      // the room's news stays in order, as on one link
      for (const s of [0, 1]) {
        const last = Math.max(0, ...mail.filter((q) => (q as { to?: number }).to === s).map((q) => q.at));
        mail.push(Object.assign({ at: Math.max(last, t + trip(rand)), f: () => void (phones[s].way.news = n) }, { to: s }));
      }
    }
    const due = mail.filter((q) => q.at <= t);
    for (const q of due) {
      mail.splice(mail.indexOf(q), 1);
      q.f();
    }
    for (const p of phones) if (t >= p.next()) p.picture();
  }
  const [a, b] = phones, done = [...a.story].filter(([point, s]) => s.result && point !== a.m.point);
  for (const [point, s] of done) {
    const o = b.story.get(point)!;
    assert.deepEqual(o.out, [s.out[1], s.out[0]], `who was out in point ${point}`);
    assert.equal(o.result, { won: 'lost', lost: 'won', again: 'again' }[s.result!], `who won point ${point}`);
  }
  const looks = [a.m.looks, b.m.looks].reduce((n, l) => ({ right: n.right + l.right, wrong: n.wrong + l.wrong }), { right: 0, wrong: 0 });
  return { points: done.length, again: done.filter(([, s]) => s.result === 'again').length, wrong: looks.wrong / (looks.right + looks.wrong), freezes: a.m.friend.freezes + b.m.friend.freezes };
}
const wifi = (r: () => number) => 15 + r() * 15, phoneData = (r: () => number) => 35 + r() * 30 + (r() < 0.05 ? 60 : 0), bad = (r: () => number) => 60 + r() * 60 + (r() < 0.1 ? 250 : 0);

for (const [name, trip] of [['wifi', wifi], ['phone data', phoneData], ['a bad signal', bad]] as const)
  for (const decide of ['target', 'shooter'] as const)
    for (const look of decide === 'target' ? (['slow', 'late'] as const) : (['slow'] as const))
      test(`on ${name}, with the ${decide} deciding${decide === 'target' ? ` and ${look} paint` : ''}, both phones tell the same story`, () => {
        const s = play({ trip, set: { decide, look } });
        assert.ok(s.points >= 8, `${s.points} points in a minute`);
        if (trip === bad) return;
        assert.equal(s.freezes, 0);
        // With the shooter deciding, whoever is shot at sees some that missed them count. That's the price of it, and the test page shows how often.
        if (decide === 'target') assert.ok(s.wrong < 0.1, `${Math.round(s.wrong * 100)} in 100 hits looked wrong`);
      });

test('a phone that draws slowly, and one that stops for a second now and then, still tell the same story', () => {
  let n = 0;
  const s = play({ trip: phoneData, picture: (seat, r) => (seat ? 33 : 50 + r() * 60), rest: (seat) => (seat && ++n % 150 === 0 ? 1000 : 0) });
  assert.ok(s.points >= 6, `${s.points} points in a minute`);
});
