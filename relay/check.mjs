// Runs the real relay here, in Cloudflare's own runtime (workerd, not part of this repo), and tries everything two phones can do to it.
// npm install workerd somewhere else, then: WORKERD=/that/place/node_modules/workerd/bin/workerd node relay/check.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { serve } from './local.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), KEY = 'sesame', BUILD = 'b1';

// Where the page's files come from: each one may only be fetched once.
const big = Buffer.alloc(2_500_000, 'paint '), asked = {}, files = {
  '/list.json': JSON.stringify({ '/play.html': 'text/html; charset=utf-8', '/assets/a-1.js': 'text/javascript*', '/assets/big-1.glb': 'model/gltf-binary' }),
  '/play.html': '<!doctype html><p>hi', '/assets/a-1.js': gzipSync('let a=1'), '/assets/big-1.glb': big,
};
const site = createServer((q, r) => {
  const [, port, name] = q.url.match(/^\/(\d+)(.*)/);
  (asked[port] ??= {})[name] = (asked[port][name] ?? 0) + 1;
  r.writeHead(files[name] ? 200 : 404, { 'content-type': 'text/plain' }).end(files[name]);
}).listen(0);
await new Promise((r) => site.once('listening', r));

/** A relay of its own for each check, so they can all run at once. */
async function room(port) {
  const relay = await serve({ KEY, BUILD, FROM: `http://127.0.0.1:${site.address().port}/${port}`, A_DAY: '40000' }, { port, idle: 20_000 }), at = `127.0.0.1:${relay.port}`, open = [];
  /** A pretend phone. */
  function phone(id, visit = 'v1', { key = KEY, build = BUILD, lane = 0 } = {}) {
    const ws = new WebSocket(`ws://${at}/room?k=${key}&b=${build}&id=${id}&v=${visit}${lane ? '&lane=' + lane : ''}`), p = { ws, got: [], bytes: [], room: null, seat: null, code: null };
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return p.bytes.push(new Uint8Array(e.data));
      if (e.data === 'here') return p.got.push({ t: 'here' });
      const m = JSON.parse(e.data);
      p.got.push(m);
      if (m.t === 'room') p.room = m;
      if (m.t === 'seat') p.seat = m;
    };
    ws.onclose = (e) => (p.code = e.code);
    ws.onerror = () => {};
    p.say = (m) => ws.send(typeof m === 'string' || m instanceof Uint8Array ? m : JSON.stringify(m));
    p.until = async (f, ms = 3000) => {
      for (const t = Date.now(); Date.now() - t < ms; await wait(10)) if (f(p)) return p;
      throw new Error(`${id} never got there: ${f}\n${JSON.stringify({ room: p.room, seat: p.seat, code: p.code })}\n${relay.log()}`);
    };
    open.push(p);
    return p;
  }
  /** Two phones, both in. */
  async function two() {
    const a = phone('a'), b = phone('b');
    await b.until((q) => q.room?.here[0] && q.room?.here[1]);
    await a.until((q) => q.room?.here[0] && q.room?.here[1]);
    return [a, b];
  }
  const numbers = async () => (await fetch(`http://${at}/numbers?k=${KEY}`)).json();
  const stop = () => {
    for (const p of open) p.ws.close();
    relay.stop();
  };
  return { at, phone, two, numbers, stop, again: relay.again };
}
const leave = async (p) => {
  p.ws.close();
  await p.until((q) => q.code !== null);
};
/** Keeps them talking, as they do in a match. */
const talking = (...l) => {
  const t = setInterval(() => l.forEach((p) => p.ws.readyState === 1 && p.say(new Uint8Array([9]))), 100);
  return () => clearInterval(t);
};
const ready = (...l) => l.forEach((p) => p.say({ t: 'ready', up: true }));
/** The room's own time, asked the way the phones ask. */
async function now(p) {
  const c = performance.now();
  p.say({ t: 'ping', c });
  await p.until((q) => q.got.some((m) => m.t === 'pong' && m.c === c));
  return p.got.find((m) => m.t === 'pong' && m.c === c).r;
}

const only = process.argv[2], checks = {
  'the page comes with the right types, and each file is fetched once': async ({ at }) => {
    for (let i = 0; i < 2; i++) {
      const page = await fetch(`http://${at}/`);
      assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
      assert.equal(page.headers.get('x-robots-tag'), 'noindex');
      assert.equal(page.headers.get('cache-control'), 'no-cache');
      assert.equal(await page.text(), '<!doctype html><p>hi');
      const js = await fetch(`http://${at}/assets/a-1.js`);
      assert.equal(js.headers.get('content-type'), 'text/javascript');
      assert.match(js.headers.get('cache-control'), /immutable/);
      assert.equal(await js.text(), 'let a=1');
      assert.ok(Buffer.from(await (await fetch(`http://${at}/assets/big-1.glb`)).arrayBuffer()).equals(big));
    }
    assert.equal((await fetch(`http://${at}/secret.txt`)).status, 404);
    assert.equal((await fetch(`http://${at}/list.json`)).status, 404);
    assert.equal((await fetch(`http://${at}/`, { headers: { 'if-none-match': `"${BUILD}"` } })).status, 304);
    assert.deepEqual(asked[at.split(':')[1]], { '/list.json': 1, '/play.html': 1, '/assets/a-1.js': 1, '/assets/big-1.glb': 1 });
  },

  'without the link’s secret, nobody gets in': async ({ at, phone }) => {
    const p = phone('x', 'v1', { key: 'wrong' });
    await p.until((q) => q.code !== null);
    assert.deepEqual([p.seat, p.code], [null, 4005], 'and the page is told why');
    assert.equal((await fetch(`http://${at}/numbers?k=wrong`)).status, 403);
  },

  'a page from another build is told to load itself again': async ({ phone }) => {
    const p = phone('x', 'v1', { build: 'old' });
    await p.until((q) => q.code !== null);
    assert.equal(p.code, 4004);
  },

  'two phones get a seat each. They wait until both are ready, and then get the same go, 3.4 s away': async ({ two }) => {
    const [a, b] = await two();
    assert.deepEqual([a.seat.seat, b.seat.seat].sort(), [0, 1]);
    ready(a);
    await wait(200);
    assert.equal(b.room.phase, 'wait');
    const t = await now(b);
    ready(b);
    await a.until((q) => q.room.phase === 'play');
    await b.until((q) => q.room.phase === 'play');
    assert.equal(a.room.go, b.room.go);
    assert.ok(Math.abs(a.room.go / 0.06 - t - 3400) < 100, `${a.room.go / 0.06 - t}`);
    a.say(new Uint8Array([1, 2, 3]));
    a.say({ t: 'link', sdp: 'x' });
    await b.until((q) => q.bytes.length === 1 && q.got.some((m) => m.t === 'link'));
    assert.deepEqual([...b.bytes[0]], [1, 2, 3]);
    assert.equal(a.bytes.length, 0, 'and nothing comes back to the one who said it');
  },

  'an out counts after 0.8 s, both hear it at once, and the next point comes by itself': async ({ two }) => {
    const [a, b] = await two();
    ready(a, b);
    const stop = talking(a, b);
    await a.until((q) => q.room.phase === 'play');
    const { point, go } = a.room, seat = b.seat.seat;
    b.say({ t: 'out', seat, k: go + 60, f: go + 40, point });
    const t = Date.now();
    await a.until((q) => q.room.hits[seat]);
    assert.ok(Date.now() - t < 200);
    await a.until((q) => q.room.point !== point);
    assert.ok(Math.abs(Date.now() - t - 800) < 150, `${Date.now() - t}`);
    assert.equal(a.room.score[1 - seat], 1);
    assert.equal(a.room.won, 1 - seat);
    stop();
  },

  'a link that drops for a second doesn’t stop the point. A reload does, and the score stays': async ({ two, phone }) => {
    const [a, b] = await two(), { seat, gen } = b.seat;
    ready(a, b);
    let stop = talking(a, b);
    await a.until((q) => q.room.phase === 'play');
    const { point, go } = a.room;
    a.say({ t: 'out', seat: seat, k: go + 60, f: go + 40, point });
    await a.until((q) => q.room.point !== point);
    const was = a.room;
    await leave(b);
    await wait(1000);
    const b2 = phone('b');
    await b2.until((q) => q.seat && q.room);
    stop();
    stop = talking(a, b2);
    assert.deepEqual([b2.seat.seat, b2.seat.gen], [seat, gen]);
    await wait(3500);
    assert.equal(a.room.point, was.point);
    assert.equal(a.room.phase, 'play');
    const b3 = phone('b', 'v2');
    await b2.until((q) => q.code !== null);
    assert.equal(b2.code, 4001, 'the same phone’s other page is told why');
    await a.until((q) => q.room.phase === 'wait');
    assert.notEqual(a.room.here[seat], gen);
    assert.equal(a.room.score[1 - seat], 1);
    ready(b3);
    await a.until((q) => q.room.phase === 'play');
    stop();
  },

  'a phone that went quiet, and is back only asking the time, gets its point': async ({ two }) => {
    const [a, b] = await two();
    ready(a);
    await wait(3300);
    ready(b);
    await now(b);
    assert.equal(b.room.phase, 'wait');
    await now(a);
    await b.until((q) => q.room.phase === 'play', 500);
  },

  'when the relay starts again, a phone that doesn’t come back gives up its seat': async ({ two, phone, again }) => {
    const [a, b] = await two();
    ready(a, b);
    await a.until((q) => q.room.phase === 'play');
    await again();
    const a2 = phone('a');
    await a2.until((q) => q.room && !q.room.here[b.seat.seat], 5000);
    assert.equal(a2.seat.seat, a.seat.seat);
  },

  'with nobody touching either phone, it stops and sleeps, and a touch starts the next point': async ({ two, numbers }) => {
    const [a, b] = await two();
    ready(a, b);
    const stop = talking(a, b);
    await a.until((q) => q.room.idle, 23_000);
    stop();
    assert.equal(a.room.phase, 'wait');
    const { born } = await numbers();
    for (let i = 0; i < 7; i++) {
      a.say('here?');
      b.say('here?');
      await wait(2000);
    }
    await now(a);
    await now(b);
    assert.notEqual((await numbers()).born, born, 'the room did sleep');
    a.say({ t: 'touch' });
    await b.until((q) => q.room.phase === 'play', 500);
  },

  'one that leaves for good is gone after 3 s, and the other hears it': async ({ two }) => {
    const [a, b] = await two();
    await leave(b);
    await wait(2000);
    assert.ok(a.room.here[b.seat.seat]);
    await a.until((q) => !q.room.here[b.seat.seat]);
  },

  'a third phone hears that it’s full': async ({ two, phone }) => {
    await two();
    const c = phone('c');
    await c.until((q) => q.code !== null);
    assert.equal(c.code, 4002);
  },

  'a phone’s other sockets only carry updates, each to the same one on the other phone, and they still do after the room slept': async ({ two, phone, numbers }) => {
    const [a, b] = await two(), a1 = phone('a', 'v1', { lane: 1 }), a2 = phone('a', 'v1', { lane: 2 }), b1 = phone('b', 'v1', { lane: 1 });
    for (const p of [a1, a2, b1]) await p.until((q) => q.ws.readyState === 1);
    const try3 = async (n) => {
      a1.say(new Uint8Array([n, 1]));
      await b1.until((q) => q.bytes.some((m) => m[0] === n));
      a2.say(new Uint8Array([n, 2])); // the other phone hasn't got a third one yet
      await b.until((q) => q.bytes.some((m) => m[0] === n));
      a.say(new Uint8Array([n, 0]));
      await b.until((q) => q.bytes.filter((m) => m[0] === n).length === 2);
      assert.deepEqual([a, a1, a2].map((p) => p.bytes.length), [0, 0, 0]);
      assert.deepEqual(b1.bytes.filter((m) => m[0] === n).map((m) => m[1]), [1]);
    };
    await try3(7);
    a1.say({ t: 'set', decide: 'shooter' });
    a.say({ t: 'set', look: 'late' });
    await b.until((q) => q.room.set.look === 'late');
    assert.equal(b.room.set.decide, 'target', 'only the first socket changes anything');
    assert.deepEqual([a1, a2, b1].map((p) => p.got.length), [0, 0, 0], 'or hears about the room');
    const { born } = await numbers();
    await wait(13_000);
    await try3(8);
    assert.notEqual((await numbers()).born, born, 'the room did sleep');
  },

  'another socket needs its own page to be in. When it closes, nothing stops. When the first one does, the phone is gone': async ({ two, phone }) => {
    const [a, b] = await two();
    for (const [id, visit, lane] of [['x', 'v1', 1], ['b', 'v0', 1], ['b', 'v1', 9]]) {
      const p = phone(id, visit, { lane });
      await p.until((q) => q.code !== null);
      assert.equal(p.code, 4001, `${id} ${visit} ${lane}`);
    }
    ready(a, b);
    const stop = talking(a, b), b1 = phone('b', 'v1', { lane: 1 });
    await b.until((q) => q.room.phase === 'play');
    const { point } = b.room;
    await leave(b1);
    const again = phone('b', 'v1', { lane: 1 }), alive = talking(again);
    await wait(3500);
    assert.deepEqual([a.room.phase, a.room.point, b.code], ['play', point, null]);
    await leave(b);
    await a.until((q) => !q.room.here[b.seat.seat], 3600);
    const b2 = phone('b', 'v2');
    await again.until((q) => q.code !== null);
    assert.equal(again.code, 4001, 'and a new page ends what the old one had');
    await b2.until((q) => q.seat);
    stop();
    alive();
  },

  'the two choices are shared, and rubbish does no harm': async ({ two }) => {
    const [a, b] = await two();
    for (const m of ['{', '[]', 'null', '{"t":"out"}', '{"t":"set","decide":"x"}', '{"t":"out","seat":7,"k":1,"f":1,"point":1}', new Uint8Array(9000), new Uint8Array(5000)]) a.say(m);
    a.say({ t: 'set', decide: 'shooter', look: 'late' });
    await b.until((q) => q.room.set.decide === 'shooter' && q.room.set.look === 'late');
    assert.deepEqual(b.bytes.map((m) => m.byteLength), [5000], 'all that waited behind a stuck link fits, and nothing much bigger');
  },

  'the numbers the phones send can be read later': async ({ phone, numbers }) => {
    const a = phone('a');
    await a.until((q) => q.room);
    for (const late of [70, 71, 72]) a.say({ t: 'numbers', v: { late } });
    await now(a);
    const n = (await numbers()).numbers;
    assert.deepEqual(n.map((m) => m.late), [70], 'and too many at once aren’t kept');
    assert.ok(n[0].at);
  },

  'a phone alone can wait while the room sleeps. Its seat is still there after, and it hears the next phone come in': async ({ phone, numbers }) => {
    const a = phone('a');
    await a.until((q) => q.room);
    ready(a);
    await wait(300);
    const { born } = await numbers();
    for (let i = 0; i < 7; i++) {
      a.say('here?');
      await wait(2000);
    }
    assert.equal(a.got.filter((m) => m.t === 'here').length, 7, 'it’s answered without waking the room');
    const c = phone('c');
    await c.until((q) => q.seat);
    assert.notEqual(c.seat.seat, a.seat.seat);
    await a.until((q) => q.room.here.every(Boolean));
    assert.notEqual((await numbers()).born, born, 'the room did sleep');
    const stop = talking(a, c);
    ready(c);
    await a.until((q) => q.room.phase === 'play');
    stop();
  },

  'past the day’s limit, it says so and stops': async ({ phone }) => {
    const a = phone('a');
    await a.until((q) => q.room);
    for (let i = 0; i < 40_000 && a.code === null; i++) {
      a.say(new Uint8Array([1]));
      if (i % 500 === 0) await wait(1);
    }
    await a.until((q) => q.code !== null, 20_000);
    assert.equal(a.code, 4003);
    const b = phone('b');
    await b.until((q) => q.code !== null);
    assert.equal(b.code, 4003);
  },
};

const base = 10_000 + Math.floor(Math.random() * 20_000);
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
site.close();
await wait(300); // for the relays to stop
console.log(bad ? `${bad} bad` : 'All good');
process.exit(bad ? 1 : 0);
