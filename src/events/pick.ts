import type { DodgyEvent, EventSummary } from './types';
import { defaultIn } from '../lib/defaultLayout.ts';

/** The event picked last on Prep › Events (kept so Home and Prep agree). */
export const CURRENT_EVENT = 'dodgy:currentEvent';

/** That event, if it was already over when someone picked it: only then does a finished one lead. */
const PICKED_OVER = 'dodgy:pickedOver';

/** Today on this device, like an event's own days: 2026-11-15. */
export const localDay = (at = new Date()) => at.toLocaleDateString('sv');

/** Closed, or past its last day. A Live event isn't over until someone closes it, and one with no dates never is by itself. */
export function isOver(e: Pick<EventSummary, 'status' | 'start' | 'end'>, today = localDay()): boolean {
  const last = [e.start ?? '', e.end ?? ''].sort()[1];
  return e.status === 'closed' || (e.status === 'setup' && !!last && last < today);
}

/** Someone picked this event, or just made it: Home, Prep, and Scout lead with it, even a finished one. */
export function pickEvent(e: Pick<EventSummary, 'id' | 'status' | 'start' | 'end'>, today = localDay()) {
  localStorage.setItem(CURRENT_EVENT, e.id);
  if (isOver(e, today)) localStorage.setItem(PICKED_OVER, e.id);
  else localStorage.removeItem(PICKED_OVER);
}

type Lead = Pick<EventSummary, 'id' | 'status' | 'start' | 'end' | 'updatedAt'>;

/** The event picked last, unless it's closed, or ended since. */
export function pickedEvent<E extends Lead>(list: E[], today = localDay()): E | undefined {
  const id = localStorage.getItem(CURRENT_EVENT);
  return list.find((e) => e.id === id && e.status !== 'closed' && (!isOver(e, today) || localStorage.getItem(PICKED_OVER) === id));
}

/**
 * The event the app leads with: the live one, else the one picked last, else the newest one being set up that isn't
 * over yet, else none. "Newest" goes by start date, then by last change. Nothing old leads by itself (Goldy, Dec 15: the
 * first screen opened on World Cup 2021; Dec 29: World Cup 2026 was still next up weeks after it ended).
 */
export function leadEvent<E extends Lead>(list: E[], today = localDay()): E | undefined {
  const next = list.filter((e) => e.status === 'setup' && !isOver(e, today));
  return list.find((e) => e.status === 'live') ?? pickedEvent(list, today) ?? next.sort((a, b) => (b.start ?? '').localeCompare(a.start ?? '') || b.updatedAt - a.updatedAt)[0];
}

/**
 * Home's layout and what to call it: the event's main one, else the default one when there's no event. An event with no
 * layout yet has none, so nothing meant for it is drawn on another tournament's field.
 */
export function homeLayout<L extends { id: string; name: string }>(ev: Pick<DodgyEvent, 'name' | 'layoutIds'> | null, layouts: L[]): { field?: string; name?: string } {
  const main = ev ? layouts.find((l) => l.id === ev.layoutIds[0]) : defaultIn(layouts);
  return { field: main?.id, name: ev?.name ?? main?.name };
}
