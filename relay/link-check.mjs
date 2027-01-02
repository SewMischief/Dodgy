// Two real links (src/play/online/link.ts) and the real relay, here. The direct road needs a browser, so scripts/e2e/play/online.cjs tries that one.
// WORKERD=… node relay/link-check.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer as createSite } from 'node:http';
import { connect, createServer } from 'node:net';
import { Link } from '../src/play/online/link.ts';
import { serve } from './local.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), KEY = 'sesame', BUILD = 'b1';
const move = { x: 10, y: 20, a: 0, pi: 0, lx: 0, ly: 0, vx: 0, vy: 0, lift: 0, sunk: 0, step: 0, tk: 0, tw: 0, cr: 0, sw: 0, dive: 0, slide: 0, glide: 0, sT: 0, rise: 0, l0: 0, air: 0, arc: 0, rl: 0, st: 1, out: false, left: false, gun: false, full: false, hk: 0 };
const shot = { id: 1, k: 100, x: 1, y: 2, z: 3, vx: 1, vy: 0, vz: 0, paint: 1 };

async function until(f, what, ms = 4000) {
  for (const t = Date.now(); Date.now() - t < ms; await wait(5)) if (f()) return;
  throw new Error('never: ' + what);
}
/** A wire that can be cut, or go quiet without closing, as a phone's does when it changes networks. */
async function wire(to) {
  const pairs = new Set(), w = { quiet: false, down: false, made: 0, all: [] };
  const s = createServer((a) => {
    if (w.down) return a.destroy();
    const b = connect(to, '127.0.0.1'), p = [a, b];
    w.made++;
    w.all.push(p);
    pairs.add(p);
    for (const [x, y] of [[a, b], [b, a]]) {
      x.on('data', (d) => w.quiet || p.quiet || y.write(d));
      x.on('close', () => !w.quiet && !p.quiet && y.destroy());
      x.on('error', () => {});
    }
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  w.port = s.address().port;
  w.cut = () => pairs.forEach((p) => p.forEach((x) => x.destroy()));
  w.hush = () => pairs.forEach((p) => (p.quiet = true));
  w.stop = () => (w.cut(), s.close());
  return w;
}

async function room(port) {
  const relay = await serve({ KEY, BUILD, FROM: 'http://127.0.0.1:1', A_DAY: '600000' }, { port, idle: 6000 }), all = [], wires = [];
  const link = async (id, more = {}) => {
    const w = await wire(relay.port), got = [], l = new Link({ url: `ws://127.0.0.1:${w.port}`, key: KEY, build: BUILD, id, visit: 'v1', ...more }, { got: (u) => got.push(...u), news: () => {} });
    Object.assign(l, { w, all: got });
    all.push(l);
    wires.push(w);
    return l;
  };
  const stop = () => {
    all.forEach((l) => l.close());
    wires.forEach((w) => w.stop());
    relay.stop();
  };
  return { link, stop };
}
/** Sends moves, as the game does, and counts from 1 in k. */
const playing = (...l) => {
  let k = 0;
  const t = setInterval(() => (k++, l.forEach((x) => x.send({ k, point: 1, move, shots: [], calls: [] }))), 33);
  return () => clearInterval(t);
};

const checks = {
  'two links get in, agree on the time, say they’re ready, and the point is on its way': async ({ link }) => {
    const t = Date.now(), a = await link('a'), b = await link('b');
    a.want = b.want = true;
    await until(() => a.news?.phase === 'play' && b.news?.phase === 'play', 'play');
    assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
    assert.ok(a.clock.ready && b.clock.ready);
    const now = performance.now();
    assert.ok(Math.abs(a.clock.at(now) - b.clock.at(now)) < 5);
    assert.ok(a.other && b.other);
  },

  'moves and shots come by the relay, each one once, and in order': async ({ link }) => {
    const a = await link('a'), b = await link('b');
    await until(() => a.other && b.other, 'both');
    for (let k = 1; k <= 20; k++, await wait(5)) a.send({ k, point: 1, move, shots: k === 5 ? [{ ...shot, k }] : [], calls: [] });
    await until(() => b.all.length === 20, '20');
    assert.deepEqual(b.all.map((u) => u.k), [...Array(20)].map((_, i) => i + 1));
    assert.equal(b.all[4].shots.length, 1);
    assert.equal(a.all.length, 0);
    assert.equal(b.road(), 'relay');
  },

  'cut in the middle of a point, it’s back in under a second. The point goes on, and the shot from the cut comes': async ({ link }) => {
    const a = await link('a'), b = await link('b');
    a.want = b.want = true;
    const stop = playing(a, b);
    await until(() => a.news?.phase === 'play' && b.news?.phase === 'play', 'play');
    const { point } = a.news, { gen } = b;
    b.w.cut();
    await until(() => !b.linked, 'cut');
    b.send({ k: 7777, point: 1, move, shots: [shot], calls: [] });
    const t = Date.now();
    await until(() => b.linked, 'back');
    assert.ok(Date.now() - t < 1000, `${Date.now() - t} ms`);
    await until(() => a.all.some((u) => u.k === 7777 && u.shots.length), 'the shot');
    await wait(3300);
    assert.deepEqual([a.news.phase, a.news.point, b.gen], ['play', point, gen]);
    stop();
  },

  'it has three sockets in a match, used in turns. When one is stuck, nothing waits for it, and it’s replaced': async ({ link }) => {
    const a = await link('a');
    await until(() => a.linked, 'in');
    await wait(600);
    assert.equal(a.w.made, 1, 'one is enough alone');
    const b = await link('b'), sent = new Map(), came = new Map();
    a.want = b.want = true;
    await until(() => a.news?.phase === 'play' && a.w.made === 3 && b.w.made === 3, 'three each');
    const send = a.send.bind(a), got = b.all.push.bind(b.all), stop = playing(a, b), alive = setInterval(() => b.say({ t: 'touch' }), 1000);
    a.send = (u) => (sent.set(u.k, performance.now()), send(u));
    b.all.push = (...l) => (l.forEach((u) => came.set(u.k, performance.now())), got(...l));
    const { gen } = a, { point } = a.news, latest = (from) => Math.max(...[...sent].filter(([, t]) => t > from && performance.now() - t > 400).map(([k, t]) => (came.get(k) ?? 1e9) - t));
    await wait(500);
    for (const n of [1, 0]) {
      const from = performance.now();
      a.w.all.at(n).quiet = true; // the second one, then the first, which everything about the room goes by
      await until(() => a.w.made === (n ? 4 : 5) && a.linked, n ? 'a new second one' : 'a new first one', 6500);
      await wait(700);
      assert.ok(latest(from) < 120, `socket ${n + 1} stuck: an update came ${Math.round(latest(from))} ms late`);
    }
    assert.deepEqual([a.gen, a.news.phase, a.news.point], [gen, 'play', point]);
    clearInterval(alive);
    await until(() => a.news.idle, 'idle', 9000);
    stop();
    await wait(600);
    assert.equal(a.w.all.filter((p) => !p.quiet && !p[0].destroyed).length, 1, 'and one again once it’s idle');
  },

  'when the signal is back, so are all three sockets, at once': async ({ link }) => {
    const a = await link('a'), b = await link('b'), up = (l) => l.w.all.filter((p) => !p[0].destroyed).length;
    await until(() => up(a) === 3 && up(b) === 3, 'three each');
    b.w.down = true;
    b.w.cut();
    await wait(7000);
    b.w.down = false;
    b.hurryUp();
    await until(() => b.linked, 'back', 500);
    await until(() => up(b) === 3, 'all three', 600);
  },

  'a link that goes quiet without closing is noticed, in a match and alone': async ({ link }) => {
    const a = await link('a');
    await until(() => a.linked && a.clock.ready, 'in');
    a.w.hush();
    let t = Date.now();
    await until(() => a.w.made === 2 && a.linked, 'back, alone', 14_000);
    const alone = Date.now() - t, b = await link('b');
    await until(() => a.w.made === 4 && b.w.made === 3, 'both, with three sockets each');
    const stop = playing(a, b);
    a.w.hush();
    t = Date.now();
    await until(() => a.w.made === 7 && a.linked, 'back, in a match', 8000);
    assert.ok(Date.now() - t < 5600, `in a match: ${Date.now() - t} ms`);
    assert.ok(alone < 12_600, `alone: ${alone} ms`);
    stop();
  },

  'after the phone slept, it checks the link and the clock before it’s ready again': async ({ link }) => {
    const a = await link('a'), b = await link('b');
    a.want = b.want = true;
    const stop = playing(a, b);
    await until(() => a.news?.phase === 'play', 'play');
    b.want = false;
    await until(() => a.news.phase === 'wait', 'wait');
    b.w.hush();
    await wait(300);
    b.back();
    b.want = true;
    assert.equal(b.clock.ready, false);
    const t = Date.now();
    await until(() => a.news.phase === 'play', 'play again');
    assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
    stop();
  },

  'the same phone’s second page takes over, and the first one stops until it’s asked': async ({ link }) => {
    const a = await link('a');
    await until(() => a.linked, 'in');
    const again = await link('a', { visit: 'v2' });
    await until(() => a.why === 'again' && again.linked, 'taken');
    await wait(1200);
    assert.equal(a.w.made, 1);
    a.take();
    await until(() => a.linked && again.why === 'again', 'taken back');
  },

  'full, it says so, and gets in by itself once there’s room': async ({ link }) => {
    const a = await link('a'), b = await link('b');
    await until(() => a.other && b.other, 'both');
    const c = await link('c');
    await until(() => c.why === 'full', 'full');
    b.close();
    await until(() => c.linked && c.why === null, 'in', 14_000);
  },

  'a page from another build is told, and doesn’t try again': async ({ link }) => {
    const a = await link('a', { build: 'old' });
    await until(() => a.why === 'old', 'old');
    await wait(1000);
    assert.equal(a.w.made, 1);
  },

  'with a link that isn’t whole, it’s told, and doesn’t try again': async ({ link }) => {
    const a = await link('a', { key: 'sesa' });
    await until(() => a.why === 'key', 'key');
    await wait(1000);
    assert.equal(a.w.made, 1);
  },

  'while the room asks if anyone’s there, both only ask if the link works, and a touch starts a point at once': async ({ link }) => {
    const a = await link('a'), b = await link('b'), said = [];
    a.want = b.want = true;
    await until(() => a.news?.phase === 'play' && b.news?.phase === 'play', 'play');
    const stop = playing(a, b);
    await until(() => a.news.idle && b.news.idle, 'idle', 8000);
    stop();
    await wait(2500); // the questions already on their way
    for (const l of [a, b]) {
      const { ws } = l, send = ws.send.bind(ws);
      ws.send = (d) => (said.push(d), send(d));
    }
    await wait(9000);
    assert.deepEqual([...new Set(said)], ['here?']);
    assert.ok(said.length >= 2, `${said.length}`);
    a.say({ t: 'touch' });
    await until(() => b.news.phase === 'play', 'play again', 700);
  },

  'a socket that opens, and never says which seat, is tried again': async () => {
    let made = 0;
    const s = createSite().on('upgrade', (q, to) => {
      made++;
      to.on('error', () => {});
      to.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    });
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    const l = new Link({ url: `ws://127.0.0.1:${s.address().port}`, key: KEY, build: BUILD, id: 'a', visit: 'v1' }, { got: () => {}, news: () => {} });
    await until(() => made === 2, 'another try', 8000).finally(() => (l.close(), s.closeAllConnections(), s.close()));
  },
};

const only = process.argv[2], base = 30_000 + Math.floor(Math.random() * 20_000);
let bad = 0;
await Promise.all(Object.entries(checks).filter(([what]) => !only || what.includes(only)).map(async ([what, f], i) => {
  const r = await room(base + i);
  try {
    await f(r);
    console.log('ok   ' + what);
  } catch (e) {
    bad++;
    console.log('BAD  ' + what + '\n     ' + String(e.stack).split('\n').slice(0, 9).join('\n     '));
  }
  r.stop();
}));
await wait(300); // for the relays to stop
console.log(bad ? `${bad} bad` : 'All good');
process.exit(bad ? 1 : 0);
