// The team's default tournament (Goldy, Dec 28: "Let's make the new tournament able to be the default for everyone, instead
// of world cup"). Whoever may send trips picks it on Prep, and the team's app keeps it, so only people signed in there get
// it (Goldy: "Signed-in people"). On each device, Home then makes that trip's event, keeps it up to date, and leads with it.
//
// It never takes over: a Live event still leads, and so does an event this person picked instead of the last default.
import { TEAM_DEFAULT } from '../lib/teamDefault';
import { listMatches } from '../track/store';
import { eventFromTrip, intoEvent, teamsHere } from './fromTrip';
import { CURRENT_EVENT } from './pick';
import { blankEvent, loadAllEvents } from './store';
import { rememberPick, teamPick } from './teamPick';
import { compare, listTrips, matchTrip, pickDefault, type TeamTrip, type TripAnswer, type TripList } from './teamTrip';
import type { DodgyEvent } from './types';

export { whyNot } from './teamTrip';

/** The event a default leads with: its trip's, or with none picked, the one whose layout is built into Dodgy. */
const eventOf = (id: string, events: DodgyEvent[]) => events.find((e) => (id ? e.teamTrip?.id === id : isBuiltIn(e)));
export const isBuiltIn = (e: DodgyEvent) => !!TEAM_DEFAULT && e.layoutIds.includes(TEAM_DEFAULT);

/** Asks the team's app, and remembers which tournament is the default and whether this person may change it. */
export async function askTeam(): Promise<TripAnswer<TripList>> {
  const a = await listTrips();
  // A team's app from before it kept a default gives none: nobody can pick one there yet.
  if (a.ok) rememberPick({ id: a.value.default, can: a.value.canSend && a.value.default !== undefined });
  else if (a.status) rememberPick({ can: false });
  return a;
}

/** An event typed in by hand here that is this trip, by its name. */
function isFor(e: DodgyEvent, trip: TeamTrip | undefined, trips: TeamTrip[]): boolean {
  const m = matchTrip(e, trips);
  return !!trip && e.status !== 'closed' && m.kind === 'found' && m.trip === trip;
}

/** Someone is scouting a game here: started in the last half day (one left open longer was forgotten), and not over. */
const scouting = async () => (await listMatches()).some((m) => !m.imported && !m.endedAt && m.createdAt > Date.now() - 12 * 3_600_000);

/**
 * What only the trip has comes into its event. Where each has something else, this device's stays, and Send to team shows it.
 * A team that dropped out leaves only if nobody changed it here.
 */
async function bring(e: DodgyEvent, trip: TeamTrip): Promise<DodgyEvent | undefined> {
  const { teams, stays } = await teamsHere(e);
  return intoEvent(e.id, compare(e, teams, trip, stays, ['name', 'place', 'dates']).info, trip, false);
}

async function follow(showing: () => boolean): Promise<boolean> {
  const a = await askTeam();
  if (!a.ok || !showing()) return false;
  const { default: id, trips } = a.value;
  const trip = trips.find((t) => t.id === id);
  if (id === undefined || (id && !trip)) return false;
  const { on } = teamPick();
  const events = await loadAllEvents();
  // Once for each new default, so someone who then picks another event, or deletes this one, isn't switched back.
  const switches = id !== on && !(await scouting());

  let e = eventOf(id, events) ?? events.find((x) => isFor(x, trip, trips));
  let changed = false;
  if (trip && (e ? e.status !== 'closed' && e.teamTrip?.version !== trip.version : switches)) {
    e = e ? await bring(e, trip) : await eventFromTrip(trip, { ...blankEvent(), checklist: [] });
    changed = true;
  }
  if (!switches) return changed;
  const picked = events.find((x) => x.id === localStorage.getItem(CURRENT_EVENT) && x.status !== 'closed');
  if (e && (!picked || picked === eventOf(on, events))) localStorage.setItem(CURRENT_EVENT, e.id);
  rememberPick({ on: id });
  return true;
}

let running: Promise<boolean> | undefined;
/** Home looks, and follows the team's default. True when there's something new to show. `showing`: Home still is. */
export const followTeam = (showing: () => boolean): Promise<boolean> => (running ??= follow(showing).finally(() => (running = undefined)));

/** Picks the default for everyone: a trip, or '' for the one built into Dodgy. This device has it right away. */
export async function setDefault(id: string): Promise<TripAnswer<string>> {
  const a = await pickDefault(id);
  if (!a.ok) return a;
  const e = eventOf(a.value, await loadAllEvents());
  if (e) localStorage.setItem(CURRENT_EVENT, e.id);
  rememberPick({ id: a.value, on: a.value });
  return a;
}

/** Makes this event's trip the default. 'look': the team doesn't have it the way it is here, so Send to team shows that first. */
export async function makeDefault(e: DodgyEvent): Promise<TripAnswer<string> | 'look'> {
  if (isBuiltIn(e)) return setDefault('');
  const a = await askTeam();
  if (!a.ok) return a;
  const trip = a.value.trips.find((t) => t.id === e.teamTrip?.id);
  if (!trip) return 'look';
  const { teams, stays } = await teamsHere(e);
  return compare(e, teams, trip, stays).same ? setDefault(trip.id) : 'look';
}
