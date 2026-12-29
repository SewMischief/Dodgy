// Brings a trip from the team's app into an event here (Goldy, Dec 28): its name, place, and dates, and the teams going.
//
// What it adds gets its id from the trip's, so it's the same on every device. Scouts' games and watchers' copies of them go
// by those ids (track/keys.ts).
import { nameWithYear, norm } from '../lib/names';
import { newId } from '../lib/store';
import { teamFromName, withTeams } from '../library/roster';
import { loadTeams } from '../library/store';
import { listMatches, loadTournaments, saveTournament } from '../track/store';
import type { LibraryTeam } from '../library/types';
import type { Team, Tournament } from '../track/types';
import { blankEvent, ensureTournament, loadAllEvents, loadEvent, saveEvent, saveEventInfo } from './store';
import { hasTeam, infoOf, mix, nameHere, tripInfo, type TeamTrip } from './teamTrip';
import type { DodgyEvent, TripInfo } from './types';

/** The teams, by name, that stay in a tournament here even after they drop out: ours, and any with a game, a bracket, or scouting. */
async function staysHere(tour: Tournament): Promise<(name: string) => boolean> {
  const used = new Set([
    ...(await listMatches()).filter((m) => m.tournamentId === tour.id).flatMap((m) => [m.teamA, m.teamB]),
    ...(tour.games ?? []).flatMap((g) => [g.a, g.b]),
    ...(tour.brackets ?? []).flatMap((b) => b.teamIds),
  ]);
  return hasTeam(tour.teams.filter((t) => t.ours || used.has(t.id)).map((t) => t.name));
}

/**
 * An event exactly as it was made from its trip, with nothing anyone did in it. Everything that isn't known here counts as
 * something someone did, so whatever an event or a tournament has later is safe too.
 */
export async function neverUsed(e: DodgyEvent): Promise<boolean> {
  const { id: _i, createdAt: _c, updatedAt: _u, name, place, start, end, teamTrip, tournamentId, ...rest } = e;
  const was = teamTrip?.was;
  if (!was || JSON.stringify(rest) !== JSON.stringify({ status: 'setup', layoutIds: [], checklist: [] })) return false;
  if (name !== nameWithYear(was.name, was.start) || (place ?? '') !== was.place || (start ?? '') !== was.start || (end ?? '') !== was.end) return false;
  const [tour, library] = [(await loadTournaments()).find((t) => t.id === tournamentId), await loadTeams()];
  if (!tour) return !tournamentId;
  const { id: _t, createdAt: _tc, updatedAt: _tu, teams, ...more } = tour;
  const asMade: Partial<Tournament> = { name, event: name, division: 'Pro X-Ball' };
  if (JSON.stringify(more) !== JSON.stringify(asMade)) return false;
  return !(await listMatches()).some((m) => m.tournamentId === tour.id) && teams.map((t) => t.name).join('\n') === was.teams.join('\n') && teams.every((t) => untouched(t, library));
}

/** An event's teams, and which of them it keeps even if its trip drops them. */
export async function teamsHere(e: DodgyEvent): Promise<{ teams: Team[]; stays: (name: string) => boolean }> {
  const tour = (await loadTournaments()).find((t) => t.id === e.tournamentId);
  return tour ? { teams: tour.teams, stays: await staysHere(tour) } : { teams: [], stays: () => false };
}

/** A team exactly as its trip and the Library brought it, so leaving loses nothing anyone did here. */
const untouched = (t: Team, library: LibraryTeam[]) => JSON.stringify({ ...t, id: '' }) === JSON.stringify({ ...teamFromName(t.name, library), id: '' });

/**
 * The same tournament with the teams going: new ones bring their Library rosters, and the ones that dropped out leave. When
 * nobody was asked first, one that someone changed here stays.
 */
async function withGoing(tour: Tournament, going: string[], tripId: string, asked: boolean): Promise<Tournament> {
  if (!going.length) return tour;
  const [goes, here, stays] = [hasTeam(going), hasTeam(tour.teams.map((t) => t.name)), await staysHere(tour)];
  const library = await loadTeams();
  const kept = tour.teams.filter((t) => !t.name.trim() || goes(t.name) || stays(t.name) || !(asked || untouched(t, library)));
  const add = going.filter((n) => !here(n));
  if (!add.length) return kept.length === tour.teams.length ? tour : { ...tour, teams: kept };
  const used = new Set(tour.teams.map((t) => t.id));
  const idFor = (name: string) => {
    const id = `${tripId}-${norm(name).replace(/[^a-z0-9]/g, '')}`;
    return used.has(id) ? newId() : (used.add(id), id);
  };
  return withTeams({ ...tour, teams: kept }, add.map((n) => ({ ...teamFromName(n, library), id: idFor(n) })));
}

/**
 * Brings an event and its trip together: `info` is what both have now (`mix` in teamTrip.ts), and `trip` is the trip as
 * the team has it. `asked`: someone saw what changes, and tapped. Returns the event as saved.
 */
export async function intoEvent(id: string, info: TripInfo, trip: TeamTrip, asked = true): Promise<DodgyEvent | undefined> {
  const found = await loadEvent(id);
  if (!found) return undefined;
  const e = info.teams.length ? await ensureTournament(found, `trip-${trip.id}`) : found;
  const name = nameHere(e, info);
  const details = { name, place: info.place || undefined, start: info.start || undefined, end: info.end || undefined };
  const tour = (await loadTournaments()).find((t) => t.id === e.tournamentId);
  let teams = tour?.teams ?? [];
  if (tour) {
    const next = await withGoing(tour, info.teams, trip.id, asked);
    teams = next.teams;
    const rename = (s?: string) => (s === e.name ? name : s);
    if (next !== tour || (name !== e.name && (tour.name === e.name || tour.event === e.name))) await saveTournament({ ...next, name: rename(tour.name)!, event: rename(tour.event), updatedAt: Date.now() });
  }
  // Only the teams it really has now: one that never got in would look taken off here next time, and one that couldn't be
  // sent would look taken off the trip. The ones that stay though the trip dropped them count, so they aren't sent back.
  const [there, both] = [hasTeam(trip.teams), hasTeam(info.teams)];
  const teamTrip = { id: trip.id, version: trip.version, was: { ...infoOf(trip), teams: tripInfo(e, teams).teams.filter((t) => there(t) || !both(t)) } };
  const next: DodgyEvent = { ...((await loadEvent(id)) ?? e), ...details, teamTrip };
  // Its details are copied to its layouts too, so only when there's something new.
  if ((Object.keys(details) as Array<keyof typeof details>).some((k) => (e[k] || undefined) !== details[k])) return saveEventInfo(next);
  await saveEvent(next);
  return next;
}

/**
 * A new event made from one of the team's trips. `e` is what it starts from: a template's to-do list, or what was typed. If an
 * event here became this trip in the meantime (sent, or added in another tab), it's that one, as it is.
 */
export async function eventFromTrip(trip: TeamTrip, e: DodgyEvent = blankEvent()): Promise<DodgyEvent> {
  const here = (await loadAllEvents()).find((x) => x.teamTrip?.id === trip.id);
  if (here) return here;
  const made = { ...e, name: nameWithYear(trip.name, trip.start) };
  await saveEvent(made);
  return (await intoEvent(e.id, mix(tripInfo(made, []), trip).info, trip)) ?? made;
}
