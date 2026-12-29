// Teams going into a tournament from the Library, or from just a name (a trip in the team's app has only names).
import { norm } from '../lib/names';
import { newId } from '../lib/store';
import type { Team, Tournament } from '../track/types';
import type { LibraryTeam } from './types';

export const MAX_TEAMS = 128;
const isOurs = (name: string) => /seattle uprising/i.test(name);

/** A Library team as a fresh tournament team (its own copy of the roster, like a pasted one). */
export function fromLibrary(t: LibraryTeam): Team {
  // Linked by permanent ID (Plan B step 4): the team to its Library team, each player to their Library player.
  return { id: newId(), lib: t.id, name: t.name, ours: !!t.ours || isOurs(t.name), players: t.players.map((p) => ({ ...p, pid: p.pid ?? p.id })), home: t.home, coaches: t.coaches, staff: t.staff };
}

/** The Library's teams with this name. Two divisions can each have one. */
export const teamsNamed = (name: string, library: LibraryTeam[]) => library.filter((t) => t.key === norm(name));

/** A team from its name. Its roster comes along only when one team has that name: with two, either would be a guess. */
export function teamFromName(name: string, library: LibraryTeam[]): Team {
  const found = teamsNamed(name, library);
  return found.length === 1 ? fromLibrary(found[0]) : { id: newId(), name, ours: isOurs(name), players: [] };
}

/** Not linked to a Library team yet, and with no roster of its own to go by. */
export const needsLink = (t: Team) => !t.lib && !t.players.length;

/** A tournament's teams that could be either of two in the Library. */
export const eitherOf = (tour: Tournament, library: LibraryTeam[]) => tour.teams.filter((t) => needsLink(t) && teamsNamed(t.name, library).length > 1).map((t) => t.name);

/** A tournament with more teams, as many as fit. Only one team is ours. */
export function withTeams(tour: Tournament, add: Team[]): Tournament {
  const list = add.slice(0, Math.max(0, MAX_TEAMS - tour.teams.length));
  return { ...tour, teams: [...(list.some((t) => t.ours) ? tour.teams.map((t) => ({ ...t, ours: false })) : tour.teams), ...list] };
}
