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
 * Their schedule and mine as one. The one changed last says which games there are, and when and where. A result I have
 * stays, whatever theirs says, and a game with one is never dropped. A result only they have is added.
 */
export function mixSchedules(mine: Schedule, theirs: Schedule): Schedule {
  if (!mine.games?.length) return { games: theirs.games, brackets: mine.brackets?.length ? mine.brackets : theirs.brackets, scheduleAt: theirs.scheduleAt };
  if (!theirs.games?.length) return { games: mine.games, brackets: mine.brackets?.length ? mine.brackets : theirs.brackets, scheduleAt: mine.scheduleAt };
  const same = sameGames(mine.games, theirs.games);
  if ((theirs.scheduleAt ?? 0) <= (mine.scheduleAt ?? 0)) {
    return { ...mine, games: mine.games.map((g) => (g.upcoming && same.has(g) && !same.get(g)!.upcoming ? result(g, same.get(g)!) : g)), brackets: mine.brackets?.length ? mine.brackets : theirs.brackets };
  }
  const back = new Map([...same].map(([m, t]) => [t, m]));
  return {
    games: [...theirs.games.map((g) => (back.has(g) && !back.get(g)!.upcoming ? result(g, back.get(g)!) : g)), ...mine.games.filter((g) => !g.upcoming && !same.has(g))],
    brackets: theirs.brackets?.length ? theirs.brackets : mine.brackets,
    scheduleAt: theirs.scheduleAt,
  };
}
