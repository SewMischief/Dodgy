// Lining up scouts' copies of one game point by point, so a copy that missed a point leaves a gap instead of shifting
// every later one.
// - Points with a time of day (v3.94) are the same one when they were played at the same time. A phone whose clock is
//   wrong is first slid to where its points fit.
// - The rest go by what was logged: the order, who won, the scoreboard, and the breakouts. Points that say too little
//   line up by their place, when both copies have as many, in all or between two that do match.
// Copies must already be turned so their team A is the same team.
import type { Point } from './types';
import { isUnknown } from './unknown.ts';

type P = Pick<Point, 'winner' | 'start'> & Partial<Pick<Point, 'began' | 'ended' | 'sideA' | 'events' | 'started' | 'done'>>;

/** Two Starts this close (ms) are the same point, however short it was. */
const SAME_START = 30_000;
/** A point lasts at most this long (ms): its result can be tapped hours after it ended. */
export const LONGEST = 300_000;
/** How much of a copy has to fit the others' times before they're trusted. */
const FITS = 0.6;

/** The score at the start of each point: the scoreboard's when it was set, else counted from earlier points. */
export function startScores(points: P[]): Array<[number, number]> {
  let a = 0, b = 0;
  return points.map((p) => {
    if (p.start) [a, b] = p.start;
    const s: [number, number] = [a, b];
    if (p.winner === 'A') a++;
    else if (p.winner === 'B') b++;
    return s;
  });
}

/** The point waiting after the last result, with nothing in it yet. */
const blank = (p: P) => !p.started && !p.done && !p.winner && !!p.events && !p.events.length;

/** Each player's breakout spot, from their own team's end. */
function breakouts(p: P): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  for (const e of p.events ?? []) {
    // "I don't know" is someone else in each scout's log.
    if (e.kind !== 'move' || e.phase !== 0 || isUnknown(e.player)) continue;
    const right = (p.sideA === 'right') === (e.team === 'A');
    out.set(`${e.team}:${e.player}`, [right ? 150 - e.x : e.x, e.y]);
  }
  return out;
}

interface Read {
  p: P;
  score: [number, number];
  runs: Map<string, [number, number]>;
}
const read = (points: P[]): Read[] => {
  const scores = startScores(points);
  return points.map((p, i) => ({ p, score: scores[i], runs: breakouts(p) }));
};

/** How much two points look like the same one: over 0 = more like it than not. */
function alike(a: Read, b: Read): number {
  let s = 0;
  if (a.p.winner && b.p.winner) s += a.p.winner === b.p.winner ? 1 : -3;
  const same = a.score[0] === b.score[0] && a.score[1] === b.score[1];
  // A counted score drifts once a point was missed, so only one set from the scoreboard can rule a match out.
  s += same ? 0.5 : a.p.start && b.p.start ? -3 : 0;
  for (const [k, x] of a.runs) {
    const y = b.runs.get(k);
    if (y) s += Math.hypot(x[0] - y[0], x[1] - y[1]) < 6 ? 1.5 : -1;
  }
  return s;
}

const average = (slot: Read[], q: Read) => slot.reduce((s, x) => s + alike(x, q), 0) / slot.length;

/**
 * With as many points in each, they go by place, as anyone would read them: a winner is easily marked wrong, or missed.
 * Only breakouts seen by both can say otherwise, when more points have different ones than the same.
 */
function byPlace(a: Read[][], b: Read[]): boolean {
  if (a.length !== b.length) return false;
  let same = 0;
  a.forEach((slot, i) => {
    let s = 0;
    for (const x of slot) for (const [k, p] of x.runs) if (b[i].runs.has(k)) s += Math.hypot(p[0] - b[i].runs.get(k)![0], p[1] - b[i].runs.get(k)![1]) < 6 ? 1 : -1;
    same += Math.sign(s);
  });
  return same >= 0;
}

/** Pairs [i, j] in order, with the best total. What's left between two pairs goes by place when the numbers agree. */
function inOrder(a: Read[][], b: Read[]): Array<[number, number]> {
  if (byPlace(a, b)) return a.map((_, i) => [i, i]);
  const [n, m] = [a.length, b.length];
  const like = a.map((slot) => b.map((q) => average(slot, q)));
  const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) best[i][j] = Math.max(best[i - 1][j], best[i][j - 1], best[i - 1][j - 1] + like[i - 1][j - 1]);
  const pairs: Array<[number, number]> = [];
  for (let i = n, j = m; i && j; ) {
    if (like[i - 1][j - 1] > 0 && best[i][j] === best[i - 1][j - 1] + like[i - 1][j - 1]) pairs.unshift([--i, --j]);
    else if (best[i][j] === best[i - 1][j]) i--;
    else j--;
  }
  const out: Array<[number, number]> = [];
  let [i0, j0] = [0, 0];
  for (const [i, j] of [...pairs, [n, m] as [number, number]]) {
    if (i - i0 === j - j0) for (let k = 0; k < i - i0; k++) out.push([i0 + k, j0 + k]);
    if (i < n) out.push([i, j]);
    [i0, j0] = [i + 1, j + 1];
  }
  return out;
}

export interface LinedUp {
  /** The combined game's points, in order. Each holds, for every copy, the index of its matching point, or -1. */
  slots: number[][];
  /** What to add to each copy's times of day to put them on the first timed copy's clock. Undefined = no telling. */
  off: Array<number | undefined>;
}

export function lineUp(copies: Array<{ points: P[] }>): LinedUp {
  interface Slot { at: number[]; s?: number; e?: number }
  const lists = copies.map((c) => c.points.map((p, i) => ({ p, i })).filter(({ p }) => !blank(p)));
  const reads = copies.map((c) => read(c.points));
  const off: Array<number | undefined> = copies.map(() => undefined);
  const timed = lists.map((l) => l.filter(({ p }) => typeof p.began === 'number'));
  // The copy with the most times leads, then the fullest.
  const order = copies.map((_, k) => k).sort((a, b) => timed[b].length - timed[a].length || lists[b].length - lists[a].length || a - b);
  let slots: Slot[] = [];
  const add = (k: number, i: number, s?: number, e?: number): Slot => ({ at: copies.map((_, c) => (c === k ? i : -1)), s, e });

  const readsIn = (q: Slot) => q.at.flatMap((i, c) => (i < 0 ? [] : [reads[c][i]]));
  const likeness = (q: Slot, r: Read) => average(readsIn(q), r);
  /** Puts a copy's timed points in, if its clock can be trusted, or put right. */
  const byTime = (k: number) => {
    const mine = timed[k];
    const spans = mine.map(({ p }, i) => {
      const s = p.began!;
      return [s, Math.max(s + 1000, Math.min(p.ended ?? Infinity, mine[i + 1]?.p.began ?? Infinity, s + LONGEST))] as const;
    });
    const same = (s: number, e: number, q: Slot) => {
      if (q.s === undefined || q.e === undefined) return 0;
      const over = Math.max(0, Math.min(e, q.e) - Math.max(s, q.s)) / Math.min(e - s, q.e - q.s);
      return over > 0.5 || Math.abs(s - q.s) < SAME_START ? 1 + over : 0;
    };
    const pairs = (o: number) => spans.flatMap(([s, e], n) => slots.filter((q) => same(s + o, e + o, q)).slice(0, 1).map((q) => [n, q] as const));
    const fits = (n: number) => n >= FITS * Math.min(spans.length, slots.length);
    let o = 0;
    if (slots.length && !fits(pairs(0).length)) {
      // One point can be slid onto any other, so it takes more than two to know how far off a clock is. Points come at
      // much the same pace, so it could be off by one too: what was logged in them says which.
      if (spans.length < 3 || slots.length < 3) return;
      let top = 0;
      for (const [s] of spans)
        for (const { s: at } of slots) {
          const hit = pairs(at! - s);
          if (!fits(hit.length)) continue;
          const v = hit.reduce((n, [i, q]) => n + 1 + likeness(q, reads[k][mine[i].i]), 0);
          if (v > top) [top, o] = [v, at! - s];
        }
      if (!top) return;
    }
    off[k] = o;
    mine.forEach(({ i }, n) => {
      const [s, e] = [spans[n][0] + o, spans[n][1] + o];
      const hit = slots.map((q) => ({ q, v: q.at[k] < 0 ? same(s, e, q) : 0 })).sort((x, y) => y.v - x.v)[0];
      if (hit?.v) hit.q.at[k] = i;
      else slots.push(add(k, i, s, e));
    });
    slots.sort((x, y) => x.s! - y.s!);
  };
  /** Puts in the rest of a copy's points by what was logged, each stretch between the ones already in. */
  const byLooks = (k: number) => {
    const next: Slot[] = [];
    const rest = lists[k].map(({ i }) => i);
    const fill = (free: Slot[], mine: number[]) => {
      const pairs = inOrder(free.map(readsIn), mine.map((i) => reads[k][i]));
      let [i0, j0] = [0, 0];
      for (const [i, j] of [...pairs, [free.length, mine.length]]) {
        next.push(...free.slice(i0, i), ...mine.slice(j0, j).map((at) => add(k, at)));
        if (i < free.length) next.push({ ...free[i], at: free[i].at.map((v, c) => (c === k ? mine[j] : v)) });
        [i0, j0] = [i + 1, j + 1];
      }
    };
    let free: Slot[] = [];
    for (const q of slots) {
      if (q.at[k] < 0) {
        free.push(q);
        continue;
      }
      const n = rest.indexOf(q.at[k]);
      fill(free, n < 0 ? [] : rest.splice(0, n + 1).slice(0, -1));
      next.push(q);
      free = [];
    }
    fill(free, rest);
    slots = next;
  };
  for (const k of order) if (timed[k].length) byTime(k);
  for (const k of order) byLooks(k);

  // The points waiting at the end are one and the same.
  const waiting = copies.map((c) => c.points.findIndex(blank));
  const all = slots.map((q) => q.at);
  if (waiting.some((i) => i >= 0)) all.push(waiting);
  return { slots: all, off };
}

/** Only which points go together. */
export const pointSlots = (copies: Array<{ points: P[] }>): number[][] => lineUp(copies).slots;
