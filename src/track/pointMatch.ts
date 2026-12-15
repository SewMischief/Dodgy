// Lining up staff copies of one game point by point (Plan B step 7). Each point is matched by the score at its
// start, which everyone can see on the scoreboard, not by its place in the list: a copy that missed a point then
// leaves a gap instead of shifting every later point. Two points that start at the same score (one that ended with
// no score) fall back to their order within that score. Copies with the same number of points line up as they are.
import type { Point } from './types';

type P = Pick<Point, 'winner' | 'start'>;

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

/**
 * The combined game's points, in order. Each slot holds, for every copy, the index of its matching point, or -1
 * where that copy doesn't have it. Copies must already be turned so their team A is the same team.
 */
export function pointSlots(copies: Array<{ points: P[] }>): number[][] {
  // Copies with the same number of points missed none: they line up as they are, so one copy that forgot to mark
  // a point's winner can't throw the scores off.
  const n = copies[0]?.points.length ?? 0;
  if (copies.every((c) => c.points.length === n)) return Array.from({ length: n }, (_, i) => copies.map(() => i));
  const keys = copies.map((c) => {
    const seen = new Map<string, number>();
    return startScores(c.points).map(([a, b]) => {
      const score = `${a}-${b}`;
      const k = seen.get(score) ?? 0;
      seen.set(score, k + 1);
      return { score, k, total: a + b, key: `${score}#${k}` };
    });
  });
  const order = new Map<string, { total: number; rank: number; k: number }>();
  const rank = new Map<string, number>();
  for (const list of keys)
    for (const x of list) {
      if (!rank.has(x.score)) rank.set(x.score, rank.size);
      if (!order.has(x.key)) order.set(x.key, { total: x.total, rank: rank.get(x.score)!, k: x.k });
    }
  const slots = [...order.entries()].sort(([, a], [, b]) => a.total - b.total || a.rank - b.rank || a.k - b.k).map(([key]) => key);
  return slots.map((key) => keys.map((list) => list.findIndex((x) => x.key === key)));
}
