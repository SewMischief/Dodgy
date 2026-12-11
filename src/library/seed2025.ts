// World Cup 2025 (PBLeagues event 8928), added once: the Pro tournament, a closed event for it, and its teams in the
// Library (Pro with rosters; Semi-Pro and WNXL by name, since PBLeagues hides those rosters unless signed in).
import { get, set } from 'idb-keyval';
import { norm } from '../track/badges';
import { loadTournaments } from '../track/store';
import { WC25_TOUR_ID, seedWorldCup2025, worldCup2025Notes } from '../track/seedWorldCup2025';
import { loadAllEvents, saveEvent } from '../events/store';
import type { DodgyEvent } from '../events/types';
import { K_TEAMS, PRO, divisionOf, newId } from './store';
import type { LibraryTeam } from './types';

const SEMI: [string, string?][] = [
  ['New York Wrecking Crew'], ['Shock'], ['Preferred mob'], ['Nasty'], ['Jungle Cats'], ['New Jersey Jesters'], ['Los Angeles Collision'],
  ['Wyldside Distortion'], ['tppcrew'], ['KC Missouri Allstars'], ["Shut up we're trying"], ['Pittsburgh Mastodon'], ['Sykaryos', 'Mexico'],
  ['NYX'], ['Clutch City Oilers'], ['Miami Effect'], ['Sacramento DMG'], ['upTon cRew'], ['ARMADA', 'Mexico'], ['Denver Altitude'],
  ['Wolfpack'], ['Manawatu Titans', 'New Zealand'], ['Texas Demolition'], ['Virginia Vendetta'], ['Bally Boys', 'United Kingdom'],
  ['Project X AllStars'], ['BLACK LEGION', 'France'],
];
const WNXL: [string, string?][] = [
  ['The Heroines'], ['Dallas Vibe'], ['Femmes Fatale'], ['San Francisco Sirens'], ['The Immortal Angels'], ['New Jersey High Rollers'],
  ["Tiki's Ohana"], ['Baltimore Nevermores'], ['Suricatos', 'Colombia'], ['Northern Lights', 'Canada'],
];

export async function addWorldCup2025(): Promise<void> {
  await seedWorldCup2025();
  const tour = (await loadTournaments()).find((t) => t.id === WC25_TOUR_ID);
  if (!tour) return;

  // Library: Pro teams that aren't there yet (newer rosters stay), then the other two divisions by name.
  const all = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  const have = new Map(all.map((t) => [`${divisionOf(t)}|${t.key}`, t]));
  const add: LibraryTeam[] = [];
  const put = (t: LibraryTeam) => { have.set(`${divisionOf(t)}|${t.key}`, t); add.push(t); };
  for (const tm of tour.teams) {
    const key = norm(tm.name);
    if (!have.has(`${PRO}|${key}`)) put({ id: newId(), key, name: tm.name, division: PRO, ours: tm.ours, players: tm.players, home: tm.home, coaches: tm.coaches, staff: tm.staff, updatedAt: Date.now() });
  }
  for (const [division, list] of [['Semi-Pro X-Ball', SEMI], ['WNXL Pro X-Ball', WNXL]] as const) {
    for (const [name, home] of list) {
      const key = norm(name);
      if (!have.has(`${division}|${key}`)) put({ id: newId(), key, name, division, home, players: [], updatedAt: Date.now() });
    }
  }
  if (add.length) await set(K_TEAMS, [...all, ...add]);

  // The event: already played, so it starts closed (rosters as played; Library changes don't reach it).
  if ((await loadAllEvents()).some((e) => e.tournamentId === WC25_TOUR_ID)) return;
  const at = Date.UTC(2025, 10, 16);
  const ev: DodgyEvent = {
    id: newId(),
    name: 'World Cup 2025',
    place: 'Kissimmee, FL',
    notes: worldCup2025Notes(),
    start: '2025-11-12',
    end: '2025-11-16',
    status: 'closed',
    createdAt: at,
    updatedAt: at,
    closedAt: at,
    layoutIds: [],
    tournamentId: WC25_TOUR_ID,
    entries: tour.teams.flatMap((tm) => {
      const lib = have.get(`${PRO}|${norm(tm.name)}`);
      return lib ? [{ teamId: lib.id, roster: tm.players }] : [];
    }),
    checklist: [],
  };
  await saveEvent(ev);
}
