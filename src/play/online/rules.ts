// What the room decides for two phones: who's in, when a point starts, who won it, and the score. The relay runs this, and nothing else may keep score.
// Pure: every call says what time it is, in milliseconds since the room opened.

/** Who decides a hit: whoever it lands on, or whoever shot it. And how your own paint is shown, so it lands when their answer does. */
export interface Choices { decide: 'target' | 'shooter'; look: 'slow' | 'late' }
interface Seat {
  /** Which phone, and which time its page was opened. */
  id: string; visit: string;
  /** Goes up each time a page opens, so the other phone knows to forget what came before. */
  gen: number;
  on: boolean; up: boolean;
  /** When it last said anything, and when its link closed, or 0. */
  seen: number; gone: number;
}
/** When someone was hit, and when that ball was shot, in ticks. */
interface Hit { k: number; f: number }
export interface Room {
  /** wait: someone's missing. play: a point is on, or about to be (it starts at go). done: someone won the match. */
  phase: 'wait' | 'play' | 'done';
  seats: [Seat | null, Seat | null];
  point: number;
  /** The tick the point starts on. */
  go: number;
  score: [number, number];
  /** Who won the last point: a seat, or -1 when both were hit and it's played again. */
  won: number | null;
  hits: [Hit | null, Hit | null];
  /** When this point settles, or the next match starts, or 0. */
  until: number;
  set: Choices;
  /** Nobody has touched either phone for a long time. */
  idle: boolean;
  touched: number;
  gens: number;
  /** Goes up with every change the phones should hear about. */
  n: number;
}

export const TO = 11;
/** From both being in, to go: a 3 second count, and a little time for the news to arrive. */
export const LEAD = 3400;
/** After a hit, paint already in the air still counts. At 130 ft it flies for three quarters of a second. */
export const SETTLE = 800;
/** From the end of one point to go in the next: time to see who won it, and the count. */
export const BETWEEN = 4400;
export const DONE = 5000;
/** A phone that says nothing for this long is away. One whose link only dropped for a moment gets to play on. */
export const AWAY = 3000;
/** Someone else may have the seat of a phone that left, or that has said nothing for this long. */
export const FREE = 20_000;
/** With no touch on either phone for this long it stops, so a phone left on a table doesn't use up the free limit. */
export const IDLE = 10 * 60_000;

export const tickAt = (ms: number) => Math.round(ms * 0.06);

export const newRoom = (): Room => ({ phase: 'wait', seats: [null, null], point: 0, go: 0, score: [0, 0], won: null, hits: [null, null], until: 0, set: { decide: 'target', look: 'slow' }, idle: false, touched: 0, gens: 0, n: 0 });

/** A phone comes in, or comes back. Null when two others are already playing. */
export function enter(r: Room, id: string, visit: string, now: number): { seat: number; gen: number } | null {
  const first = (f: (s: Seat | null) => boolean) => r.seats.findIndex(f);
  const seat = [first((s) => s?.id === id), first((s) => !s), first((s) => !s?.on), first((s) => !!s && now - s.seen > FREE)].find((i) => i >= 0);
  if (seat === undefined) return null;
  const was = r.seats[seat];
  touch(r, now);
  if (was?.id === id && was.visit === visit) {
    if (!was.on) r.n++;
    Object.assign(was, { on: true, seen: now, gone: 0 });
    return { seat, gen: was.gen };
  }
  if (was && was.id !== id) {
    r.score = [0, 0];
    r.won = null;
  }
  const gen = (r.gens = (r.gens % 255) + 1);
  r.seats[seat] = { id, visit, gen, on: true, up: false, seen: now, gone: 0 };
  r.n++;
  return { seat, gen };
}

/** Its link closed. gen says which page's, because a newer one may be in already. */
export function closed(r: Room, seat: number, gen: number, now: number) {
  const s = r.seats[seat];
  if (s?.gen === gen) s.gone = now;
}

export function heard(r: Room, seat: number, now: number) {
  const s = r.seats[seat];
  if (s) s.seen = now;
}

/** Loaded and on the room's clock, or put away. */
export function ready(r: Room, seat: number, up: boolean, now: number) {
  const s = r.seats[seat];
  if (!s) return;
  if (s.up !== up) r.n++;
  Object.assign(s, { up, seen: now });
  if (up) touch(r, now);
}

/** Someone is really there. */
export function touch(r: Room, now: number) {
  r.touched = now;
  if (r.idle) r.n++;
  r.idle = false;
}

/** Someone was hit at tick k, by a ball shot at tick f. */
export function out(r: Room, seat: number, k: number, f: number, point: number, now: number) {
  if (r.phase !== 'play' || point !== r.point || k < r.go || r.hits[seat]) return;
  r.hits[seat] = { k, f };
  r.until ||= now + SETTLE;
  r.n++;
}

export function pick(r: Room, c: Partial<Choices>) {
  const { decide, look } = r.set;
  if (c.decide === 'target' || c.decide === 'shooter') r.set.decide = c.decide;
  if (c.look === 'slow' || c.look === 'late') r.set.look = c.look;
  if (r.set.decide !== decide || r.set.look !== look) r.n++;
}

function start(r: Room, at: number) {
  Object.assign(r, { phase: 'play', point: (r.point + 1) % 256, go: tickAt(at), hits: [null, null], until: 0 });
  r.n++;
}

/** When step() has something to do by itself, or 0. */
export const due = (r: Room) => [r.until, ...r.seats.map((s) => (s?.on && s.gone ? s.gone + AWAY : 0))].reduce((a, b) => (a && b ? Math.min(a, b) : a || b), 0);

/** Moves the match along. Call it after anything happens, and when it's due. */
export function step(r: Room, now: number) {
  for (const s of r.seats)
    if (s?.on && s.gone && now >= s.gone + AWAY) {
      Object.assign(s, { on: false, up: false });
      r.n++;
    }
  const both = r.seats.every((s) => s && s.on && s.up && now - s.seen <= AWAY);
  if (both && !r.idle && now - r.touched > IDLE) {
    r.idle = true;
    r.n++;
  }
  if (!both || r.idle) {
    if (r.phase === 'wait') return;
    Object.assign(r, { phase: 'wait', hits: [null, null], until: 0 });
    r.n++;
  } else if (r.phase === 'wait') start(r, now + LEAD);
  else if (r.until && now >= r.until) {
    if (r.phase === 'done') {
      r.score = [0, 0];
      r.won = null;
      return start(r, now + LEAD);
    }
    const [a, b] = r.hits;
    // Paint shot before you were hit counts, and paint shot after doesn't.
    r.won = !a ? 0 : !b ? 1 : b.f > a.k ? 1 : a.f > b.k ? 0 : -1;
    if (r.won >= 0 && ++r.score[r.won] >= TO) {
      Object.assign(r, { phase: 'done', until: now + DONE, hits: [null, null] });
      r.n++;
    } else start(r, now + BETWEEN);
  }
}
