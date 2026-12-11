// Events are stored on the iPad (IndexedDB), like layouts: a small list plus one record per event.
import { del, get, set } from 'idb-keyval';
import type { DodgyEvent, EventSummary } from './types';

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
