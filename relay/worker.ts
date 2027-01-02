// The relay for two phones playing Play: one small room that passes on what each phone says, and keeps the clock, the count, and the score (src/play/online/rules.ts).
// It also hands out the test page. It runs on Cloudflare's free plan, as its own Worker, "play-test". Nothing of Dodgy's or Logistics' is in it.
import { DurableObject, type Socket, type Space, type State } from 'cloudflare:workers';
import { closed, due, enter, heard, newRoom, out, pick, ready, step, touch, type Room as Rules } from '../src/play/online/rules.ts';

interface Env {
  ROOM: Space;
  FILES: Space;
  /** The end of the link (after #). Without it, nobody gets into the room, or uses up the free limit. */
  KEY: string;
  /** Which build of the page belongs with this Worker. A page from another build loads itself again. */
  BUILD: string;
  /** Where the page's files are fetched from, once each. list.json there says what each one is, with a * for the ones that are zipped. */
  FROM: string;
  /** The most messages a day. The free plan allows 100,000 requests, which Logistics shares, and 20 messages count as one. */
  A_DAY: string;
}

/** Why a link was closed for good, for the page to say. */
const AGAIN = 4001, FULL = 4002, LIMIT = 4003, OLD = 4004, KEY = 4005;
/** Turns a page away. */
function no(code: number) {
  const { 0: theirs, 1: ws } = new WebSocketPair();
  ws.accept();
  ws.close(code);
  return new Response(null, { status: 101, webSocket: theirs });
}
const socket = (req: Request) => req.headers.get('upgrade') === 'websocket';

export class Room extends DurableObject<Env> {
  private r: Rules = newRoom();
  /** When the room opened. Every time in it counts from here. */
  private opened = Date.now();
  private born = Date.now();
  /** Every open socket, and whose it is. A phone's first one (lane 0) is its link to the room. The others only carry updates. */
  private who = new Map<Socket, { seat: number; gen: number; lane: number }>();
  private told = -1;
  private check = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private used = { day: '', n: 0 };
  /** When each seat's numbers were last kept. */
  private noted = [-1e9, -1e9];

  constructor(ctx: State, env: Env) {
    super(ctx, env);
    this.sql('CREATE TABLE IF NOT EXISTS kept (k TEXT PRIMARY KEY, v TEXT)');
    this.sql('CREATE TABLE IF NOT EXISTS numbers (at INTEGER, v TEXT)');
    // The room may have slept: nobody was playing, but the links stay open.
    const was = this.sql<{ v: string }>('SELECT v FROM kept WHERE k = ?', 'room')[0];
    if (was) ({ r: this.r, opened: this.opened, used: this.used } = JSON.parse(was.v));
    this.told = this.r.n;
    for (const ws of ctx.getWebSockets()) if (ws.readyState === 1) this.who.set(ws, ws.deserializeAttachment() as { seat: number; gen: number; lane: number });
    // After a new version of this, every link is cut, and nobody hears it. Whoever doesn't come back is gone.
    this.r.seats.forEach((s, i) => s && !s.gone && !this.main(i) && closed(this.r, i, s.gen, this.now));
    // A phone that's alone asks now and then whether its link still works. This answers without waking the room, so it costs nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('here?', 'here'));
  }

  private sql<T = Record<string, string | number>>(q: string, ...v: unknown[]) {
    return this.ctx.storage.sql.exec<T>(q, ...v).toArray();
  }
  private get now() {
    return Date.now() - this.opened;
  }
  private get most() {
    return +this.env.A_DAY || 600_000;
  }
  private save() {
    this.sql('INSERT OR REPLACE INTO kept VALUES (?, ?)', 'room', JSON.stringify({ r: this.r, opened: this.opened, used: this.used }));
  }

  async fetch(req: Request): Promise<Response> {
    const q = new URL(req.url).searchParams;
    if (!socket(req)) return Response.json({ room: this.r, used: this.used, born: this.born, numbers: this.sql<{ v: string }>('SELECT v FROM numbers ORDER BY at DESC LIMIT 400').map((n) => JSON.parse(n.v)) });
    if (q.get('b') !== this.env.BUILD) return no(OLD);
    if (this.count(20) > this.most) return no(LIMIT);
    const id = String(q.get('id')).slice(0, 40), visit = String(q.get('v')).slice(0, 40), lane = Number(q.get('lane'));
    if (lane) {
      const seat = this.r.seats.findIndex((s) => s?.on && s.id === id && s.visit === visit);
      return seat >= 0 && (lane === 1 || lane === 2) ? this.let({ seat, gen: this.r.seats[seat]!.gen, lane }).theirs : no(AGAIN);
    }
    for (const [s, w] of this.who) heard(this.r, w.seat, Math.max(this.r.seats[w.seat]!.seen, (this.ctx.getWebSocketAutoResponseTimestamp(s)?.getTime() ?? 0) - this.opened));
    const at = enter(this.r, id, visit, this.now);
    if (!at) return no(FULL);
    const { ws, theirs } = this.let({ ...at, lane: 0 });
    ws.send(JSON.stringify({ t: 'seat', ...at }));
    ws.send(this.news);
    this.go();
    return theirs;
  }

  /** Opens one of a phone's sockets. The one it had in its place is closed, and so are all of an older page's. */
  private let(at: { seat: number; gen: number; lane: number }) {
    for (const [old, w] of this.who) if (w.seat === at.seat && (w.lane === at.lane || w.gen !== at.gen)) this.drop(old, AGAIN);
    const { 0: webSocket, 1: ws } = new WebSocketPair();
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment(at);
    this.who.set(ws, at);
    return { ws, theirs: new Response(null, { status: 101, webSocket }) };
  }
  /** A phone's link to the room. */
  private main(seat: number) {
    return [...this.who].find(([, w]) => w.seat === seat && !w.lane)?.[0];
  }

  private drop(ws: Socket, code: number) {
    this.who.delete(ws);
    try {
      ws.close(code);
    } catch {
      // it was gone already
    }
  }

  /** Counts messages, by the day the free limit goes by. */
  private count(n: number) {
    const day = new Date().toISOString().slice(0, 10);
    if (this.used.day !== day) this.used = { day, n: 0 };
    const was = this.used.n;
    this.used.n += n;
    if (Math.floor(was / 1000) !== Math.floor(this.used.n / 1000)) this.save();
    return this.used.n;
  }

  private tell(seat: number, m: string | ArrayBuffer, lane = 0) {
    try {
      ([...this.who].find(([, w]) => w.seat === seat && w.lane === lane)?.[0] ?? this.main(seat))?.send(m);
    } catch {
      // closing
    }
  }

  webSocketMessage(ws: Socket, m: string | ArrayBuffer) {
    const w = this.who.get(ws), now = this.now;
    if (!w) return;
    if (this.count(1) > this.most) {
      for (const s of [...this.who.keys()]) this.drop(s, LIMIT);
      return this.save();
    }
    heard(this.r, w.seat, now);
    if (typeof m !== 'string') {
      if (m.byteLength <= 8000) this.tell(1 - w.seat, m, w.lane);
      if (now >= this.check) {
        this.check = now + 250;
        this.go();
      }
      return;
    }
    if (w.lane) return;
    let t;
    try {
      t = JSON.parse(m);
    } catch {
      return;
    }
    if (t?.t === 'ping') ws.send(JSON.stringify({ t: 'pong', c: t.c, r: now }));
    if (t?.t === 'link' && m.length < 20_000) return this.tell(1 - w.seat, m);
    if (t?.t === 'ready') ready(this.r, w.seat, !!t.up, now);
    if (t?.t === 'touch') touch(this.r, now);
    if (t?.t === 'out' && [t.seat, t.k, t.f, t.point].every(Number.isInteger) && (t.seat === 0 || t.seat === 1)) out(this.r, t.seat, t.k, t.f, t.point, now);
    if (t?.t === 'set') pick(this.r, t);
    if (t?.t === 'numbers' && m.length < 2000 && now - this.noted[w.seat] > 5000) {
      this.noted[w.seat] = now;
      const v = JSON.stringify({ at: new Date().toISOString(), seat: w.seat, ...t.v });
      this.sql('INSERT INTO numbers VALUES (?, ?)', Date.now(), v);
    }
    this.go();
  }

  webSocketClose(ws: Socket) {
    const w = this.who.get(ws);
    this.drop(ws, 1000);
    if (!w || w.lane || this.main(w.seat)) return;
    closed(this.r, w.seat, w.gen, this.now);
    this.go();
  }
  webSocketError(ws: Socket) {
    this.webSocketClose(ws);
  }

  /** Moves the match along, and tells both phones when anything changed. */
  private go() {
    const now = this.now, r = this.r;
    step(r, now);
    clearTimeout(this.timer);
    const next = due(r);
    if (next) this.timer = setTimeout(() => this.go(), Math.max(0, next - now));
    if (r.n === this.told) return;
    this.told = r.n;
    this.save();
    for (const s of [0, 1]) this.tell(s, this.news);
  }

  /** The room as the phones hear it. */
  private get news() {
    const { phase, point, go, score, won, hits, set, idle, seats } = this.r;
    return JSON.stringify({ t: 'room', phase, point, go, score, won, hits, set, idle, here: seats.map((s) => (s?.on ? s.gen : 0)), up: seats.map((s) => !!s?.up) });
  }
}

/** The page's own files. Each is fetched once, and kept, because Cloudflare's own cache doesn't work on a workers.dev address. */
export class Files extends DurableObject<Env> {
  private list: Record<string, string> | undefined;

  constructor(ctx: State, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS files (name TEXT, part INTEGER, bytes BLOB, PRIMARY KEY (name, part))');
  }

  /** One file of this build, or null. */
  private async file(name: string): Promise<Uint8Array | null> {
    const sql = this.ctx.storage.sql, key = this.env.BUILD + name;
    let parts = sql.exec<{ bytes: ArrayBuffer }>('SELECT bytes FROM files WHERE name = ? ORDER BY part', key).toArray().map((p) => p.bytes);
    if (!parts.length) {
      const got = await fetch(this.env.FROM + name).catch(() => null);
      if (!got?.ok) return null;
      const all = await got.arrayBuffer();
      parts = [];
      for (let at = 0; at < all.byteLength; at += 1e6) parts.push(all.slice(at, at + 1e6)); // a row holds 2 MB at most
      sql.exec('DELETE FROM files WHERE substr(name, 1, ?) <> ?', this.env.BUILD.length, this.env.BUILD); // the builds before this one
      parts.forEach((p, i) => sql.exec('INSERT OR REPLACE INTO files VALUES (?, ?, ?)', key, i, p));
    }
    const whole = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    parts.reduce((at, p) => (whole.set(new Uint8Array(p), at), at + p.byteLength), 0);
    return whole;
  }

  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname, name = path === '/' ? '/play.html' : path, fixed = name.startsWith('/assets/');
    if (!this.list) {
      const l = await this.file('/list.json');
      if (!l) return new Response('The page isn’t here yet', { status: 502 });
      this.list = JSON.parse(new TextDecoder().decode(l)) as Record<string, string>;
    }
    const type = this.list[name], zipped = type?.endsWith('*');
    if (!type) return new Response('Not here', { status: 404 });
    const head: Record<string, string> = {
      'content-type': type.replace('*', ''), 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', etag: `"${this.env.BUILD}"`,
      // What's in assets has a name that changes with what's in it. The rest is asked for again each time.
      'cache-control': fixed ? 'public, max-age=31536000, immutable' : 'no-cache',
      ...(zipped && { 'content-encoding': 'gzip' }),
    };
    if (!fixed && req.headers.get('if-none-match')?.includes(this.env.BUILD)) return new Response(null, { status: 304, headers: head });
    const body = await this.file(name);
    return body ? new Response(body as BodyInit, { headers: head, encodeBody: zipped ? 'manual' : 'automatic' }) : new Response('This file didn’t come', { status: 502 });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/room' || url.pathname === '/numbers') {
      if (url.searchParams.get('k') !== env.KEY) return socket(req) ? no(KEY) : new Response('This needs its own link', { status: 403 });
      // In the west of North America, next to the phones that will use it, wherever the first visit comes from.
      return env.ROOM.get(env.ROOM.idFromName('test'), { locationHint: 'wnam' }).fetch(req);
    }
    if (req.method !== 'GET') return new Response(null, { status: 405 });
    return env.FILES.get(env.FILES.idFromName('files'), { locationHint: 'wnam' }).fetch(req);
  },
};
