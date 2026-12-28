// An event sent to another device as a file: it gets an event there too, with its own layout, and Scout goes to it.
import { farApart, nameWithYear, norm } from '../lib/names';
import { loadLayout } from '../lib/store';
import { isPro } from './pro';
import { CURRENT_EVENT, leadEvent } from './pick';
import { blankEvent, loadAllEvents, moveLayout, saveEvent } from './store';
import type { Tournament } from '../track/types';
import type { DodgyEvent } from './types';

/** What a file says about the event it's from. */
export interface SentEvent {
  name: string;
  place?: string;
  start?: string;
  end?: string;
}

export const sentEvent = (e: DodgyEvent | undefined): SentEvent | undefined => e && { name: e.name, place: e.place, start: e.start, end: e.end };

/** Checked, so a damaged file can't put anything else in an event. */
export function cleanSent(v: unknown): Partial<SentEvent> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const text = (k: string) => (typeof o[k] === 'string' && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, 200) : undefined);
  const day = (k: string) => (/^\d{4}-\d\d-\d\d$/.test(String(o[k])) ? String(o[k]) : undefined);
  return { name: text('name'), place: text('place'), start: day('start'), end: day('end') };
}

/**
 * The event of a tournament that came in a file: the one it has here, one of that name with no tournament yet, or a new
 * one. Only a new one is picked, and an event that's Live still leads. Says what happened, when there's something to say.
 */
export async function eventFromFile(tour: Tournament, sent: Partial<SentEvent>, trip?: string, layoutId?: string): Promise<string | undefined> {
  if (!isPro(tour)) return undefined;
  const events = await loadAllEvents();
  const name = sent.name ?? tour.event ?? tour.name;
  const start = sent.start;
  let e = events.find((x) => x.tournamentId === tour.id);
  const has = !!e;
  e ??= events.find((x) => !x.tournamentId && x.status !== 'closed' && norm(x.name) === norm(nameWithYear(name, start)) && !farApart(x.start, start));
  const made = !e;
  e ??= { ...blankEvent(), name: nameWithYear(name, start), place: sent.place, start, end: sent.end, checklist: [], ...(trip && { teamTrip: { id: trip, version: 0 } }) };
  if (!has) await saveEvent({ ...e, tournamentId: tour.id, updatedAt: Date.now() });
  // Its layout, unless this event has one already, or the layout is another event's here.
  if (layoutId && !e.layoutIds.length && !events.some((x) => x.id !== e.id && x.layoutIds.includes(layoutId)) && (await loadLayout(layoutId))) await moveLayout(layoutId, e.id);
  if (!made) return undefined;
  localStorage.setItem(CURRENT_EVENT, e.id);
  const lead = leadEvent([...events, e], e.id);
  return lead === e ? `Scout is on ${e.name} now` : `${e.name} is in Prep. ${lead?.name} is Live, so Scout stays on it`;
}
