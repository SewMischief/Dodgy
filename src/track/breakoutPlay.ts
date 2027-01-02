import type { Breakout, BreakoutStep } from './types';
import { DIVE, type Move, type Pt, type Shot, feet, gap, slim, spot, startFrom, tidy } from './runs.ts';
import { startSpot } from './startSpot.ts';

// A saved breakout's steps: what each player does in one, how a change to one is saved, and how Play runs them.
// Everyone runs at the same pace. A moment lasts as long as its longest run (and the shots they stand still for);
// with `own`, nobody waits for the others.

/** Feet per second everyone runs at. A guess for planning, never a claim about a real player. */
export const PACE = 20;
/** And crawls at, as in Play. */
export const CRAWL = 7.2;
/** Average feet per second of a ball on its way (they leave at about 290 and slow down). */
const BALL = 210;
const BALLS_PER_SEC = 8;
/** Seconds of standing and shooting: in breakouts from before v3.87, and now. */
const SHOOT_FOR = 1.4;
export const STAND_FOR = 0.8;
/** Seconds this standing shot takes. */
export const standFor = (s: Shot) => s.secs ?? STAND_FOR;
/** Seconds a single point on the run shoots for. */
const POINT_FOR = 0.3;
/** Seconds Play holds the end when nobody waits for the others, so the last balls land. */
const REST = 0.7;

export type Step = BreakoutStep & {
  /** Plan's drawn route: like `path`, but where the player starts from too. Only for playing, never saved. */
  via?: number[];
};
export type Played = Omit<Breakout, 'slots'> & {
  slots: Array<{ label: string; steps: Step[] }>;
  /** Scout: where each slot starts (both teams). Unset = a breakout's five spots on the left. */
  starts?: Pt[];
};

export const stepAt = (b: Played, slot: number, beat: number) => b.slots[slot].steps.find((s) => s.beat === beat);
export const lastBeat = (b: Played, slot: number) => Math.max(1, ...b.slots[slot].steps.map((s) => s.beat));
/** Whether nobody waits for the others. A breakout with nothing in it yet starts that way. */
export const onTheirOwn = (b: Played) => b.own ?? !b.slots.some((s) => s.steps.length);

/** Where a slot stands once `beat` is over (its start spot before any move). */
export function spotAfter(b: Played, slot: number, beat: number): Pt {
  let at: Step | undefined;
  for (const s of b.slots[slot].steps) if (s.beat <= beat && (!at || s.beat > at.beat)) at = s;
  // Plan's runs start where they were drawn.
  const first = b.slots[slot].steps[0];
  if (!at && first?.via) return [first.via[0], first.via[1]];
  return at ? [at.x, at.y] : (b.starts?.[slot] ?? startSpot('left', slot, 5));
}

const pairs = (flat: number[]): Pt[] => Array.from({ length: flat.length >> 1 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);

/** An aim that nobody said was a shot: it may be just looking. */
export const looking = (s: Step | undefined): s is Step & { tx: number; ty: number } => !!s && s.tx !== undefined && s.ty !== undefined && !s.fire && !s.burst;

/** A step's shots. Ones from before v3.87 are read from its aim line, but only if it was marked as shooting. */
function shotsOf(s: Step | undefined): Shot[] {
  if (s?.shots) return s.shots;
  if (!s || s.tx === undefined || s.ty === undefined || !(s.fire || s.burst)) return [];
  const at = { tx: s.tx, ty: s.ty };
  const out: Shot[] = [];
  const burst = s.burst ?? (s.shooting ? [0, 1] : []);
  for (let i = 0; i + 1 < burst.length; i += 2) out.push({ a: burst[i], b: burst[i + 1], ...at });
  if (s.fire) out.push({ a: 1, b: 1, ...at, still: true });
  return out;
}

/**
 * A step's drawn route. Before v3.87, dragging a player moved only their spot, so a route that ends anywhere else is
 * out of date.
 */
export const routeOf = (s: BreakoutStep): number[] | undefined => (s.path && gap([s.path[s.path.length - 2], s.path[s.path.length - 1]], [s.x, s.y]) < 0.05 ? s.path : undefined);

/** What a slot does in one moment: the route from where they stood, and the shots. */
export function moveOf(b: Played, slot: number, beat: number): Move {
  const s = stepAt(b, slot, beat);
  const from = spotAfter(b, slot, beat - 1);
  const to = spotAfter(b, slot, beat);
  const drawn = s?.via ?? (s && routeOf(s));
  const path = drawn && drawn.length > 3 ? startFrom(pairs(drawn), from) : gap(from, to) > 0.01 ? [from, to] : [];
  const shots = shotsOf(s);
  // An older step has one aim, so standing still it's one shot, however it was marked.
  return { path, shots: path.length ? shots : (s?.shots ? shots : shots.slice(-1)).map((q) => ({ ...q, a: 0, b: 0, still: true })), ...(path.length && s?.marks && { marks: s.marks }) };
}

/**
 * Saves what a slot does in one moment. An aim that may be just looking stays as it was, unless `look` is false.
 * If they now end somewhere else, their next step starts there.
 */
export function withMove(b: Played, slot: number, beat: number, m: Move, look = true): Played {
  const was = stepAt(b, slot, beat);
  let from = spotAfter(b, slot, beat);
  const start = spotAfter(b, slot, beat - 1);
  const path = slim(m.path.length ? m.path : [start]);
  const [x, y] = m.path.length ? path[path.length - 1] : start;
  const step: Step = {
    beat,
    x,
    y,
    ...(path.length > 1 && { path: path.flat() }),
    ...(m.shots.length && { shots: m.shots.map((s) => ({ ...s, a: +s.a.toFixed(4), b: +s.b.toFixed(4), tx: +s.tx.toFixed(2), ty: +s.ty.toFixed(2) })) }),
    ...(path.length > 1 && tidy(m.marks?.map((q) => ({ ...q, at: +q.at.toFixed(4) })))),
    ...(look && looking(was) && { tx: was.tx, ty: was.ty }),
    ...(look && was?.shooting && !was.fire && !was.burst && path.length > 1 && { shooting: true }),
  };
  const steps = b.slots[slot].steps.filter((s) => s.beat !== beat);
  if (path.length > 1 || step.shots || step.tx !== undefined) steps.push(step);
  steps.sort((p, q) => p.beat - q.beat);
  // Someone who only stood there to shoot next moves along with them; a run starts from the new spot, and still ends
  // where it did.
  for (const [i, s] of steps.entries()) {
    if (s.beat <= beat) continue;
    const next = routeOf(s);
    if (next) steps[i] = { ...s, path: startFrom(pairs(next), [x, y]).flatMap((p) => p.map((n) => Math.round(n * 100) / 100)) };
    if (next || gap([s.x, s.y], from) > 0.01) break;
    from = [s.x, s.y];
    steps[i] = { ...s, x, y };
  }
  return { ...b, slots: b.slots.map((s, i) => (i === slot ? { ...s, steps } : s)) };
}

/** Plan's breakout as one moment: each runner takes their whole drawn route in one go. */
export function asOneRun(b: Breakout): Played {
  return {
    ...b,
    slots: b.slots.map((s) => {
      const steps = [...s.steps].sort((p, q) => p.beat - q.beat);
      const end = steps[steps.length - 1];
      return { ...s, steps: end ? [{ beat: 1, x: end.x, y: end.y, via: steps.flatMap((p) => [p.x, p.y]) }] : [] };
    }),
  };
}

// ---- Play ----
/** One slot's part of a moment, ready to play. */
interface Act {
  move: Move;
  feet: number[];
  /** Seconds of running, and of everything. */
  run: number;
  /** Where the pace changes: how far along the run (0 to 1), and the seconds of running there. */
  pace: Array<[number, number]>;
  lasts: number;
  stills: Shot[];
  step?: Step;
}
function act(b: Played, slot: number, beat: number): Act {
  const step = stepAt(b, slot, beat);
  const move = moveOf(b, slot, beat);
  const c = move.path.length ? feet(move.path) : [0];
  const long = c[c.length - 1];
  const pace: Act['pace'] = [[0, 0]];
  let fps = PACE;
  const go = (f: number, next = fps) => {
    const [g, sec] = pace[pace.length - 1];
    if (f > g) pace.push([f, sec + ((f - g) * long) / fps]);
    fps = next;
  };
  // A dive goes at a run until it lands. Marks are in order, and a run can come before that.
  move.marks?.forEach((m, i, all) => m.k !== 'slide' && go(Math.min(m.k === 'dive' ? m.at + DIVE / long : m.at, all[i + 1]?.at ?? 1), m.k === 'run' ? PACE : CRAWL));
  go(1);
  const run = long ? pace[pace.length - 1][1] : 0;
  const stills = step?.shots ? move.shots.filter((s) => s.still).sort((p, q) => p.a - q.a) : [];
  return { move, feet: c, run, pace, lasts: run + stills.reduce((n, s) => n + standFor(s), 0) + (step?.fire ? SHOOT_FOR : 0), stills, step };
}
/** On the line through these points, in order, the second number where the first is `x`. */
function through(P: Array<[number, number]>, x: number): number {
  let i = 1;
  while (i < P.length - 1 && P[i][0] < x) i++;
  const [[a, b], [c, d]] = [P[i - 1], P[i]];
  return b + ((d - b) * (x - a)) / (c - a || 1);
}
/** Seconds of running to get that far along, and how far that many seconds gets them. */
const secsTo = (p: Act, f: number) => (p.run ? through(p.pace, f) : 0);
const farAt = (p: Act, sec: number) => (p.run ? Math.min(1, through(p.pace.map(([f, s]) => [s, f]), sec)) : 1);
/** How far along the run they are `sec` seconds in, and the standing shot they're taking, if any. */
function clock(p: Act, sec: number): { f: number; still?: Shot } {
  let f = 0;
  let t = Math.max(0, sec);
  for (const s of p.stills) {
    const go = Math.max(0, secsTo(p, s.a) - secsTo(p, f));
    if (t < go) break;
    t -= go;
    f = Math.max(f, s.a);
    if (t < standFor(s)) return { f, still: s };
    t -= standFor(s);
  }
  return { f: farAt(p, secsTo(p, f) + t) };
}
const standAt = (b: Played, slot: number, beat: number, p: Act, f: number): Pt => (p.move.path.length ? spot(p.move.path, f, p.feet) : spotAfter(b, slot, beat));

/** Seconds each moment lasts, first moment first, when everyone waits for each one. */
export function momentLengths(b: Played): number[] {
  const n = Math.max(...b.slots.map((_, i) => lastBeat(b, i)));
  return Array.from({ length: n }, (_, k) => Math.max(0.6, ...b.slots.map((_, i) => act(b, i, k + 1).lasts)));
}

/** Seconds a slot's step takes to play. */
export const stepLasts = (b: Played, slot: number, beat: number) => act(b, slot, beat).lasts;

/** Everyone's spot `sec` seconds into moment `beat`. */
export function poseAt(b: Played, slot: number, beat: number, sec: number): Pt {
  const p = act(b, slot, beat);
  return standAt(b, slot, beat, p, clock(p, sec).f);
}

/**
 * Balls in the air `sec` seconds into moment `beat`: [tail x, y, front x, y]. Only for shots someone
 * drew: an aim line on its own may be just looking, so it never shows paint. Nobody shoots after `until`.
 */
export function ballsAt(b: Played, slot: number, beat: number, sec: number, until = Infinity): Array<[number, number, number, number]> {
  const p = act(b, slot, beat);
  const { step, move, run } = p;
  if (!move.shots.length) return [];
  /** The shots being fired at t. */
  const firing = (t: number): { f: number; shots: Shot[] } => {
    const { f, still } = clock(p, t);
    if (!step?.shots) {
      const [on, there] = [move.shots.filter((s) => !s.still), move.shots.filter((s) => s.still)];
      return { f, shots: t >= run ? there : on.filter((s) => f >= s.a && f <= s.b) };
    }
    if (still) return { f, shots: [still] };
    if (t >= p.lasts) return { f, shots: [] };
    // One point on the run shoots for a moment, all of it before they get there.
    const now = secsTo(p, f);
    const from = (s: Shot) => Math.min(secsTo(p, s.a), run - POINT_FOR);
    return { f, shots: move.shots.filter((s) => !s.still && (s.a < s.b ? f >= s.a && f <= s.b : now >= from(s) && now <= from(s) + POINT_FOR)) };
  };
  const out: Array<[number, number, number, number]> = [];
  for (let k = Math.max(0, Math.ceil((sec - 1) * BALLS_PER_SEC)); k / BALLS_PER_SEC <= Math.min(sec, until); k++) {
    const left = k / BALLS_PER_SEC;
    const { f, shots } = firing(left);
    if (!shots.length) continue;
    const [x, y] = standAt(b, slot, beat, p, f);
    for (const s of shots) {
      const [dx, dy] = [s.tx - x, s.ty - y];
      const d = Math.hypot(dx, dy);
      const go = (sec - left) * BALL;
      if (!d || go > d) continue;
      const at = (n: number): Pt => [x + (dx * n) / d, y + (dy * n) / d];
      out.push([...at(Math.max(0, go - 4)), ...at(go)]);
    }
  }
  return out;
}

/** The whole breakout laid out in time. */
export interface Timeline {
  total: number;
  /** Where a slot is in its steps `t` seconds in. */
  at: (slot: number, t: number) => { beat: number; sec: number };
  /** Their balls in the air then. */
  balls: (slot: number, t: number) => Array<[number, number, number, number]>;
  /** The numbered buttons: how long each step or moment lasts, for one slot, or for everyone (null). */
  parts: (slot: number | null) => number[];
}
export function timeline(b: Played): Timeline {
  /** Walks to t: which part, and how far into it. The last one runs on. */
  const walk = (lens: number[], t: number) => {
    let k = 0;
    while (k < lens.length - 1 && t >= lens[k]) t -= lens[k++];
    return { k, sec: t };
  };
  if (!onTheirOwn(b)) {
    const lens = momentLengths(b);
    const at = (_: number, t: number) => {
      const { k, sec } = walk(lens, t);
      return { beat: k + 1, sec: Math.min(sec, lens[k]) };
    };
    return {
      total: lens.reduce((n, l) => n + l, 0),
      at,
      balls: (slot, t) => {
        const { beat, sec } = at(slot, t);
        return ballsAt(b, slot, beat, sec);
      },
      parts: () => lens,
    };
  }
  // A step nobody filled in takes no time.
  const lens = b.slots.map((_, i) => Array.from({ length: lastBeat(b, i) }, (_, k) => act(b, i, k + 1).lasts));
  const total = Math.max(...lens.map((l) => l.reduce((n, x) => n + x, 0))) + REST;
  const at = (slot: number, t: number) => {
    const { k, sec } = walk(lens[slot], t);
    return { beat: k + 1, sec };
  };
  return {
    total,
    at,
    balls: (slot, t) => {
      const { beat, sec } = at(slot, t);
      // Balls from the step before are still on their way.
      const out = ballsAt(b, slot, beat, sec, lens[slot][beat - 1]);
      let late = sec;
      for (let k = beat - 1; k > 0 && late < 1; k--) {
        late += lens[slot][k - 1];
        out.push(...ballsAt(b, slot, k, late, lens[slot][k - 1]));
      }
      return out;
    },
    parts: (slot) => (slot === null ? [total] : lens[slot]),
  };
}
