// The one-time move to events (docs/restructure-plan.md, section 7).
// It backs up first, never deletes anything, can run twice safely, and can be undone.
import { del, delMany, entries, get, set } from 'idb-keyval';
import type { Layout } from '../lib/types';
import type { LayoutSummary } from '../lib/store';
import type { Tournament } from '../track/types';
import { K_EVENTS, eventKey, listEvents, loadAllEvents, loadEvent, saveEvent } from './store';
import type { DodgyEvent } from './types';
import { isPro } from './pro';

export const FLAG = 'events-v1';
/** Set by undo: the move stays undone until it's turned back on. */
export const FLAG_OFF = 'events-v1-off';
export const K_BACKUP = 'backup:pre-events-v1';
export const K_UNDO = 'events:undo';

interface UndoInfo {
  at: number;
  eventIds: string[];
  layoutIds: string[];
}

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);


const yearIn = (s?: string) => s?.match(/\b(19|20)\d\d\b/)?.[0];
/** "World Cup" + 2026 → "World Cup 2026"; a name that already has a year keeps it. */
const withYear = (name: string, year?: string) => (yearIn(name) || !year ? name.trim() : `${name.trim()} ${year}`);
const keyOf = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

// ---- Backup ------------------------------------------------------------------------------------

/** Long picture strings are left out of the backup: the move never touches pictures, and copying them doubles space. */
function noPictures(v: unknown): unknown {
  return JSON.parse(JSON.stringify(v ?? null, (_k, x) => (typeof x === 'string' && x.startsWith('data:') && x.length > 512 ? '[picture]' : x)));
}

async function backUp(): Promise<void> {
  if (await get(K_BACKUP)) return; // the first backup is the one that matters
  const all = await entries<string, unknown>();
  const copy: Record<string, unknown> = {};
  for (const [k, v] of all) {
    const key = String(k);
    if (key.startsWith('photo:') || key.startsWith('backup:') || key === 'bunker-icons') continue;
    copy[key] = noPictures(v);
  }
  await set(K_BACKUP, { at: Date.now(), data: copy });
}

// ---- The move ----------------------------------------------------------------------------------

export interface MoveResult {
  events: number;
  linkedLayouts: number;
}

export async function moveToEvents(): Promise<MoveResult> {
  await backUp();

  const tours = ((await get('track:tournaments')) as Tournament[] | undefined) ?? [];
  const index = ((await get('layouts:index')) as LayoutSummary[] | undefined) ?? [];
  const layouts = new Map<string, Layout>();
  for (const s of index) {
    const l = (await get(`layout:${s.id}`)) as Layout | undefined;
    if (l) layouts.set(l.id, l);
  }

  // What already exists, so a second run changes nothing.
  const existing: DodgyEvent[] = [];
  for (const s of await listEvents()) {
    const e = await loadEvent(s.id);
    if (e) existing.push(e);
  }
  const byKey = new Map(existing.map((e) => [keyOf(e.name), e]));
  const linkedTours = new Set(existing.flatMap((e) => [e.tournamentId, ...(e.migratedFrom?.tournamentIds ?? [])].filter(Boolean) as string[]));
  const linkedLayouts = new Set<string>([...layouts.values()].filter((l) => l.eventId).map((l) => l.id));
  const touched = new Map<string, DodgyEvent>();
  const undo: UndoInfo = ((await get(K_UNDO)) as UndoInfo | undefined) ?? { at: Date.now(), eventIds: [], layoutIds: [] };
  const now = Date.now();

  const eventFor = (name: string, from: Partial<DodgyEvent>): DodgyEvent => {
    const k = keyOf(name);
    let e = byKey.get(k);
    if (!e) {
      e = { id: newId(), name, status: 'setup', createdAt: now, updatedAt: now, layoutIds: [], checklist: [], migratedFrom: {}, ...from };
      byKey.set(k, e);
      undo.eventIds.push(e.id);
    }
    touched.set(e.id, e);
    return e;
  };
  const addLayout = (e: DodgyEvent, l: Layout) => {
    if (linkedLayouts.has(l.id)) return;
    linkedLayouts.add(l.id);
    // The most recent layout is the main field (first).
    const ids = [...e.layoutIds, l.id].sort((a, b) => (layouts.get(b)?.updatedAt ?? 0) - (layouts.get(a)?.updatedAt ?? 0));
    e.layoutIds = ids;
    e.migratedFrom = { ...e.migratedFrom, layoutIds: [...(e.migratedFrom?.layoutIds ?? []), l.id] };
    const info = l.event;
    if (info) {
      if (info.name && keyOf(info.name) !== keyOf(e.name)) e.migratedFrom.names = [...new Set([...(e.migratedFrom.names ?? []), info.name])];
      e.place ??= info.place;
      e.notes ??= info.notes;
      e.start ??= info.start;
      e.end ??= info.end;
    }
  };

  // Step 2: Pro tournaments become events, grouped by event name plus year. Other divisions are left alone.
  const groups = new Map<string, Tournament[]>();
  for (const t of tours) {
    if (!isPro(t) || linkedTours.has(t.id)) continue;
    const base = t.event ?? t.name;
    const l = t.layoutId ? layouts.get(t.layoutId) : undefined;
    const year = yearIn(l?.event?.start) ?? yearIn(base) ?? String(new Date(t.createdAt).getFullYear());
    const name = withYear(base, year);
    groups.set(keyOf(name), [...(groups.get(keyOf(name)) ?? []), t]);
  }
  for (const list of groups.values()) {
    // If two Pro tournaments land in one event, the most recent one is used; the other is kept and noted.
    const [main, ...rest] = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
    const l = main.layoutId ? layouts.get(main.layoutId) : undefined;
    const year = yearIn(l?.event?.start) ?? yearIn(main.event ?? main.name) ?? String(new Date(main.createdAt).getFullYear());
    const e = eventFor(withYear(main.event ?? main.name, year), {});
    e.tournamentId ??= main.id;
    e.migratedFrom = { ...e.migratedFrom, tournamentIds: [...new Set([...(e.migratedFrom?.tournamentIds ?? []), main.id, ...rest.map((t) => t.id)])] };
    for (const t of list) {
      const tl = t.layoutId ? layouts.get(t.layoutId) : undefined;
      if (tl) addLayout(e, tl);
    }
  }

  // Step 4: layouts with tournament details that step 2 didn't link become events (same name and year = same event).
  for (const l of layouts.values()) {
    if (linkedLayouts.has(l.id)) continue;
    if (!l.event?.name?.trim() && !l.event?.start) continue;
    const year = yearIn(l.event?.start) ?? yearIn(l.event?.name ?? l.name);
    addLayout(eventFor(withYear(l.event?.name?.trim() || l.name, year), {}), l);
  }
  // Step 5: everything else stays in the Sandbox (no eventId), untouched.

  // Save: events first, then the layouts' eventId (without changing their dates, so lists keep their order).
  for (const e of touched.values()) {
    e.updatedAt = Math.max(e.updatedAt, now);
    await saveEvent(e);
  }
  let count = 0;
  for (const e of touched.values()) {
    for (const id of e.layoutIds) {
      const l = layouts.get(id);
      if (!l || l.eventId === e.id) continue;
      await set(`layout:${id}`, { ...l, eventId: e.id });
      if (!undo.layoutIds.includes(id)) undo.layoutIds.push(id);
      count++;
    }
  }
  await set(K_UNDO, undo);
  return { events: touched.size, linkedLayouts: count };
}

// ---- Undo --------------------------------------------------------------------------------------

/** Takes the move back out: removes the events it made and the layouts' eventId. Nothing else is touched. */
export async function undoEvents(): Promise<void> {
  const undo = (await get(K_UNDO)) as UndoInfo | undefined;
  if (undo) {
    for (const id of undo.layoutIds) {
      const l = (await get(`layout:${id}`)) as Layout | undefined;
      if (l?.eventId) {
        const { eventId: _gone, ...rest } = l;
        await set(`layout:${id}`, rest);
      }
    }
    await delMany(undo.eventIds.map(eventKey));
    const idx = ((await get(K_EVENTS)) as { id: string }[] | undefined) ?? [];
    await set(K_EVENTS, idx.filter((s) => !undo.eventIds.includes(s.id)));
    // Events made by hand stay, minus any layout that just went back to the Sandbox.
    for (const e of await loadAllEvents()) {
      const keep = e.layoutIds.filter((id) => !undo.layoutIds.includes(id));
      if (keep.length !== e.layoutIds.length) await saveEvent({ ...e, layoutIds: keep });
    }
  }
  await del(K_UNDO);
}
