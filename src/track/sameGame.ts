// Which logs are of the same game. Scouts' logs share a key when the game has the same name on every device. A game
// whose time was changed on one device, or that each scout typed in their own way, has two:
// - Played at the same time by the same two teams: it's one game, so they're joined.
// - Nothing to say so: someone is asked, once. What they say wins, can be taken back, and goes along when a log is sent.
// A log itself is never changed. Pure, so it's tested on its own.
import { LONGEST } from './pointMatch.ts';
import type { Match, Point } from './types';

/** When a point was played, by the scout's own device. */
export type Span = [from: number, to: number];
export interface Log {
  id: string;
  key: string;
  tournamentId: string;
  teamA: string;
  teamB: string;
  createdAt: number;
  staff?: string;
  imported?: boolean;
  dayOnly?: boolean;
  spans?: Span[];
  same?: Match['same'];
}

/** Starts this close (ms) are the same point, however short it was. */
const START = 30_000;
/** A point with no end is taken to last this long (ms). */
const LASTS = 60_000;

/** Never past the next point's start, or longer than a point can be: a result tapped late says nothing about when it ended. */
export const spansOf = (points: Point[]): Span[] => {
  const at = points.filter((p) => p.began !== undefined);
  return at.map((p, i) => {
    const s = p.began!;
    return [s, Math.max(s + 1000, Math.min(p.ended ?? s + LASTS, at[i + 1]?.began ?? Infinity, s + LONGEST))];
  });
};
const asLog = ({ points, ...m }: Match): Log => ({ ...m, spans: spansOf(points) });
const teams = (m: Log) => [m.tournamentId, ...[m.teamA, m.teamB].sort()].join(':');

const meet = (a: Span, b: Span) => Math.abs(a[0] - b[0]) < START || Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > Math.min(a[1] - a[0], b[1] - b[0]) / 2;
/** Whether two logs were made while the same points were being played. Undefined = the times say nothing. */
export function together(a: Span[] = [], b: Span[] = []): boolean | undefined {
  if (!a.length || !b.length) return undefined;
  const [from, to] = [Math.max(a[0][0], b[0][0]) - START, Math.min(a.at(-1)![1], b.at(-1)![1]) + START];
  const inside = (l: Span[]) => l.filter((s) => s[0] < to && s[1] > from);
  const [x, y] = [inside(a), inside(b)];
  if (!x.length || !y.length) return false;
  const both = x.filter((s) => y.some((q) => meet(s, q))).length;
  return both * 2 > Math.min(x.length, y.length) || undefined;
}

/** What someone last said about two games, if anyone did. */
function said(a: Log[], b: Log[]): boolean | undefined {
  const all = a.flatMap((x) => b.flatMap((y) => [x.same?.[y.id], y.same?.[x.id]])).filter((s) => !!s);
  return all.length ? all.reduce((p, q) => (q.at > p.at ? q : p)).yes : undefined;
}
const played = (a: Log[], b: Log[]) => a.some((x) => b.some((y) => together(x.spans, y.spans)));

/** Every game: the logs with one name, then the ones joined by what was said, then by when they were played. */
export function gameParts<T extends Log>(list: T[]): T[][][] {
  const byName = new Map<string, T[]>();
  for (const m of list) byName.set(m.key, [...(byName.get(m.key) ?? []), m]);
  const byTeams = new Map<string, T[][][]>();
  for (const part of byName.values()) byTeams.set(teams(part[0]), [...(byTeams.get(teams(part[0])) ?? []), [part]]);
  for (const games of byTeams.values())
    for (const one of [(a: Log[], b: Log[]) => said(a, b), played])
      for (let i = 0; i < games.length; i++)
        for (let j = i + 1; j < games.length; j++) {
          const pairs = games[i].flatMap((a) => games[j].map((b) => [a, b] as const));
          // What was said to be apart stays apart, also when a third log would join them.
          if (!pairs.some(([a, b]) => one(a, b)) || pairs.some(([a, b]) => said(a, b) === false)) continue;
          games[i] = [...games[i], ...games[j]];
          games.splice(j, 1);
          j = i;
        }
  return [...byTeams.values()].flat();
}
/** With the times each log's points were played. */
export const matchParts = (list: Match[]): Match[][][] => {
  const of = new Map(list.map((m) => [m.id, m]));
  return gameParts(list.map(asLog)).map((game) => game.map((part) => part.map((m) => of.get(m.id)!)));
};

/**
 * Two games that may be one: the same two teams, logged by different scouts, and nothing says which it is. Two games on
 * the schedule are two games, and so are two that were played at different times.
 */
export function mayBeSame(a: Match[], b: Match[], scheduled: (key: string) => boolean): boolean {
  const [x, y] = [a.map(asLog), b.map(asLog)];
  if (teams(x[0]) !== teams(y[0]) || said(x, y) !== undefined || [...x, ...y].some((m) => m.dayOnly)) return false;
  if (x.some((m) => y.some((n) => (m.staff ?? '') === (n.staff ?? '') && !!m.imported === !!n.imported))) return false;
  if (x.some((m) => scheduled(m.key)) && y.some((m) => scheduled(m.key))) return false;
  return !x.some((m) => y.some((n) => together(m.spans, n.spans) === false));
}

/** What to save when two games are said to be one, or not: only that is added, to a log of this device's own. */
export function say(a: Match[], b: Match[], yes: boolean, at: number): Match {
  const own = [...a, ...b].find((m) => !m.imported) ?? a[0];
  const others = a.includes(own) ? b : a;
  return { ...own, same: { ...own.same, ...Object.fromEntries(others.map((m) => [m.id, { yes, at }])) } };
}
