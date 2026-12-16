import type { EventSummary } from './types';

/** The event picked last on Prep › Events (kept so Home and Prep agree). */
export const CURRENT_EVENT = 'dodgy:currentEvent';

/**
 * The event the app leads with: the live one, else the one picked last (if not closed), else the newest one being
 * set up, else the newest of all. "Newest" goes by start date, then by last change, so the first screen never opens
 * on an old event (Goldy, Dec 15: it opened on World Cup 2021).
 */
export function leadEvent<E extends Pick<EventSummary, 'id' | 'status' | 'start' | 'updatedAt'>>(list: E[], picked?: string | null): E | undefined {
  const live = list.find((e) => e.status === 'live');
  if (live) return live;
  const p = list.find((e) => e.id === picked && e.status !== 'closed');
  if (p) return p;
  const newest = (l: E[]) => [...l].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? '') || b.updatedAt - a.updatedAt)[0];
  return newest(list.filter((e) => e.status === 'setup')) ?? newest(list);
}
