// Taking a team, a player, or a whole tournament off. A scouted game knows them only by their ids, so who they were stays
// with the tournament (Tournament.past), out of every list, and shows only in the games that name them.
import type { Match, Player, Team, Tournament } from './types.ts';

type Scouted = Pick<Match, 'tournamentId' | 'teamA' | 'teamB'>;
const plays = (id: string) => (g: { a: string; b: string }) => g.a === id || g.b === id;

/** A tournament without one of its teams: its place in the brackets and its games on the schedule go too. */
export const withoutTeam = (t: Tournament, id: string): Tournament => ({
  ...t,
  teams: t.teams.filter((x) => x.id !== id),
  brackets: t.brackets?.map((b) => ({ ...b, teamIds: b.teamIds.filter((x) => x !== id) })),
  games: t.games?.filter((g) => !plays(id)(g)),
});

/** What's asked before that: what goes with it, and what stays. */
export function askTeam(t: Tournament, team: Team, matches: Scouted[]): string {
  const games = (t.games ?? []).filter(plays(team.id));
  const n = games.length;
  return [
    `Remove ${team.name.trim() ? `“${team.name.trim()}”` : 'this team'} and its roster from ${t.name}?`,
    n > 0 && `Its ${n > 1 ? `${n} games` : 'game'} on the schedule ${n > 1 ? 'go' : 'goes'} too${games.some((g) => !g.upcoming) ? ', scores and all' : ''}.`,
    matches.some((m) => m.tournamentId === t.id && [m.teamA, m.teamB].includes(team.id)) && 'Its scouted games stay in Stats.',
  ].filter(Boolean).join(' ');
}

/** What's asked before a player goes. */
export const askPlayer = (from: Team) => `They come off ${from.name.trim() ? `the ${from.name.trim()}` : 'this'} roster in this tournament. Their notes stay saved.`;

/** Who they were, and nothing else about them. */
const player = ({ id, pid, number, name, display }: Player): Player => ({ id, ...(pid && { pid }), number, name, ...(display && { display }) });
const team = ({ id, lib, name, ours }: Team, players: Player[]): Team => ({ id, ...(lib && { lib }), name, ...(ours && { ours }), players: players.map(player) });
const filledIn = (p: Player) => [p.number, p.name].some((x) => x?.trim());

/**
 * Everyone taken off a tournament since it was last saved (`was`) that a scouted game may still name, and those from
 * before. What was saved counts over what comes with `now`: a screen opened earlier doesn't know who was taken off since.
 */
export function keepPast(was: Tournament | undefined, now: Tournament, games: Scouted[]): Team[] | undefined {
  const scouted = new Set(games.flatMap((g) => (g.tournamentId === now.id ? [g.teamA, g.teamB] : [])));
  const all = [...((was ?? now).past ?? []), ...(was?.teams ?? []).filter((t) => scouted.has(t.id))];
  const past = [...new Set(all.map((t) => t.id))].flatMap((id) => {
    const of = all.filter((t) => t.id === id);
    const on = now.teams.find((t) => t.id === id);
    const off = of.flatMap((t) => t.players ?? []).filter((p) => filledIn(p) && !on?.players.some((x) => x.id === p.id));
    return on && !off.length ? [] : [team(on ?? of[of.length - 1], off)];
  });
  return past.length ? past : undefined;
}

/** What stays of a deleted tournament: nothing, unless games in it were scouted. */
export function leftOf(t: Tournament, games: Scouted[]): Tournament[] {
  const { id, name, event, division, layoutId, createdAt, updatedAt } = t;
  const past = games.some((g) => g.tournamentId === id) && keepPast(t, { ...t, teams: [] }, games);
  return past ? [{ id, name, event, division, layoutId, teams: [], past, gone: true, createdAt, updatedAt }] : [];
}

const inGame = (m: Match) => m.points.flatMap((p) => [...p.lineupA, ...p.lineupB, ...p.events.flatMap((e) => [e.player, e.by?.player, ...(e.pulled ?? [])])]);

/** A tournament with whoever was taken off since but is in these games, so nobody in them is a "?". To show or send, never to save. */
export function withNames(t: Tournament, games: Match[]): Tournament {
  const { past, ...rest } = t;
  if (!past) return t;
  const mine = games.filter((m) => m.tournamentId === t.id);
  const named = new Set(mine.flatMap(inGame));
  const teams = t.teams.map((x) => {
    const off = past.find((y) => y.id === x.id)?.players.filter((p) => named.has(p.id)) ?? [];
    return off.length ? { ...x, players: [...x.players, ...off] } : x;
  });
  const off = past.filter((x) => !t.teams.some((y) => y.id === x.id) && mine.some((m) => [m.teamA, m.teamB].includes(x.id)));
  return { ...rest, teams: [...teams, ...off] };
}

/** A team by its id, also one taken off since. */
export const teamIn = (t: Tournament, id: string): Team | undefined => t.teams.find((x) => x.id === id) ?? t.past?.find((x) => x.id === id);
