// Library storage on the iPad (IndexedDB), and keeping open events' rosters in step with it.
import { get, set } from 'idb-keyval';
import { norm } from '../lib/names';
import type { Player, Tournament } from '../track/types';
import { loadAllEvents, saveEvent } from '../events/store';
import { isPro } from '../events/pro';
import { needsLink, teamsNamed } from './roster';
import type { DodgyEvent } from '../events/types';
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

/** The Library's roster for a tournament. Whoever was on the one there keeps their id: it's how scouted games know them. */
function withTheirIds(roster: Player[], there: Player[]): Player[] {
  const ids = new Map<Player, string>();
  // By their id first, so nobody else gets it, then by who they are, then by a name that only one player there has.
  for (const same of [(p: Player, q: Player) => q.id === p.id, (p: Player, q: Player) => q.pid === (p.pid ?? p.id), (p: Player, q: Player) => !!norm(p.name) && norm(p.name) === norm(q.name)]) {
    for (const p of roster) {
      const [q, ...more] = ids.has(p) ? [] : there.filter((x) => same(p, x) && ![...ids.values()].includes(x.id));
      if (q && !more.length) ids.set(p, q.id);
    }
  }
  return roster.map((p) => ({ ...p, id: ids.get(p) ?? p.id, pid: p.pid ?? p.id }));
}

/**
 * Saves a Library team and sends its roster to every event that is still open (setting up or live), so Track and
 * Rosters use it. Closed events keep the roster they were played with.
 */
export async function saveTeam(team: LibraryTeam): Promise<void> {
  const next = { ...team, key: norm(team.name), updatedAt: Date.now() };
  const all = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  await set(K_TEAMS, [...all.filter((t) => t.id !== team.id), next]);
  // Only Pro events are tracked for now, so another division's team goes out only where it was linked.
  const pro = divisionOf(next) === PRO;
  const ids = new Set(all.map((t) => t.id));
  const open = (await loadAllEvents()).filter((e) => e.status !== 'closed' && e.tournamentId);
  if (!open.length) return;
  const tours = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  const openTours = new Set(open.map((e) => e.tournamentId));
  const { saveTournament } = await import('../track/store');
  for (const t of tours) {
    if (!openTours.has(t.id) || !isPro(t)) continue;
    let changed = false;
    const teams = t.teams.map((tm) => {
      // By its link, or by name when it has none, but never as a guess between two of the same name.
      const linked = !!tm.lib && ids.has(tm.lib);
      const named = pro && !linked && [next.key, team.key].includes(norm(tm.name)) && !(needsLink(tm) && teamsNamed(tm.name, all).length > 1);
      if (tm.lib !== next.id && !named) return tm;
      changed = true;
      return { ...tm, lib: next.id, name: next.name, ours: next.ours, players: withTheirIds(next.players, tm.players), home: next.home ?? tm.home, coaches: next.coaches ?? tm.coaches, staff: next.staff ?? tm.staff };
    });
    if (changed) await saveTournament({ ...t, teams, updatedAt: Date.now() });
  }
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
/** What a new event gets from a template: its to-do list and its packing list. */
export function listsFrom(t: EventTemplate | undefined): Pick<DodgyEvent, 'checklist' | 'trip'> {
  const now = Date.now();
  const id = now.toString(36);
  return {
    checklist: (t?.checklist ?? []).map((text, i) => ({ id: `${id}c${i}`, text })),
    trip: t?.packing.length ? { people: [], days: [], costs: [], packing: t.packing.map((text, i) => ({ id: `${id}p${i}`, text })), updatedAt: now } : undefined,
  };
}
export async function saveTemplates(t: EventTemplate[]): Promise<void> {
  await set(K_TEMPLATES, t);
}
