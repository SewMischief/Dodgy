// One schedule on several devices. A time moved on one comes over with its file, and the results typed in on the other stay.
import { norm } from '../lib/names.ts';
import type { Game, Tournament } from './types.ts';

type Schedule = Pick<Tournament, 'games' | 'brackets' | 'scheduleAt'>;

/** What was planned, without how it went: a score typed in is no change to the schedule. */
const planned = (games: Game[] = []) => JSON.stringify(games.map((g) => [g.a, g.b, g.round, g.day ?? '', g.time ?? '', g.field ?? '']));

/** For whoever changes a schedule by hand: notes when. Never for one that only came with Dodgy or in a file. */
export function stampSchedule<T extends Schedule>(was: Schedule | undefined, now: T, at: number): T {
  return planned(was?.games) === planned(now.games) ? now : { ...now, scheduleAt: at };
}

const teams = (g: Game) => [g.a, g.b].sort().join();
/** Best first: how to tell it's the same game when some of it was changed. */
const SAME: Array<(a: Game, b: Game) => boolean> = [
  (a, b) => norm(a.round) === norm(b.round) && a.day === b.day && a.time === b.time,
  (a, b) => norm(a.round) === norm(b.round) && a.day === b.day,
  (a, b) => norm(a.round) === norm(b.round),
  (a, b) => a.day === b.day && a.time === b.time,
];
/** Which of theirs each of mine is, only where one fits. */
function sameGames(mine: Game[], theirs: Game[]): Map<Game, Game> {
  const out = new Map<Game, Game>();
  for (const same of SAME) {
    const [left, free] = [mine.filter((g) => !out.has(g)), theirs.filter((g) => ![...out.values()].includes(g))];
    const fits = (g: Game, list: Game[]) => list.filter((x) => teams(x) === teams(g) && same(x, g));
    for (const g of left) {
      const [one, ...more] = fits(g, free);
      if (one && !more.length && fits(one, left).length === 1) out.set(g, one);
    }
  }
  return out;
}
/** `to` with how `from` went, whichever way round its teams are. */
const result = (to: Game, from: Game): Game => {
  const [sa, sb] = to.a === from.a ? [from.sa, from.sb] : [from.sb, from.sa];
  const { upcoming: _, ...rest } = to;
  return { ...rest, sa, sb };
};

/**
 * One thing on two devices. `known`: was it this when the two last had the same? What only one of them changed since is
 * the change that counts. Changed on both, mine stays, and `kept` says so.
 */
export function pick(mine: string | undefined, theirs: string | undefined, known: (v: string) => boolean): { theirs: boolean; kept: boolean } {
  if (!theirs || theirs === mine) return { theirs: false, kept: false };
  if (!mine) return { theirs: true, kept: false };
  if (known(theirs)) return { theirs: false, kept: false };
  return known(mine) ? { theirs: true, kept: false } : { theirs: false, kept: true };
}

const plan = (g: Game) => [teams(g), norm(g.round), g.day, g.time, g.field].map((x) => x ?? '').join('|');
/** How it went, the same whichever way round its teams are. */
const score = (g: Game) => (g.upcoming ? undefined : [teams(g), norm(g.round), ...(g.a < g.b ? [g.sa, g.sb] : [g.sb, g.sa])].join('|'));
/** A schedule as short texts, to know later what was changed since. */
export const gamesSaid = (games: Game[] = []): string[] => games.flatMap((g) => (g.upcoming ? [plan(g)] : [plan(g), score(g)!]));

const brackets = (mine: Schedule, theirs: Schedule) => (mine.brackets?.length ? mine.brackets : theirs.brackets);

/** A scout's log only fills in a schedule I don't have at all, and results that are missing. */
export function fillSchedule(mine: Schedule, theirs: Schedule): Schedule {
  if (!mine.games?.length) return { games: theirs.games, brackets: brackets(mine, theirs), scheduleAt: theirs.scheduleAt };
  const same = sameGames(mine.games, theirs.games ?? []);
  return { games: mine.games.map((g) => (g.upcoming && same.has(g) && !same.get(g)!.upcoming ? result(g, same.get(g)!) : g)), brackets: brackets(mine, theirs), scheduleAt: mine.scheduleAt };
}

/**
 * Their schedule and mine as one, when a whole event was sent. `known`: see `pick`. A schedule nobody ever changed by hand
 * gives way too. None of my games is dropped. `kept`: my games that stay different from theirs. `gone`: ones they took off.
 */
export function mixSchedules(mine: Schedule, theirs: Schedule, known: (v: string) => boolean): { next: Schedule; kept: number; gone: number } {
  if (!mine.games?.length || !theirs.games?.length) return { next: fillSchedule(mine, theirs), kept: 0, gone: 0 };
  const same = sameGames(mine.games, theirs.games);
  const [mineOld, theirsOld] = [!mine.scheduleAt, !theirs.scheduleAt].map((old, i, all) => old && !all[1 - i]);
  let kept = 0;
  let gone = 0;
  const games = mine.games.map((g) => {
    const t = same.get(g);
    if (!t) {
      if (known(plan(g))) gone++;
      return g;
    }
    const when = pick(plan(g), plan(t), (v) => known(v) || (mineOld && v === plan(g)) || (theirsOld && v === plan(t)));
    const went = pick(score(g), score(t), known);
    if (when.kept || went.kept) kept++;
    const to = when.theirs ? t : g;
    const from = went.theirs ? t : g;
    return to === from ? to : from.upcoming ? { ...to, sa: from.sa, sb: from.sb, upcoming: true } : result(to, from);
  });
  // One the two had before that isn't here any more was taken off here.
  const mineToo = new Set(same.values());
  const next = [...games, ...theirs.games.filter((t) => !mineToo.has(t) && !known(plan(t)))];
  return { next: { games: next, brackets: brackets(mine, theirs), scheduleAt: Math.max(mine.scheduleAt ?? 0, theirs.scheduleAt ?? 0) || undefined }, kept, gone };
}
