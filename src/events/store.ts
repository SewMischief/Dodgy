// Events are stored on the iPad (IndexedDB), like layouts: a small list plus one record per event.
import { del, get, set } from 'idb-keyval';
import type { EventInfo, Layout } from '../lib/types';
import { saveLayout } from '../lib/store';
import type { DodgyEvent, EventShortcuts, EventSummary } from './types';

export const K_EVENTS = 'events:index';
export const eventKey = (id: string) => `event:${id}`;

const summary = (e: DodgyEvent): EventSummary => ({
  id: e.id,
  name: e.name,
  status: e.status,
  start: e.start,
  end: e.end,
  updatedAt: e.updatedAt,
  layouts: e.layoutIds.length,
});

/** Events by date (undated ones last), newest first within the same date. */
export async function listEvents(): Promise<EventSummary[]> {
  const idx = ((await get(K_EVENTS)) as EventSummary[] | undefined) ?? [];
  return [...idx].sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999') || b.updatedAt - a.updatedAt);
}

export async function loadEvent(id: string): Promise<DodgyEvent | undefined> {
  return (await get(eventKey(id))) as DodgyEvent | undefined;
}

export async function saveEvent(e: DodgyEvent): Promise<void> {
  await set(eventKey(e.id), e);
  const idx = ((await get(K_EVENTS)) as EventSummary[] | undefined) ?? [];
  await set(K_EVENTS, [...idx.filter((s) => s.id !== e.id), summary(e)]);
}

export async function deleteEvent(id: string): Promise<void> {
  await del(eventKey(id));
  const idx = ((await get(K_EVENTS)) as EventSummary[] | undefined) ?? [];
  await set(K_EVENTS, idx.filter((s) => s.id !== id));
}

// ---- Events and their layouts ------------------------------------------------------------------

/** Every event, full records, in list order. There are only a handful a season, so this stays quick. */
export async function loadAllEvents(): Promise<DodgyEvent[]> {
  const list = await listEvents();
  const all = await Promise.all(list.map((s) => loadEvent(s.id)));
  return all.filter((e): e is DodgyEvent => !!e);
}

const newEventId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const hasYear = (s: string) => /\b(19|20)\d\d\b/.test(s);

/** Events are always told apart by year (Goldy): a name without one gets the first day's year, or this year's. */
export function nameWithYear(name: string, start?: string): string {
  const n = name.trim() || 'New event';
  if (hasYear(n)) return n;
  return `${n} ${start?.slice(0, 4) || new Date().getFullYear()}`;
}

export function blankEvent(): DodgyEvent {
  const now = Date.now();
  // A starter to-do list for a Pro event; tick, add, or ignore items on Home.
  const checklist = ['Layout built from the posted chart', 'Rosters entered from PBLeagues', 'Schedule pasted in', 'Breakouts drawn, both sides', 'Team walked the field in 3D'].map((text, i) => ({ id: `${now.toString(36)}${i}`, text }));
  return { id: newEventId(), name: '', status: 'setup', createdAt: now, updatedAt: now, layoutIds: [], checklist };
}

/**
 * Saves an event's details and writes them through to its layouts' tournament details (merged, never dropping
 * a field), so older share files and codes still carry them.
 */
export async function saveEventInfo(e: DodgyEvent): Promise<DodgyEvent> {
  const next = { ...e, name: nameWithYear(e.name, e.start), updatedAt: Date.now() };
  await saveEvent(next);
  for (const id of next.layoutIds) {
    const l = (await get(`layout:${id}`)) as Layout | undefined;
    if (!l) continue;
    const info: EventInfo = { ...l.event, name: next.name, place: next.place, start: next.start, end: next.end, notes: next.notes };
    await saveLayout({ ...l, event: info, eventId: next.id });
  }
  return next;
}

/**
 * Makes sure an event has its own tournament, so Teams, Schedule, Track, and Stats all work on the same record.
 * Uses a tournament of the same name that isn't in another event, or makes an empty one. Also gives the
 * tournament the event's main field when it has none. Returns the event as saved.
 */
export async function ensureTournament(e: DodgyEvent): Promise<DodgyEvent> {
  const { loadTournaments, saveTournament } = await import('../track/store');
  const tours = await loadTournaments();
  let tour = e.tournamentId ? tours.find((t) => t.id === e.tournamentId) : undefined;
  if (!tour) {
    const taken = new Set((await loadAllEvents()).filter((x) => x.id !== e.id).map((x) => x.tournamentId));
    const key = e.name.trim().toLowerCase();
    tour = key ? tours.find((t) => !taken.has(t.id) && t.name.trim().toLowerCase() === key) : undefined;
  }
  const now = Date.now();
  if (!tour) {
    tour = { id: `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: e.name.trim() || 'New tournament', event: e.name.trim() || undefined, division: 'Pro X-Ball', layoutId: e.layoutIds[0], teams: [], createdAt: now, updatedAt: now };
    await saveTournament(tour);
  } else if (!tour.layoutId && e.layoutIds[0]) {
    await saveTournament({ ...tour, layoutId: e.layoutIds[0], updatedAt: now });
  }
  if (e.tournamentId === tour.id) return e;
  const next = { ...e, tournamentId: tour.id, updatedAt: now };
  await saveEvent(next);
  return next;
}

/** The event a tournament belongs to, if any. */
export async function eventOfTour(tourId: string): Promise<DodgyEvent | undefined> {
  return (await loadAllEvents()).find((e) => e.tournamentId === tourId);
}

/** Puts a layout in an event (first in its list if `main`), or in the Sandbox when `eventId` is null. */
export async function moveLayout(layoutId: string, eventId: string | null): Promise<void> {
  const l = (await get(`layout:${layoutId}`)) as Layout | undefined;
  if (!l) return;
  for (const e of await loadAllEvents()) {
    const has = e.layoutIds.includes(layoutId);
    if (e.id === eventId && !has) await saveEvent({ ...e, layoutIds: [...e.layoutIds, layoutId], updatedAt: Date.now() });
    if (e.id !== eventId && has) await saveEvent({ ...e, layoutIds: e.layoutIds.filter((x) => x !== layoutId), updatedAt: Date.now() });
  }
  const { eventId: _old, ...rest } = l;
  if (!eventId) {
    await saveLayout(rest);
    return;
  }
  const e = await loadEvent(eventId);
  // A layout joining an event takes on its details (merged).
  const event = e ? { ...l.event, name: e.name, place: e.place, start: e.start, end: e.end } : l.event;
  await saveLayout({ ...rest, eventId, event });
}

/** A deleted layout leaves its event's list too. */
export async function forgetLayout(layoutId: string): Promise<void> {
  for (const e of await loadAllEvents()) {
    if (e.layoutIds.includes(layoutId)) await saveEvent({ ...e, layoutIds: e.layoutIds.filter((x) => x !== layoutId), updatedAt: Date.now() });
  }
}

// ---- Shortcuts -----------------------------------------------------------------------------------

export const DEFAULT_SHORTCUTS: EventShortcuts = {
  openTo: 'home',
  pins: [],
  track: { watching: 'both', prefillLineup: true, bigButtons: false },
  field: { keepAwake: true },
  offline: {},
  quickNote: { target: 'team', tagOpponent: true },
};

/** The live event, if there is one (there's only ever one weekend on at a time). */
export async function liveEvent(): Promise<DodgyEvent | undefined> {
  const s = (await listEvents()).find((e) => e.status === 'live');
  return s ? loadEvent(s.id) : undefined;
}
