// A match between two phones, from this phone's side: which tick it is, where the friend is shown, how old each ball is, and who decides a hit.
// You're always now, and the friend is always a short wait ago (smooth.ts). Whoever a ball lands on decides if it counts, unless the two picked the shooter.
// It knows nothing of the game's own workings (game.js does the rest), so it can be tested without it. Every time here is in ticks, on the room's clock.
import type { News } from './link.ts';
import { Friend, MS } from './smooth.ts';
import { asSent, turnedCall, turnedMove, turnedShot, type Call, type Move, type Shot, type Update } from './wire.ts';

/** What a match needs of the link to the other phone (link.ts). */
export interface Way {
  clock: { ready: boolean; at(now: number): number };
  seat: number;
  news: News | null;
  other: number;
  send(u: Omit<Update, 'gen' | 'seq' | 'clear'>): void;
  say(m: object): void;
}
/** A ball's own clock. */
export interface Ball {
  /** The shooter's count of it, and when it was shot. */
  id: number; k: number;
  mine: boolean;
  /** For yours: how many ticks it flies to get as far as the friend. */
  far: number;
  /** How many ticks it has flown, and in how many steps of the game, 6 to a tick. */
  age: number; done: number;
  /** Its luck, off a bunker or off you, the same on both phones. */
  rand: () => number;
}
/** alone: nobody to play yet. over: someone won the point, and the next one hasn't begun. done: someone won the match. */
export type Stage = 'alone' | 'over' | 'count' | 'live' | 'done';
type Spot = { x: number; y: number; z: number };

const COUNT = 180; // the count before a point
const CATCH = 30; // it runs this many ticks at most to catch up in one picture, and skips the rest
const LATE = 45; // a ball this late never shows
const TELL = 30; // how often it says who's out, until the room has it
const SOON = 15, JUST = 3; // a hit you saw counts as fine when the word comes this soon after it, or only just before

/** Random numbers that go by the ball, so both phones get the same ones. */
export function dice({ id, k }: { id: number; k: number }): () => number {
  let a = Math.imul(id + 1, 0x9e3779b1) ^ k;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How many hits looked right on this screen, and how many didn't: paint that touched someone with nothing coming of it, or an out that no paint touched. */
class Looks {
  right = 0;
  wrong = 0;
  private touches: number[] = [];
  private alone = NaN;

  touch(k: number) {
    if (k - this.alone <= JUST) {
      this.right++;
      this.alone = NaN;
    } else this.touches.push(k);
  }
  word(k: number) {
    if (this.touches.length) this.right++;
    else this.alone = k;
    this.touches = [];
  }
  tick(k: number) {
    const old = this.touches.filter((t) => k - t > SOON);
    this.wrong += old.length;
    if (old.length) this.touches = this.touches.filter((t) => k - t <= SOON);
    if (k - this.alone > JUST) {
      this.wrong++;
      this.alone = NaN;
    }
  }
}

export class Match {
  /** The tick the game is on, and the one the friend is shown at. */
  k = 0;
  shown = 0;
  stage: Stage = 'alone';
  point = -1;
  /** Ticks until go. */
  left = 0;
  /** You, and the friend. */
  out: [boolean, boolean] = [false, false];
  /** Everyone goes back to their bunker. The game sets it back. */
  fresh = true;
  /** How the last point went for you. again: you were both hit. */
  result: 'won' | 'lost' | 'again' | null = null;
  /** The friend, as shown at this tick. */
  them: Move | null = null;
  friend = new Friend();
  looks = new Looks();

  private way: Way;
  private time = 0;
  private was = NaN;
  private balls = 0;
  private inbox: Shot[] = [];
  private heard: Call[] = [];
  private shots: Shot[] = [];
  private calls: Call[] = [];
  private claims: Array<{ seat: number; k: number; f: number; at: number }> = [];
  private sent = 0;
  private set = '';

  constructor(way: Way) {
    this.way = way;
  }

  get together() {
    return this.stage !== 'alone';
  }
  private get shooter() {
    return this.way.news?.set.decide === 'shooter';
  }

  /** How many ticks to run for a picture at this moment, and how far it is into the one after. */
  run(now: number): { ticks: number; part: number } {
    const c = this.way.clock;
    this.time = c.ready ? c.at(now) * MS : this.time + (now - this.was || 0) * MS;
    this.was = now;
    const k = Math.floor(this.time);
    if (Math.abs(k - this.k) > CATCH) this.k = k - 1;
    return { ticks: Math.max(0, k - this.k), part: this.time - k };
  }

  /** One tick on. */
  tick() {
    const n = this.way.news, was = this.stage;
    this.k++;
    this.left = n ? n.go - this.k : 0;
    this.stage = !n || n.phase === 'wait' ? 'alone' : n.phase === 'done' ? 'done' : n.point !== this.point && this.left > COUNT ? 'over' : this.left > 0 ? 'count' : 'live';
    if (this.stage === 'alone' && was !== 'alone') this.begin(-1);
    else if (n?.phase === 'play' && this.stage !== 'over' && n.point !== this.point) this.begin(n.point);
    if (was === 'live' && (this.stage === 'over' || this.stage === 'done')) this.result = n!.won === null ? null : n!.won < 0 ? 'again' : n!.won === this.way.seat ? 'won' : 'lost';
    this.them = this.see(this.k);
    if (this.them?.out) this.out[1] = true;
    const set = n ? n.set.decide + n.set.look : this.set;
    if (set !== this.set) this.looks = new Looks(); // each way to play gets its own count
    this.set = set;
    this.looks.tick(this.k);
    this.claims = this.claims.filter((c) => n?.phase === 'play' && n.point === this.point && !n.hits[c.seat]);
    for (const c of this.claims) if (this.k - c.at >= TELL) this.tell(c);
  }

  private begin(point: number) {
    this.point = point;
    this.out = [false, false];
    this.fresh = true;
    this.friend.forget();
    this.inbox = [];
    this.heard = [];
    this.shots = [];
    this.calls = [];
  }

  /** From the other phone, here at this tick. */
  got(l: Update[], at: number) {
    for (const u of l) {
      if (u.point !== this.point || !this.together) continue;
      this.friend.got(u.k, turnedMove(u.move), at);
      this.inbox.push(...u.shots.map(turnedShot));
      this.heard.push(...u.calls.map(turnedCall));
    }
  }

  /** Where to draw the friend at this moment. */
  see(at: number): Move | null {
    const f = this.together ? this.friend.show(at) : null;
    this.shown = this.together ? at - this.friend.wait : at;
    return f && f.move;
  }

  /** You shot, and it flies this many ticks to get as far as the friend. It gives back the ball as both phones fly it. */
  shoot(s: Omit<Shot, 'id' | 'k'>, far: number): { shot: Shot; ball: Ball } {
    const shot = asSent({ ...s, id: (this.balls = (this.balls + 1) % 65536), k: this.k });
    if (this.together) this.shots.push(shot);
    return { shot, ball: { id: shot.id, k: shot.k, mine: true, far, age: 0, done: 0, rand: dice(shot) } };
  }

  /** The friend's paint that's new, turned to your end. */
  arrivals(): Array<{ shot: Shot; ball: Ball }> {
    return this.inbox.splice(0).filter((s) => this.k - s.k <= LATE).map((shot) => ({ shot, ball: { id: shot.id, k: shot.k, mine: false, far: 0, age: 0, done: 0, rand: dice(shot) } }));
  }

  /** How many steps this ball flies in this tick, or -1 to put it away. */
  steps(b: Ball): number {
    const now = this.k - b.k + 1, age = b.mine && this.together && !this.shooter ? this.mine(b) : now;
    if (now < 0 || Math.abs(age - b.age) > LATE) return -1;
    b.age = Math.max(b.age, age);
    const n = Math.floor(b.age * 6 + 1e-6) - b.done;
    b.done += n;
    return n;
  }

  /* Your paint has to land on them when they're shown at the moment it really got there. So it leaves late by as long as they're shown late, or it leaves at once and flies
     that much slower until it's as far as they are. */
  private mine(b: Ball): number {
    const late = this.shown - b.k + 1;
    if (this.way.news!.set.look === 'late' || late >= b.far) return Math.max(0, late);
    return b.age + (b.far - b.age) / Math.max(1, b.far - late + 1);
  }

  /** A ball touched someone on this screen: you, or the friend as drawn. bounces is its luck, if it's decided here. on: it flies on. */
  touch(b: Ball, at: Spot, bounces: boolean): 'on' | 'out' | 'bounce' {
    this.looks.touch(this.k);
    if (b.mine === this.shooter) {
      const k = Math.round(b.mine ? this.shown : this.k), { x, y, z } = at, { seat } = this.way;
      if (this.together) this.calls.push({ id: b.id, k, out: !bounces, own: b.mine, x, y, z });
      if (!bounces) {
        this.claims.push({ seat: b.mine ? 1 - seat : seat, k, f: b.k, at: 0 });
        this.tell(this.claims.at(-1)!);
      }
      return this.word(!bounces, b.mine);
    }
    const i = this.heard.findIndex((c) => c.id === b.id && c.own !== b.mine);
    if (i < 0) return 'on';
    return this.word(this.heard.splice(i, 1)[0].out, b.mine);
  }

  /** What the other phone decided, once it's time: about your ball, when the friend is shown at that moment, and about theirs at once. */
  words(): Array<{ call: Call; mine: boolean }> {
    const due = this.heard.filter((c) => c.own || this.shown >= c.k);
    if (!due.length) return [];
    this.heard = this.heard.filter((c) => !due.includes(c));
    return due.map((call) => (this.word(call.out, !call.own), { call, mine: !call.own }));
  }

  private word(out: boolean, mine: boolean) {
    this.looks.word(this.k);
    if (out) this.out[mine ? 1 : 0] = true;
    return out ? 'out' : 'bounce';
  }

  private tell(c: (typeof this.claims)[number]) {
    c.at = this.k;
    this.way.say({ t: 'out', seat: c.seat, k: c.k, f: c.f, point: this.point });
  }

  /** After each picture: where you are now, and what happened since. */
  send(move: Move) {
    if (!this.together || (this.k - this.sent < 2 && !this.shots.length && !this.calls.length)) return;
    this.sent = this.k;
    this.way.send({ k: this.k, point: this.point, move, shots: this.shots.splice(0), calls: this.calls.splice(0) });
  }
}
