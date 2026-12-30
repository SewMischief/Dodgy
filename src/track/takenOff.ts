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
 * before. A screen opened earlier doesn't know who was taken off since, and a log can bring more of them (io.ts), so both
 * what was saved and what comes with `now` count. Where they differ, it's what was saved.
 */
export function keepPast(was: Tournament | undefined, now: Tournament, games: Scouted[]): Team[] | undefined {
  const scouted = new Set(games.flatMap((g) => (g.tournamentId === now.id ? [g.teamA, g.teamB] : [])));
  const all = [...(now.past ?? []), ...(was?.past ?? []), ...(was?.teams ?? []).filter((t) => scouted.has(t.id))];
  const past = [...new Set(all.map((t) => t.id))].flatMap((id) => {
    const of = all.filter((t) => t.id === id);
    const on = now.teams.find((t) => t.id === id);
    const everyone = of.flatMap((t) => t.players ?? []);
    const off = everyone.filter((p, i) => filledIn(p) && ![...(on?.players ?? []), ...everyone.slice(i + 1)].some((x) => x.id === p.id));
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

/** Whole teams taken off, not the ones still on it with a player taken off. */
export const offTeams = (t: Tournament): Team[] => (t.past ?? []).filter((x) => !t.teams.some((y) => y.id === x.id));

/** Whoever was taken off since but is in these games. */
export function offIn(t: Tournament, games: Match[]): Team[] {
  const mine = games.filter((m) => m.tournamentId === t.id);
  const named = new Set(mine.flatMap(inGame));
  const players = (t.past ?? []).filter((x) => t.teams.some((y) => y.id === x.id)).map((x) => ({ ...x, players: x.players.filter((p) => named.has(p.id)) }));
  return [...players.filter((x) => x.players.length), ...offTeams(t).filter((x) => mine.some((m) => [m.teamA, m.teamB].includes(x.id)))];
}

/** Whoever was taken off (`past`) put back in, a player marked `off`. Only to show: saved or sent, they'd be on its lists again. */
export function putBack({ past = [], ...t }: Tournament): Tournament {
  const teams = t.teams.map((x) => {
    const off = past.find((y) => y.id === x.id)?.players.filter((p) => !x.players.some((q) => q.id === p.id)) ?? [];
    return off.length ? { ...x, players: [...x.players, ...off.map((p): Player => ({ ...p, off: true }))] } : x;
  });
  return { ...t, teams: [...teams, ...offTeams({ ...t, past })] };
}

/** A tournament with those who are in these games put back in, so nobody in them is a "?". */
export const withNames = (t: Tournament, games: Match[]): Tournament => (t.past ? putBack({ ...t, past: offIn(t, games) }) : t);

/** A team by its id, also one taken off since. */
export const teamIn = (t: Tournament, id: string): Team | undefined => t.teams.find((x) => x.id === id) ?? t.past?.find((x) => x.id === id);
