import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

// How a player's run and shots change under a finger. Pure and in field feet, with no idea of breakouts, matches, or
// the screen, so Breakouts and Scout share it. `scale` is screen pixels per foot.

export type Pt = [number, number];

/** One shot. Fired from `a` to `b` of the run (0 its start, 1 its end); a single point when they match. */
export interface Shot {
  a: number;
  b: number;
  tx: number;
  ty: number;
  /** They stood there to shoot, so Play has them wait. At the start of a run, that's a delay. */
  still?: boolean;
  /** How many seconds they stand there, on a `still` shot. Unset = STAND_FOR, as every one was before v5.17. */
  secs?: number;
  /** Scout: only which way they shot is known, so tx, ty is where its mark is drawn, never a target. */
  way?: Way;
  /** Play's bots: how wide a fan this shot stands for, in degrees. Unset = a lane, right where it's drawn. */
  fan?: number;
}
/** Play's bots: how wide the way they usually face from a spot is after the break, from edge to edge, and a drawn fan's narrowest and widest. */
export const FAN = { usual: 50, least: 20, most: 110, step: 15 };
/** Which way someone shoots, as they face up the field: around their bunker's left or right, or straight. */
export type Way = 'L' | 'S' | 'R';

/**
 * How Play's bots do part of a run (Goldy, Jan 1: "let's be able to specify where to dive, and where to crawl"), from `at` along it (0 to 1).
 * A dive lands in a crawl, and a crawl lasts until a `run`, or the end. A slide always ends the run, so its `at` is 1. None = they run it all.
 */
export interface Mark {
  k: MarkKind;
  at: number;
}
export type MarkKind = (typeof MARKS)[number];
export const MARKS = ['slide', 'dive', 'crawl', 'run'] as const;

/** What one player does in one step: a drawn route, first point first (empty = they stay put), their shots, and how they go. */
export interface Move {
  path: Pt[];
  shots: Shot[];
  marks?: Mark[];
}

const { hypot, min, max, round } = Math;
export const gap = (p: Pt, q: Pt) => hypot(p[0] - q[0], p[1] - q[1]);

// ---- Routes ----
/** Feet run by each point of a route. */
export function feet(P: Pt[]): number[] {
  const c = [0];
  for (let i = 1; i < P.length; i++) c.push(c[i - 1] + gap(P[i], P[i - 1]));
  return c;
}
export const lengthOf = (P: Pt[]) => feet(P).at(-1)!;

/** The spot part of the way (0 to 1) along a route. `c` is its feet(), when it's already known. */
export function spot(P: Pt[], f: number, c = feet(P)): Pt {
  if (P.length < 2) return P[0];
  const d = c[c.length - 1] * f;
  let i = 1;
  while (i < P.length - 1 && c[i] < d) i++;
  const t = (d - c[i - 1]) / (c[i] - c[i - 1] || 1);
  return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t];
}

/** The part of a route from a to b. */
export function part(P: Pt[], a: number, b: number): Pt[] {
  const c = feet(P);
  const L = c[c.length - 1];
  return [spot(P, a, c), ...P.filter((_, i) => c[i] > a * L && c[i] < b * L), spot(P, b, c)];
}

/** How far along a route (0 to 1) its closest spot to p is. */
export function along(p: Pt, P: Pt[]): number {
  const c = feet(P);
  const L = c[c.length - 1];
  if (!L) return 0;
  let best = 0;
  let bd = Infinity;
  for (let i = 1; i < P.length; i++) {
    const [u, v] = [P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]];
    const t = max(0, min(1, ((p[0] - P[i - 1][0]) * u + (p[1] - P[i - 1][1]) * v) / (u * u + v * v || 1)));
    const d = hypot(P[i - 1][0] + u * t - p[0], P[i - 1][1] + v * t - p[1]);
    if (d < bd) {
      bd = d;
      best = (c[i - 1] + (c[i] - c[i - 1]) * t) / L;
    }
  }
  return best;
}

/** The same route with a point about every foot. */
export function even(P: Pt[]): Pt[] {
  const c = feet(P);
  const n = max(8, round(c[c.length - 1]));
  return Array.from({ length: n + 1 }, (_, i) => spot(P, i / n, c));
}

/** A drawn route without the finger's shakes: each spot averaged with those around it. The ends stay put. */
export function smooth(P: Pt[], scale: number, px = 14): Pt[] {
  const a = P[0];
  const z = P[P.length - 1];
  const c = feet(P);
  const L = c[c.length - 1];
  if (L < 1) return [a, z];
  const n = max(8, min(120, round(L)));
  const Q = Array.from({ length: n + 1 }, (_, i) => spot(P, i / n, c));
  const wide = max(2, px / scale) / (L / n);
  const R = Math.ceil(wide * 2.5);
  // Past an end, carry on through it, so the ends don't bend.
  const get = (i: number): Pt => {
    if (i < 0) return [2 * a[0] - Q[min(n, -i)][0], 2 * a[1] - Q[min(n, -i)][1]];
    if (i > n) return [2 * z[0] - Q[max(0, 2 * n - i)][0], 2 * z[1] - Q[max(0, 2 * n - i)][1]];
    return Q[i];
  };
  const w = Array.from({ length: R + 1 }, (_, k) => Math.exp((-k * k) / (2 * wide * wide)));
  return Q.map((_, i): Pt => {
    let [x, y, t] = [0, 0, 0];
    for (let k = -R; k <= R; k++) {
      const q = get(i + k);
      const g = w[Math.abs(k)];
      x += q[0] * g;
      y += q[1] * g;
      t += g;
    }
    return [x / t, y / t];
  });
}

/** A route with only the points it needs (nothing moves more than `off` feet), to the hundredth, for saving. */
export function slim(P: Pt[], off = 0.12): Pt[] {
  const keep = new Set([0, P.length - 1]);
  const todo: Array<[number, number]> = [[0, P.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop()!;
    const [u, v] = [P[j][0] - P[i][0], P[j][1] - P[i][1]];
    const L = u * u + v * v;
    let far = off;
    let at = -1;
    for (let k = i + 1; k < j; k++) {
      const t = L ? max(0, min(1, ((P[k][0] - P[i][0]) * u + (P[k][1] - P[i][1]) * v) / L)) : 0;
      const d = hypot(P[i][0] + u * t - P[k][0], P[i][1] + v * t - P[k][1]);
      if (d > far) {
        far = d;
        at = k;
      }
    }
    if (at > 0) {
      keep.add(at);
      todo.push([i, at], [at, j]);
    }
  }
  return P.filter((_, i) => keep.has(i)).map(([x, y]) => [round(x * 100) / 100, round(y * 100) / 100]);
}

/** A route that now begins somewhere else: the start moves there, the end stays, and the middle shares the change. */
export function startFrom(P: Pt[], from: Pt): Pt[] {
  const [dx, dy] = [from[0] - P[0][0], from[1] - P[0][1]];
  if (hypot(dx, dy) < 0.02) return P;
  const c = feet(P);
  const L = c[c.length - 1] || 1;
  return P.map(([x, y], i) => [x + dx * (1 - c[i] / L), y + dy * (1 - c[i] / L)]);
}

// ---- How they go ----
/** Whether they're crawling at `f` along the run, or were just before it. */
export const downAt = (marks: Mark[] = [], f: number, before = false) => marks.reduce((d, m) => (m.k === 'slide' || m.at > f || (before && m.at === f) ? d : m.k !== 'run'), false);

/** In order, with only the ones that change something: nobody dives lying down, runs when they're up, or slides in from a crawl. Unset when none are left. */
export function tidy(marks: Mark[] = []): { marks?: Mark[] } {
  let down = false;
  const out = marks.filter((m) => m.k !== 'slide').sort((p, q) => p.at - q.at).filter((m) => {
    const go = m.k !== 'run';
    if (go === down || m.at >= 1) return false;
    down = go;
    return true;
  });
  if (!down && marks.some((m) => m.k === 'slide')) out.push({ k: 'slide', at: 1 });
  return out.length ? { marks: out } : {};
}

/** About how many feet a dive takes them. */
export const DIVE = 9;
/** A button for how they go, tapped for the spot `f` along the run: the same one again takes it off. A slide is always at the end. */
export function putMark(m: Move, f: number, k: MarkKind): Move {
  const { marks = [], ...rest } = m;
  const here = marks.find((q) => (k === 'slide' ? q.k === k : q.k !== 'slide' && q.at === f));
  return { ...rest, ...tidy([...marks.filter((q) => q !== here), ...(here?.k === k ? [] : [{ k, at: k === 'slide' ? 1 : f }])]) };
}

/** Seconds a delay can last, in the order taps on Delay go through them. After the last, it's gone. */
export const DELAYS = [1.5, 2, 3, 1];
/** The delay at the spot `f` along the run. */
export const delayAt = (m: Move, f: number) => m.shots.find((s) => s.still && s.a === f);
/** Delay, tapped for that spot: they stop there and shoot, then go on. */
export function putDelay(m: Move, f: number, taken: Pt[] = []): Move {
  const was = delayAt(m, f);
  if (!was) {
    const [tx, ty] = firstTarget(spot(m.path, f), taken);
    return { ...m, shots: [...m.shots, { a: f, b: f, tx, ty, still: true, secs: DELAYS[0] }] };
  }
  const secs = DELAYS[DELAYS.indexOf(was.secs ?? 0) + 1];
  return { ...m, shots: secs ? m.shots.map((s) => (s === was ? { ...s, secs } : s)) : m.shots.filter((s) => s !== was) };
}

/** The same ones on a run that changed. Past the end, they're gone. */
const moved = (marks: Mark[] | undefined, at: (f: number) => number) => tidy(marks?.map((m) => (m.k === 'slide' ? m : { ...m, at: at(m.at) })));

/** The part of them on a to b of the run, as its own run. */
export function marksIn(marks: Mark[] | undefined, a: number, b: number): { marks?: Mark[] } {
  const on = (marks ?? []).filter((m) => (m.k === 'slide' ? b >= 1 : m.at >= a && m.at < b)).map((m) => (m.k === 'slide' ? m : { ...m, at: (m.at - a) / (b - a) }));
  return tidy([...(downAt(marks, a, true) && !on.some((m) => m.at === 0) ? [{ k: 'crawl' as const, at: 0 }] : []), ...on]);
}

// ---- Runs ----
/** Where a new shot aims until its dot is dragged: straight across the field, clear of the targets already there. */
export function firstTarget(from: Pt, taken: Pt[]): Pt {
  const x = max(5, min(FIELD_LENGTH - 5, FIELD_LENGTH - 2 * from[0] < 40 ? from[0] + 40 : FIELD_LENGTH - from[0]));
  let y = from[1];
  for (let n = 0; n < 14 && taken.some((o) => hypot(o[0] - x, o[1] - y) < 9); n++) y += y > 105 ? -99 : 9;
  return [x, y];
}

/** Where a shot is fired from: the middle of its stretch, or where they stand. */
export const shotFrom = (m: Move, s: Shot, start: Pt): Pt => (m.path.length ? spot(m.path, (s.a + s.b) / 2) : start);

/** Adds shots fired on the route: `took` is pairs of parts of it, as marks() gives them. */
function fire(m: Move, took: number[], reuse: Shot[], taken: Pt[]): Move {
  const shots = [...m.shots];
  for (let k = 0; k < took.length; k += 2) {
    const [a, b] = [took[k], took[k + 1]];
    const old = reuse[k / 2];
    const [tx, ty] = old ? [old.tx, old.ty] : firstTarget(spot(m.path, (a + b) / 2), [...taken, ...shots.map((q): Pt => [q.tx, q.ty])]);
    shots.push({ a, b, tx, ty, ...(old?.way && { way: old.way }) });
  }
  return { ...m, shots };
}

/** A whole new run, with nothing marked on it yet. A standing shot stays where they stood. Shots taken on it replace the old run's, and use its targets. */
export function newRun(m: Move, path: Pt[], took: number[] = [], taken: Pt[] = []): Move {
  const gone = took.length ? m.shots.filter((s) => !s.still) : [];
  return fire({ path, shots: m.shots.filter((s) => !gone.includes(s)) }, took, gone, taken);
}

/** Runs on from where the run ended. Shots already there keep their spots. */
export function runOn(m: Move, more: Pt[], took: number[] = [], taken: Pt[] = []): Move {
  if (!m.path.length) return newRun(m, more, took, taken);
  const A = lengthOf(m.path);
  const u = A / (A + lengthOf(more) || 1);
  return fire({ path: [...m.path, ...more.slice(1)], shots: m.shots.map((s) => ({ ...s, a: s.a * u, b: s.b * u })), ...moved(m.marks, (f) => f * u) }, took.map((f) => u + f * (1 - u)), [], taken);
}

/** Shoot, tapped: a shot from where they are now. */
export function shootHere(m: Move, start: Pt, taken: Pt[] = []): Move {
  const f = m.path.length ? 1 : 0;
  const [tx, ty] = firstTarget(f ? m.path[m.path.length - 1] : start, [...taken, ...m.shots.map((q): Pt => [q.tx, q.ty])]);
  return { ...m, shots: [...m.shots, { a: f, b: f, tx, ty, still: true }] };
}

/**
 * Part of the run drawn again, from the spot `f` along it. Finishing on the line changes only what's between; off it,
 * the drawn part is the new end. `drawn` is the finger's trail. Shots keep their spots.
 */
export function redraw(m: Move, f: number, drawn: Pt[], scale: number): Move {
  const P = m.path;
  const e = drawn[drawn.length - 1];
  const h = along(e, P);
  const atEnd = gap(e, P[P.length - 1]) < 22 / scale;
  const joins = atEnd || gap(e, spot(P, h)) < 14 / scale;
  const g = atEnd ? 1 : h;
  const line = smooth([spot(P, f), ...drawn.slice(1, -1), joins ? spot(P, g) : e], scale, 9);
  const a = joins ? min(f, g) : f;
  const b = joins ? max(f, g) : 1;
  const mid = joins && g < f ? line.reverse() : line;
  const path = [...(a > 0 ? part(P, 0, a).slice(0, -1) : []), ...mid, ...(b < 1 ? part(P, b, 1).slice(1) : [])];
  const L0 = lengthOf(P);
  const L = lengthOf(path) || 1;
  const [La, Lm] = [a * L0, lengthOf(mid)];
  const at = (x: number) => (x < a ? (x * L0) / L : x > b ? 1 - ((1 - x) * L0) / L : (La + Lm * (b > a ? (x - a) / (b - a) : 0)) / L);
  return { path, shots: m.shots.map((s) => ({ ...s, a: at(s.a), b: at(s.b) })), ...moved(m.marks, at) };
}

/** The player dragged from the end of their run. Follows the finger until it lifts. */
export interface Tail {
  path: Pt[];
  at: Pt;
  pts: Pt[];
  /** How much of the run is left, while the finger goes back along the line. */
  cut: number;
  /** Still tracing back along the line. Off from the start when they shot standing at the end, so that shot stays put. */
  back: boolean;
  plain: boolean;
  /** The furthest the finger got from the end, in pixels. */
  far: number;
}
export function tailOf(m: Move): Tail {
  const path = even(m.path);
  const at = path[path.length - 1];
  const plain = m.shots.some((s) => s.still && s.a === 1);
  return { path, at, pts: [at], cut: 1, back: !plain, plain, far: 0 };
}
export function dragTail(t: Tail, p: Pt, scale: number): void {
  t.at = p;
  t.far = max(t.far, gap(p, t.path[t.path.length - 1]) * scale);
  if (t.back) {
    const c = feet(t.path);
    let near = t.cut;
    let bd = Infinity;
    for (let k = 0; k <= 60; k++) {
      const f = min(1, max(0, t.cut - 0.15 + k * 0.005));
      const d = gap(spot(t.path, f, c), p);
      if (d < bd) {
        bd = d;
        near = f;
      }
    }
    if (bd * scale < 14) {
      t.cut = near;
      t.pts = [spot(t.path, near, c)];
      return;
    }
    t.back = false;
  }
  t.pts.push(p);
}
/** What that drag did: a little one moves the end, back along the line shortens the run, and anything else adds on. */
export function endTail(m: Move, t: Tail, press: Press[], scale: number, taken: Pt[] = []): { move: Move; did: 'end' | 'short' | 'on' } {
  const P = t.path;
  const c = feet(P);
  const L = c[c.length - 1] || 1;
  if ((1 - t.cut) * L * scale <= 12 && !t.plain && t.far <= 30 && !press.length) {
    const [dx, dy] = [t.at[0] - P[P.length - 1][0], t.at[1] - P[P.length - 1][1]];
    const R = min(L, max(14, 34 / scale));
    const path = P.map(([x, y], k): Pt => {
      const w = L - c[k] < R ? (1 + Math.cos((Math.PI * (L - c[k])) / R)) / 2 : 0;
      return [x + dx * w, y + dy * w];
    });
    const n = feet(path);
    // By point, so each shot stays on the same bit of the line.
    const at = (f: number) => {
      const d = f * L;
      let i = 1;
      while (i < c.length - 1 && c[i] < d) i++;
      return (n[i - 1] + ((n[i] - n[i - 1]) * (d - c[i - 1])) / (c[i] - c[i - 1] || 1)) / (n[n.length - 1] || 1);
    };
    return { move: { path, shots: m.shots.map((s) => ({ ...s, a: at(s.a), b: at(s.b) })), ...moved(m.marks, at) }, did: 'end' };
  }
  const kept = t.cut < 1 ? part(P, 0, max(0.02, t.cut)) : P;
  const La = lengthOf(kept) || 1;
  const cutTo = (f: number) => min(f * L, La) / La;
  const short: Move = { path: kept, shots: m.shots.map((s) => ({ ...s, a: cutTo(s.a), b: cutTo(s.b) })), ...moved(m.marks, cutTo) };
  if (t.back || t.pts.length < 2) return { move: short, did: 'short' };
  return { move: runOn(short, smooth(t.pts, scale), marks(t.pts, press), taken), did: 'on' };
}

/** Shoot pressed during a drag: the places in the finger's trail where it went down and up (up unset = still down). */
export interface Press {
  at: number;
  end?: number;
  down: number;
  up?: number;
  /** Scout: which way it was swiped. */
  way?: Way;
}
/** A press shorter than this is one point; longer is a stretch. */
export const TAP = 300;
/** Holding still this long on a player, or on a step's number, is a hold. */
export const HOLD = 500;
/** A finger on Shoot that moved less than this (pixels) tapped it. */
export const SWIPE = 10;
/** The parts of a drawn route shot on, in pairs. */
export function marks(pts: Pt[], press: Press[], now = performance.now()): number[] {
  const c = feet(pts);
  const L = c[c.length - 1] || 1;
  return press.flatMap((q) => {
    const a = min(1, (c[q.at] ?? L) / L);
    const b = q.end === undefined ? 1 : min(1, c[q.end] / L);
    return [a, (q.up ?? now) - q.down > TAP && b - a > 0.02 ? b : a];
  });
}

// ---- Dots ----
/** A dot to drag: a shot's target, its one point, or an end of its stretch. */
export interface Dot {
  n: number;
  k: 'to' | 'ab' | 'a' | 'b';
  at: Pt;
}
/** The picked player's dots. A stretch has one beside each end; a point sits on the route, or beside it near a player or the start's ring. */
export function dotsOf(m: Move, men: Pt[], scale: number): Dot[] {
  const out: Dot[] = [];
  const c = feet(m.path);
  const L = c[c.length - 1];
  m.shots.forEach((s, n) => {
    out.push({ n, k: 'to', at: [s.tx, s.ty] });
    if (!m.path.length) return;
    const beside = (f: number, px: number): Pt[] => {
      const p = spot(m.path, f, c);
      const [q, r] = [spot(m.path, max(0, f - 0.03), c), spot(m.path, min(1, f + 0.03), c)];
      const [u, v] = [r[0] - q[0], r[1] - q[1]];
      const d = (hypot(u, v) || 1) * (scale / px);
      return [[p[0] + v / d, p[1] - u / d], [p[0] - v / d, p[1] + u / d]];
    };
    /** The clearer side, on the field. */
    const side = (f: number, px: number): Pt => {
      const room = (p: Pt) => min(...[...men, ...out.map((o) => o.at)].map((x) => gap(x, p))) - (p[0] < 1 || p[1] < 1 || p[0] > FIELD_LENGTH - 1 || p[1] > FIELD_WIDTH - 1 ? 1000 : 0);
      const [l, r] = beside(f, px);
      return room(l) >= room(r) ? l : r;
    };
    if (s.a === s.b) {
      const p = spot(m.path, s.a, c);
      /** A delay's seconds are wider than a dot, so they go wherever is clearest around it, off the line too. */
      const around = (): Pt => {
        const line = even(m.path);
        const room = (q: Pt) => min(...men.map((x) => gap(x, q)), ...out.map((o) => gap(o.at, q)), 1.5 * min(...line.map((x) => gap(x, q)))) - (q[0] < 1 || q[1] < 1 || q[0] > FIELD_LENGTH - 1 || q[1] > FIELD_WIDTH - 1 ? 1000 : 0);
        return Array.from({ length: 16 }, (_, i): Pt => [p[0] + (34 / scale) * Math.cos((i * Math.PI) / 8), p[1] + (34 / scale) * Math.sin((i * Math.PI) / 8)]).sort((q, r) => room(r) - room(q))[0];
      };
      out.push({ n, k: 'ab', at: s.a * L * scale < 30 || men.some((q) => gap(q, p) * scale < 30) ? (s.secs ? around() : side(s.a, 26)) : p });
    } else {
      const [a, b] = [side(s.a, 24), side(s.b, 24)];
      out.push({ n, k: 'a', at: a }, { n, k: 'b', at: b });
    }
  });
  return out;
}
/** A dot dragged to p. */
export function dragDot(m: Move, d: Pick<Dot, 'n' | 'k'>, p: Pt): Move {
  const change = (s: Shot): Shot => {
    if (d.k === 'to') return { ...s, tx: p[0], ty: p[1] };
    const f = along(p, m.path);
    if (d.k === 'ab') return { ...s, a: f, b: f };
    return d.k === 'a' ? { ...s, a: min(f, s.b - 0.03) } : { ...s, b: max(f, s.a + 0.03) };
  };
  return { ...m, shots: m.shots.map((s, i) => (i === d.n ? change(s) : s)) };
}

/** The spot on the run under a tap, up to 14 pixels away: a mark, a delay, or the start when one is close, so it can be changed. `off` is how far, in pixels. */
export function spotAt(m: Move, p: Pt, scale: number): { f: number; off: number } | undefined {
  if (!m.path.length) return undefined;
  const f = along(p, m.path);
  const off = gap(spot(m.path, f), p) * scale;
  if (off > 14) return undefined;
  const L = lengthOf(m.path) * scale;
  const near = [0, ...(m.marks ?? []).filter((q) => q.k !== 'slide').map((q) => q.at), ...m.shots.filter((s) => s.still).map((s) => s.a)].sort((a, b) => Math.abs(a - f) - Math.abs(b - f))[0];
  // Saved to four places, so it's the same spot afterwards.
  return { f: Math.abs(near - f) * L < 18 ? near : round(f * 1e4) / 1e4, off };
}

/** The shot under a tap: one of its dots, its yellow part of the run, or the shot's own line, up to `reach` pixels away. `f` is where on the run, when it was tapped there. */
export function shotAt(m: Move, start: Pt, p: Pt, dots: Dot[], scale: number, reach: number): { n: number; at: Pt; f?: number } | undefined {
  let best: { n: number; at: Pt; f?: number } | undefined;
  let bd = Infinity;
  const see = (n: number, at: Pt, r: number, f?: number) => {
    const d = gap(at, p) * scale;
    if (d < r && d < bd) {
      bd = d;
      best = { n, at, ...(f !== undefined && { f }) };
    }
  };
  for (const d of dots) see(d.n, d.at, 22, d.k === 'to' || !m.path.length ? undefined : d.k === 'b' ? m.shots[d.n].b : m.shots[d.n].a);
  if (best) return best;
  if (m.path.length) m.shots.forEach((s, n) => { const f = max(s.a, min(s.b, along(p, m.path))); see(n, spot(m.path, f), 12, f); });
  if (best) return best;
  m.shots.forEach((s, n) => {
    const l: Pt[] = [shotFrom(m, s, start), [s.tx, s.ty]];
    see(n, spot(l, along(p, l)), reach);
  });
  return best;
}
