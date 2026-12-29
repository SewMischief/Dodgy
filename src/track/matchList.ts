// The phone's match list (Goldy's pick Scout-C, Dec 17): the next scheduled game on top, then only the matches
// still being scouted on this device, split by day. Scouted matches (Game over tapped) stay on the iPad list and
// in Stats; nothing is deleted. Pure helpers; TournamentScreen draws them.
import type { Game, Tournament } from './types.ts';
import type { MatchSummary } from './store.ts';
import { byWhen, gone, matchKey } from './keys.ts';
import { gameLabel, ownLog } from './liveGame.ts';
import { gameParts } from './sameGame.ts';

/** Copies of the same match from different staff, one group each, newest first. `mine` is this device's copy. */
export interface MatchGroup {
  mine: MatchSummary;
  copies: MatchSummary[];
}

export function groupCopies(matches: MatchSummary[]): MatchGroup[] {
  // Newest first, wherever a joined log came in the list.
  const at = new Map(matches.map((m, i) => [m, i]));
  const games = gameParts(matches).map((parts) => parts.flat().sort((a, b) => at.get(a)! - at.get(b)!));
  return games.sort((a, b) => at.get(a[0])! - at.get(b[0])!).map((copies) => ({ mine: copies.find((c) => !c.imported && !c.endedAt) ?? copies.find((c) => !c.imported) ?? copies[0], copies }));
}

/** Still being scouted: Game over hasn't been tapped on this device's log. With none here, on nobody's. */
export const inProgress = (g: MatchGroup): boolean => (g.mine.imported ? !g.copies.some((c) => c.endedAt) : !g.mine.endedAt);

/** The key a scheduled game's match gets, so every staff copy of it lines up. Our team is A (blue) when we play. */
export function scheduledMatch(tour: Tournament, g: Game): { teamA: string; teamB: string; label: string; key: string } {
  const ours = tour.teams.find((t) => t.ours)?.id;
  const [teamA, teamB] = g.b === ours ? [g.b, g.a] : [g.a, g.b];
  const label = gameLabel(g);
  return { teamA, teamB, label, key: matchKey(tour.id, teamA, teamB, label) };
}

/** Games still to play, in order. One nobody scored is left out once its time is past (`start`: the event's first day). */
function toPlay(tour: Tournament, start?: string, now = Date.now()): Game[] {
  const games = tour.games ?? [];
  const past = gone(games, start, now);
  return games.filter((g) => g.upcoming && !past(g)).sort(byWhen(games));
}

/** The first game still to play that has no match on this device yet. */
export function upNext(tour: Tournament, matches: MatchSummary[], start?: string, now?: number): Game | undefined {
  return toPlay(tour, start, now)
    .find((g) => !matches.some((m) => m.key === scheduledMatch(tour, g).key) && !ownLog(matches, tour, g));
}

/** "Today", "Yesterday", or a short date, for the day a match was started. */
export function dayLabel(at: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const diff = Math.round((day(now) - day(at)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return new Date(at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Groups split by the day they were started, newest day first, keeping the given order inside each day. */
export function byDay(groups: MatchGroup[], now: number): Array<{ day: string; groups: MatchGroup[] }> {
  const out: Array<{ day: string; groups: MatchGroup[] }> = [];
  for (const g of groups) {
    const day = dayLabel(g.mine.createdAt, now);
    const last = out[out.length - 1];
    if (last?.day === day) last.groups.push(g);
    else out.push({ day, groups: [g] });
  }
  return out;
}

/**
 * Teams in the next scheduled games (Teams tab on phones, Goldy's pick Scout-G): the first `games` unplayed games (2 by default, so the list fits a phone)
 * in schedule order, each team once, with when its next game is.
 */
export function playingNext(tour: Tournament, start?: string, now?: number, games = 2): Array<{ teamId: string; when: string }> {
  const out: Array<{ teamId: string; when: string }> = [];
  for (const g of toPlay(tour, start, now).slice(0, games)) {
    const when = [g.day, g.time].filter(Boolean).join(' ');
    for (const id of [g.a, g.b]) if (!out.some((x) => x.teamId === id)) out.push({ teamId: id, when });
  }
  return out;
}

/**
 * The event the phone's Scout list leads with (Goldy's pick Scout-M): the one Home leads with when it has a tournament,
 * else the newest main-division one, else the newest of all.
 */
export function nowTour(tours: Tournament[], leadId: string | undefined, main: (t: Tournament) => boolean): Tournament | undefined {
  const lead = tours.find((t) => t.id === leadId);
  if (lead) return lead;
  const newest = (l: Tournament[]) => [...l].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return newest(tours.filter(main)) ?? newest(tours);
}

/**
 * Scout covers one tournament at a time (Goldy, Dec 17): the one on now and its event's other divisions. Everything
 * else is old and lives in the Archive. Those of events that are over (`done`) are on only as the lead, picked on purpose.
 */
export function splitScout(tours: Tournament[], leadId: string | undefined, main: (t: Tournament) => boolean, done: string[] = []) {
  const eventOf = (t: Tournament) => t.event ?? t.name;
  const over = new Set(tours.filter((t) => done.includes(t.id)).map(eventOf));
  const now = nowTour(tours.filter((t) => t.id === leadId || !over.has(eventOf(t))), leadId, main);
  const current = now ? tours.filter((t) => eventOf(t) === eventOf(now)) : [];
  return { now, current, old: tours.filter((t) => !current.includes(t)) };
}
