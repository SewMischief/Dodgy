// Live (Plan B step 3): the next game opens in one tap with both teams filled in, and a practice game lets anyone
// try tracking without touching real data. Pure helpers here; the screens save what they return.
import { matchKey } from './keys.ts';
import type { Game, Match, Player, Team, Tournament } from './types';

/** The practice game's tournament id. Lists, stats, the Library, and Close out skip it (see track/store.ts). */
export const PRACTICE_ID = 'practice';

/** What staff call a scheduled game, so every staff copy of it lines up: "Prelim 3 · Sat · 1:40 PM". */
export function gameLabel(g: Game): string {
  return [g.round, g.day, g.time].filter(Boolean).join(' · ');
}

export interface GameMatch {
  teamA: string;
  teamB: string;
  label: string;
}

/** Our team is A (blue), the opponent B, named after the scheduled game. Undefined when the game isn't ours. */
export function gameMatch(tour: Tournament, g: Game): GameMatch | undefined {
  const ours = tour.teams.find((t) => t.ours)?.id;
  if (!ours || (g.a !== ours && g.b !== ours)) return undefined;
  return { teamA: ours, teamB: g.a === ours ? g.b : g.a, label: gameLabel(g) };
}

/** This device's own copy of the game, if it was started already (an imported staff copy doesn't count). */
export function ownCopy<T extends { key: string; imported?: boolean; createdAt: number }>(list: T[], key: string): T | undefined {
  return list.filter((m) => m.key === key && !m.imported).sort((a, b) => b.createdAt - a.createdAt)[0];
}

/**
 * This device's own log of a scheduled game. When the game's time was changed after the log was started, the log still has
 * the old one: it's found by the teams, the round, and the day, as long as no other game could be meant.
 */
export function ownLog<T extends { key: string; imported?: boolean; createdAt: number }>(list: T[], tour: Tournament, g: Game): T | undefined {
  const keyOf = (x: Game) => matchKey(tour.id, x.a, x.b, gameLabel(x));
  const untimed = (x: Game) => matchKey(tour.id, x.a, x.b, gameLabel({ ...x, time: undefined }));
  const have = ownCopy(list, keyOf(g));
  const games = tour.games ?? [];
  if (have || games.filter((x) => untimed(x) === untimed(g)).length !== 1) return have;
  const old = (key: string) => key.startsWith(untimed(g)) && /^( · )?\d{1,2}:\d\d/.test(key.slice(untimed(g).length));
  return list.filter((m) => !m.imported && old(m.key)).sort((a, b) => b.createdAt - a.createdAt)[0];
}

/** Game over was tapped on this device's log of it, though its score may not be in the schedule yet. */
export const scoutedOut = <T extends { key: string; imported?: boolean; createdAt: number; endedAt?: number }>(list: T[], tour: Tournament, g: Game): boolean =>
  !!ownLog(list, tour, g)?.endedAt;

const PRETEND: Array<[string, string]> = [['1', 'Snake'], ['2', 'Dorito'], ['3', 'Center'], ['4', 'Back'], ['5', 'Insert']];

/**
 * The practice tournament: a copy of our roster (copied, so practice can't change it) against a pretend team.
 * Its division is "Practice", so nothing that reads Pro tournaments picks it up.
 */
export function practiceTour(ours: Team | undefined, now: number): Tournament {
  const them: Player[] = PRETEND.map(([n, name]) => ({ id: 'pp' + n, number: n, name: 'Practice ' + name }));
  const us: Team = ours
    ? { id: 'pu', name: ours.name, ours: true, players: ours.players.map((p) => ({ ...p })) }
    : { id: 'pu', name: 'Us', ours: true, players: PRETEND.map(([n, name]) => ({ id: 'pu' + n, number: String(10 + Number(n)), name })) };
  return {
    id: PRACTICE_ID,
    name: 'Practice game',
    division: 'Practice',
    teams: [us, { id: 'pt', name: 'Practice team', players: them }],
    createdAt: now,
    updatedAt: now,
  };
}

/** A fresh practice match (no points yet: the caller adds the first one). */
export function practiceMatch(tour: Tournament, id: string, now: number): Match {
  return {
    id,
    key: `${PRACTICE_ID}:${id}`,
    tournamentId: PRACTICE_ID,
    teamA: tour.teams[0].id,
    teamB: tour.teams[1].id,
    pitA: 'left',
    points: [],
    timeoutsA: 0,
    timeoutsB: 0,
    watching: 'both',
    label: 'Practice',
    createdAt: now,
    updatedAt: now,
  };
}
