// Whole lines (V1, Goldy's pick, Dec 29): a team's fives from earlier in the game, to put on with one tap when a point
// ends. They're only ever offered. Nobody goes on without a tap, so nobody is logged in a point they didn't play.
import { PENALTY_PULLED, type Match, type Point, type TeamKey } from './types.ts';
import { MAX_ON_FIELD, isUnknown } from './unknown.ts';

/** How many earlier fives show for a team, so both teams fit on an iPhone. */
const SHOWN = 2;

export interface Fives {
  /** The five that were just on. Missing when that wasn't five. */
  now?: string[];
  /** Other fives from this game, newest first. */
  before: string[][];
}

/** The next point's players for each team, once picked. */
export type Next = Partial<Record<TeamKey, string[]>>;

/** The next point with just the lines that were tapped. A team without one is empty, for the scout to pick. */
export const withLines = (p: Point, next: Next): Point => ({ ...p, lineupA: [...(next.A ?? [])], lineupB: [...(next.B ?? [])] });

/** How many a team starts the next point without, for penalties that carry over. */
export const startsShort = (p: Point, k: TeamKey): number =>
  p.events.filter((e) => e.kind === 'penalty' && e.team === k && e.text === 'carry').reduce((n, e) => n + PENALTY_PULLED[e.level ?? 'minor'], 0);

const lineup = (p: Point, k: TeamKey) => (k === 'A' ? p.lineupA : p.lineupB);
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** What to offer team k when point i ends. An earlier five counts only when all five are known, and on the roster. */
export function nextFives(m: Match, i: number, k: TeamKey, roster: string[]): Fives {
  const last = m.points[i];
  if (!last || startsShort(last, k)) return { before: [] };
  const on = lineup(last, k);
  const before: string[][] = [];
  for (let n = i - 1; n >= 0 && before.length < SHOWN; n--) {
    const five = lineup(m.points[n], k);
    if (!m.points[n].started || five.length !== MAX_ON_FIELD || five.some((x) => isUnknown(x) || !roster.includes(x))) continue;
    if (!same(five, on) && !before.some((b) => same(b, five))) before.push([...five]);
  }
  return { ...(on.length === MAX_ON_FIELD && { now: [...on] }), before };
}
