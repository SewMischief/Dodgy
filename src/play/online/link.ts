// The link to the other phone, by two roads: sockets to the relay, and a direct one from phone to phone (WebRTC). Each one mends itself, and the match never waits for it.
import { Clock } from './clock.ts';
import { In, Out } from './roads.ts';
import type { Choices, Room } from './rules.ts';
import type { Update } from './wire.ts';

/** The room, as the relay tells it. here is which page is open on each seat's phone, or 0 for nobody. */
export interface News extends Pick<Room, 'phase' | 'point' | 'go' | 'score' | 'won' | 'hits' | 'idle'> { set: Choices; here: [number, number]; up: [boolean, boolean] }
/** Why the relay won't have this page: two others are in, this phone opened another page, today's free limit is used up, there's a newer page, or the link isn't whole. */
export type Why = 'full' | 'again' | 'limit' | 'old' | 'key';
export interface Where { url: string; key: string; build: string; /** Which phone, and which opening of its page. */ id: string; visit: string }
export interface Ears {
  /** Updates from the other phone, each one once. */
  got(l: Update[]): void;
  /** Something about the room, or the link, is different. */
  news(): void;
}
interface Signal { from: number; to: number; n: number; desc?: RTCSessionDescriptionInit; cand?: RTCIceCandidateInit; again?: boolean }

const WHY: Record<number, Why> = { 4001: 'again', 4002: 'full', 4003: 'limit', 4004: 'old', 4005: 'key' };
/** These only tell a phone its own address, so the two can try to reach each other. */
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const now = () => performance.now();
/** How long until the next try, in ms. After a minute of them it's once a minute, so a page left open doesn't use up the free limit. */
export const pause = (tries: number) => (tries > 12 ? 60_000 : Math.min(8000, 250 * 2 ** tries));
/** The free limit starts over at midnight in London. */
export const untilReset = (date: number) => 864e5 - (date % 864e5) + 5000;

/** How many sockets to the relay a match uses, in turns. When a packet is lost, its socket is stuck until it has been sent again, and the next updates go by the others.
 *  Tried on real sockets through pretend networks (Jan 2, 2027): at a busy venue, 13 freezes a minute with one socket, 3 with two, and none with three. */
export const LANES = 3;

/** One of the other sockets. It only carries updates: everything about the room goes by the first one. */
class Lane {
  private url: string;
  private got: (b: Uint8Array) => void;
  private ws: WebSocket | null = null;
  private tries = 0;
  /** When it began, or may begin again. */
  private at = 0;
  private asked = 0;
  private next = 0;

  constructor(url: string, got: (b: Uint8Array) => void) {
    this.url = url;
    this.got = got;
  }

  get open() {
    return this.ws?.readyState === 1 ? this.ws : null;
  }

  beat(want: boolean, t: number) {
    if (!want) return this.close();
    if (!this.ws) return t >= this.at ? this.begin(t) : undefined;
    if (this.asked ? t - this.asked > 3000 : !this.open && t - this.at > 6000) return this.again();
    if (!this.open || t < this.next) return;
    if (t - this.at > 5000) this.tries = 0;
    this.asked ||= t;
    this.next = t + 2000;
    this.ws.send('here?');
  }

  close() {
    const ws = this.ws;
    this.ws = null;
    this.tries = this.at = this.asked = 0;
    if (!ws) return;
    ws.onmessage = ws.onclose = null;
    ws.close();
  }

  private begin(t: number) {
    const ws = (this.ws = new WebSocket(this.url));
    this.at = this.next = t;
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => (typeof e.data === 'string' ? (this.asked = 0) : this.got(new Uint8Array(e.data)));
    ws.onclose = () => this.again();
  }

  private again() {
    const { tries } = this;
    this.close();
    this.tries = tries + 1;
    this.at = now() + pause(tries);
  }
}

export class Link {
  clock = new Clock();
  seat = -1;
  gen = 0;
  news: News | null = null;
  why: Why | null = null;
  /** The relay's link is up. */
  linked = false;
  private where: Where;
  private ears: Ears;

  // the relay
  private ws: WebSocket | null = null;
  private began = 0;
  private since = 0;
  private asked = 0; // when the oldest question with no answer went out
  private next = 0;
  private hurry = false;
  private tries = 0;
  private later: ReturnType<typeof setTimeout> | undefined;
  private tick: ReturnType<typeof setInterval>;
  private wanted = false;
  private told: boolean | null = null;
  private more: Lane[];
  private turn = 0;

  // the direct road
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private met = 0; // the page on the other phone that it's for
  private n = 0; // which try this is
  private bad = 0;
  private patience = 0;
  private early: RTCIceCandidateInit[] = [];
  private line = Promise.resolve();

  private out = new Out();
  private in = new In();
  private seq = 0;
  private theirs = { clear: false, at: 0 };

  constructor(where: Where, ears: Ears) {
    this.where = where;
    this.ears = ears;
    this.more = Array.from({ length: LANES - 1 }, (_, i) => new Lane(`${this.address}&lane=${i + 1}`, (b) => this.hear(b, false)));
    this.tick = setInterval(() => this.beat(), 250);
    globalThis.addEventListener?.('online', this.online);
    this.open();
  }

  /** The page that's open on the other phone, or 0. */
  get other() {
    return this.news?.here[1 - this.seat] ?? 0;
  }
  /** Whether this page is loaded, and on the screen. The room hears it once the clock is right too. */
  set want(v: boolean) {
    this.wanted = v;
    this.sync();
  }
  /** Which road brings the most, or null when nothing comes. */
  road() {
    return this.in.road(now());
  }

  private get address() {
    const { url, key, build, id, visit } = this.where;
    return `${url}/room?k=${key}&b=${build}&id=${id}&v=${visit}`;
  }

  send(u: Omit<Update, 'gen' | 'seq' | 'clear'>) {
    const t = now(), dc = this.dc, free = [this.linked ? this.ws : null, ...this.more.map((l) => l.open)].filter((ws) => ws && ws.bufferedAmount < 1500);
    this.seq = (this.seq + 1) % 65536;
    const { direct, relay } = this.out.add({ ...u, gen: this.gen, seq: this.seq, clear: this.in.clear(t) }, this.theirs.clear && t - this.theirs.at < 1000, free.length > 0);
    if (dc?.readyState === 'open' && dc.bufferedAmount < 3000) dc.send(direct as Uint8Array<ArrayBuffer>);
    if (relay) free[this.turn++ % free.length]!.send(relay as Uint8Array<ArrayBuffer>);
  }

  say(m: object) {
    if (this.linked) this.ws!.send(JSON.stringify(m));
  }

  /** This page again, after another one on the same phone took its seat. */
  take() {
    this.why = null;
    this.open();
  }

  /** Someone's touching the page, so the next try is now. */
  hurryUp() {
    if (!this.ws && !this.why && now() - this.began > 2000) this.redo(0);
  }

  /** The page is on the screen again. The phone may have slept, so nothing from before is trusted. */
  back() {
    this.clock = new Clock();
    this.told = null;
    for (const l of this.more) l.close();
    if (this.linked) {
      this.hurry = true;
      this.asked = 0;
      this.pings();
    } else this.online();
  }

  close() {
    clearInterval(this.tick);
    clearTimeout(this.later);
    globalThis.removeEventListener?.('online', this.online);
    this.part();
    this.drop();
    for (const l of this.more) l.close();
  }

  private online = () => {
    if (!this.linked && (!this.why || this.why === 'full')) this.redo(0);
  };

  private open() {
    this.drop();
    this.began = now();
    const ws = (this.ws = new WebSocket(this.address));
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => this.heard(e.data);
    ws.onclose = (e) => {
      this.why = WHY[e.code] ?? null;
      if (!this.why) return this.redo();
      this.drop();
      this.news = null;
      this.part();
      if (this.why === 'full') this.redo(Math.min(60_000, 3000 * 2 ** this.tries));
      if (this.why === 'limit') this.redo(untilReset(Date.now()));
      this.ears.news();
    };
  }

  private drop() {
    const ws = this.ws;
    clearTimeout(this.later);
    this.ws = null;
    this.linked = this.hurry = false;
    this.asked = 0;
    if (!ws) return;
    ws.onmessage = ws.onclose = null;
    ws.close();
  }

  private redo(wait = pause(this.tries)) {
    this.drop();
    this.tries++;
    this.later = setTimeout(() => this.open(), wait);
    this.ears.news();
  }

  private beat() {
    const t = now(), both = this.other > 0 && !this.news!.idle;
    for (const l of this.more) l.beat(both, t);
    if (this.linked) {
      if (this.asked && t - this.asked > (this.hurry ? 1500 : both ? 3000 : 4000)) return this.redo(0);
      if (t >= this.next) this.ask(both);
      if (t - this.since > 5000) this.tries = 0;
      this.mend(t);
    } else if (this.ws && t - this.began > 6000) this.redo();
  }

  /** What time it is in the room, or, alone, only whether the link still works, which the relay answers in its sleep. */
  private ask(time: boolean) {
    const t = now();
    this.asked ||= t;
    this.next = t + (time ? 2000 : 8000);
    this.ws!.send(time ? JSON.stringify({ t: 'ping', c: t }) : 'here?');
  }

  private pings() {
    for (let i = 0; i < 5; i++) setTimeout(() => this.linked && this.ask(true), i * 60);
  }

  private sync() {
    const up = this.wanted && this.clock.ready;
    if (!this.linked || up === this.told) return;
    this.told = up;
    this.say({ t: 'ready', up });
  }

  private heard(d: string | ArrayBuffer) {
    if (typeof d !== 'string') return this.hear(new Uint8Array(d), false);
    if (d === 'here') {
      this.asked = 0;
      return;
    }
    const m = JSON.parse(d);
    if (m.t === 'pong') {
      this.asked = 0;
      this.hurry = false;
      this.clock.add(m.c, m.r, now());
      return this.sync();
    }
    if (m.t === 'link') {
      this.line = this.line.then(() => this.signal(m)).catch(() => {});
      return;
    }
    if (m.t === 'seat') {
      if (m.gen !== this.gen) this.met = 0;
      Object.assign(this, { seat: m.seat, gen: m.gen, linked: true, why: null, told: null, since: now() });
      for (const l of this.more) if (!l.open) l.close(); // there's a signal again, so they try now
      this.pings();
      this.sync();
    } else if (m.t === 'room') {
      if (this.news?.idle && !m.idle) this.pings(); // it only asked whether the link works until now
      this.news = m;
      if (this.other !== this.met) {
        this.met = this.other;
        this.patience = 4000;
        this.part();
        if (this.met) {
          this.pings();
          if (this.seat === 0) this.meet();
        }
      }
    }
    this.ears.news();
  }

  private hear(b: Uint8Array, direct: boolean) {
    const t = now(), l = this.in.take(b, direct, this.other, t);
    if (!l.length) return;
    this.theirs = { clear: l.at(-1)!.clear, at: t };
    this.ears.got(l);
  }

  /* The direct road. Seat 0 always asks first. When it doesn't work, both start over with a new one, while the relay goes on. */

  private part() {
    if (this.pc) {
      this.pc.onicecandidate = this.dc!.onmessage = null;
      this.pc.close();
    }
    this.pc = this.dc = null;
    this.early = [];
    this.bad = 0;
  }

  private make(n: number) {
    this.part();
    this.n = n;
    const pc = (this.pc = new RTCPeerConnection({ iceServers: ICE })), dc = (this.dc = pc.createDataChannel('play', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }));
    dc.binaryType = 'arraybuffer';
    dc.onmessage = (e) => this.hear(new Uint8Array(e.data), true);
    pc.onicecandidate = (e) => e.candidate && this.pass({ cand: e.candidate.toJSON() });
    return pc;
  }

  private pass(m: Partial<Signal>) {
    this.say({ t: 'link', from: this.gen, to: this.met, n: this.n, ...m });
  }

  private async meet() {
    if (typeof RTCPeerConnection === 'undefined') return;
    const pc = this.make(this.n + 1);
    await pc.setLocalDescription(await pc.createOffer());
    if (this.pc === pc) this.pass({ desc: pc.localDescription!.toJSON() });
  }

  private async signal(m: Signal) {
    if (m.to !== this.gen || m.from !== this.met || typeof RTCPeerConnection === 'undefined') return;
    if (m.again) return this.seat === 0 && m.n === this.n ? this.meet() : undefined;
    if (m.desc?.type === 'offer') this.make(m.n);
    const pc = this.pc;
    if (!pc || m.n !== this.n) return;
    if (m.cand) return pc.remoteDescription ? pc.addIceCandidate(m.cand) : void this.early.push(m.cand);
    if (!m.desc) return;
    await pc.setRemoteDescription(m.desc);
    if (m.desc.type === 'offer') {
      await pc.setLocalDescription(await pc.createAnswer());
      if (this.pc === pc) this.pass({ desc: pc.localDescription!.toJSON() });
    }
    for (const c of this.early.splice(0)) await pc.addIceCandidate(c);
  }

  private mend(t: number) {
    if (!this.met || typeof RTCPeerConnection === 'undefined') return;
    if (this.dc?.readyState === 'open' && ['connected', 'completed'].includes(this.pc!.iceConnectionState)) {
      this.bad = 0;
      this.patience = 4000;
      return;
    }
    this.bad ||= t;
    if (t - this.bad < this.patience) return;
    this.bad = t;
    this.patience = Math.min(60_000, this.patience * 2);
    if (this.seat === 0) this.meet();
    else this.pass({ again: true });
  }
}
