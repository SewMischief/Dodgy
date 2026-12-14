// Library storage on the iPad (IndexedDB), and keeping open events' rosters in step with it.
import { del, get, set } from 'idb-keyval';
import { norm } from '../lib/names';
import type { Tournament } from '../track/types';
import { loadAllEvents, saveEvent } from '../events/store';
import { isPro } from '../events/pro';
import type { EventTemplate, LibraryTeam } from './types';

export const PRO = 'Pro X-Ball';
export const DIVISIONS = [
  { id: PRO, short: 'Pro' },
  { id: 'Semi-Pro X-Ball', short: 'Semi-Pro' },
  { id: 'WNXL Pro X-Ball', short: 'WNXL' },
];
export const divisionOf = (t: { division?: string }) => t.division || PRO;

export const K_TEAMS = 'library:teams';
export const K_TEMPLATES = 'library:templates';
export const K_BACKUP = 'backup:pre-library-v1';
const K_TOURS = 'track:tournaments';

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export async function loadTeams(): Promise<LibraryTeam[]> {
  const t = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  return [...t].sort((a, b) => Number(!!b.ours) - Number(!!a.ours) || a.name.localeCompare(b.name));
}

/**
 * Saves a Library team and sends its roster to every event that is still open (setting up or live), so Track and
 * Rosters use it. Closed events keep the roster they were played with.
 */
export async function saveTeam(team: LibraryTeam): Promise<void> {
  const next = { ...team, key: norm(team.name), updatedAt: Date.now() };
  const all = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  await set(K_TEAMS, [...all.filter((t) => t.id !== team.id), next]);
  // Only Pro events are tracked for now, so only Pro teams go out to them.
  if (next.division && next.division !== PRO) return;
  const open = (await loadAllEvents()).filter((e) => e.status !== 'closed' && e.tournamentId);
  if (!open.length) return;
  const tours = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  const ids = new Set(open.map((e) => e.tournamentId));
  let changed = false;
  const updated = tours.map((t) => {
    if (!ids.has(t.id) || !isPro(t)) return t;
    const teams = t.teams.map((tm) => {
      if (tm.lib !== next.id && norm(tm.name) !== next.key && norm(tm.name) !== team.key) return tm;
      changed = true;
      return { ...tm, lib: next.id, name: next.name, ours: next.ours, players: next.players.map((p) => ({ ...p, pid: p.pid ?? p.id })), home: next.home ?? tm.home, coaches: next.coaches ?? tm.coaches, staff: next.staff ?? tm.staff };
    });
    return teams === t.teams ? t : { ...t, teams, updatedAt: Date.now() };
  });
  if (changed) await set(K_TOURS, updated);
  for (const e of open) {
    const entries = (e.entries ?? []).map((x) => (x.teamId === team.id ? { ...x, roster: next.players } : x));
    if (JSON.stringify(entries) !== JSON.stringify(e.entries ?? [])) await saveEvent({ ...e, entries });
  }
}

export async function deleteTeam(id: string): Promise<void> {
  const all = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  await set(K_TEAMS, all.filter((t) => t.id !== id));
}

// ---- Event templates ---------------------------------------------------------------------------

export const DEFAULT_TEMPLATES: EventTemplate[] = [
  {
    id: 'nxl-pro',
    name: 'NXL Pro event',
    checklist: ['Layout built from the posted chart', 'Rosters entered from PBLeagues', 'Schedule pasted in', 'Breakouts drawn, both sides', 'Team walked the field in 3D', 'Flights and rooms booked'],
    packing: ['Pods and harnesses', 'Paint plan', 'Spare jerseys', 'iPad and charger'],
  },
  {
    id: 'practice',
    name: 'Practice or local',
    checklist: ['Field set up', 'Drills picked', 'Team told the time'],
    packing: ['Paint', 'Tanks', 'iPad and charger'],
  },
];

export async function loadTemplates(): Promise<EventTemplate[]> {
  return ((await get(K_TEMPLATES)) as EventTemplate[] | undefined) ?? DEFAULT_TEMPLATES;
}
export async function saveTemplates(t: EventTemplate[]): Promise<void> {
  await set(K_TEMPLATES, t);
}
export async function resetTemplates(): Promise<void> {
  await del(K_TEMPLATES);
}
