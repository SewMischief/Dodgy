// The one-time Library move (library-v1): one team list from every Pro tournament, newest roster first.
// Backs up first, changes no tournament, and can be undone.
import { del, get, set } from 'idb-keyval';
import { norm } from '../lib/names';
import type { Tournament } from '../track/types';
import { loadAllEvents, saveEvent } from '../events/store';
import { isPro } from '../events/pro';
import { K_BACKUP, K_TEAMS, PRO, divisionOf, newId } from './store';
import type { LibraryTeam } from './types';

export const FLAG = 'library-v1';
const K_UNDONE = 'backup:library-undone';

const noPictures = (v: unknown) =>
  JSON.parse(JSON.stringify(v ?? null, (_k, x) => (typeof x === 'string' && x.startsWith('data:') && x.length > 512 ? '[picture]' : x)));

export async function buildLibrary(): Promise<number> {
  const tours = ((await get('track:tournaments')) as Tournament[] | undefined) ?? [];
  const events = await loadAllEvents();
  if (!(await get(K_BACKUP))) await set(K_BACKUP, { at: Date.now(), events: noPictures(events), tournaments: noPictures(tours) });

  const existing = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? ((await get(K_UNDONE)) as LibraryTeam[] | undefined) ?? [];
  // Only Pro teams match by name: a Semi-Pro team can share a Pro one's (Los Angeles Collision), and both stay.
  const byKey = new Map(existing.filter((t) => divisionOf(t) === PRO).map((t) => [t.key, t]));
  const added: LibraryTeam[] = [];
  // Newest tournament first: its roster is the one to keep (Goldy: the most recent wins).
  for (const tour of [...tours].filter(isPro).sort((a, b) => b.createdAt - a.createdAt)) {
    for (const tm of tour.teams) {
      const key = norm(tm.name);
      if (!key || byKey.has(key)) continue;
      const team: LibraryTeam = { id: newId(), key, name: tm.name.trim(), division: tour.division || 'Pro X-Ball', ours: tm.ours, players: tm.players, home: tm.home, coaches: tm.coaches, staff: tm.staff, updatedAt: Date.now() };
      byKey.set(key, team);
      added.push(team);
    }
  }
  const all = [...existing, ...added];
  await set(K_TEAMS, all);

  /** The Library's team for a tournament's: the one in its own division, or else any with that name. */
  const teamFor = (tour: Tournament, name: string) => {
    const same = all.filter((t) => t.key === norm(name));
    return (isPro(tour) ? byKey.get(norm(name)) : same.find((t) => divisionOf(t) === tour.division)) ?? same[0];
  };
  // Each event remembers its teams and the roster as played there.
  for (const e of events) {
    const tour = tours.find((t) => t.id === e.tournamentId);
    if (!tour || e.entries?.length) continue;
    const entries = tour.teams.map((tm) => teamFor(tour, tm.name)).filter((t): t is LibraryTeam => !!t).map((t) => ({ teamId: t.id, roster: tour.teams.find((x) => norm(x.name) === t.key)?.players ?? [] }));
    await saveEvent({ ...e, entries });
  }
  return byKey.size;
}

/** Takes the Library back out: the team list and the events' entries. Tournaments were never changed by the move. The list is kept, so a redo brings back teams and rosters changed by hand. */
export async function undoLibrary(): Promise<void> {
  const teams = await get(K_TEAMS);
  if (teams) await set(K_UNDONE, teams);
  await del(K_TEAMS);
  for (const e of await loadAllEvents()) if (e.entries) await saveEvent({ ...e, entries: undefined });
}
