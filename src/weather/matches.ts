// Our matches as weather presets (Goldy): each scheduled Uprising game becomes a time window, start to an hour later.

import type { Tournament } from '../track/types';
import { dateOfDay, to24 } from './time.ts';

export interface MatchSlot {
  /** Saved as the field's picked match. */
  key: string;
  /** "Sat 9:00 AM vs Jungle Cats". */
  label: string;
  /** Venue clock, "YYYY-MM-DDTHH:MM". */
  start: string;
}

const MATCH_MIN = 60;
export { MATCH_MIN };

/** Our games with a day and time, in time order. `start` is the event's first day (YYYY-MM-DD). */
export function ourMatches(tour: Tournament | undefined, start: string | undefined): MatchSlot[] {
  if (!tour || !start) return [];
  const ours = new Set(tour.teams.filter((t) => t.ours).map((t) => t.id));
  const name = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? '?';
  const out: MatchSlot[] = [];
  for (const g of tour.games ?? []) {
    if (!g.day || !g.time || !(ours.has(g.a) || ours.has(g.b))) continue;
    const d = dateOfDay(start, g.day);
    const t = to24(g.time);
    if (!d || !t) continue;
    const other = ours.has(g.a) ? g.b : g.a;
    out.push({ key: `${d}T${t}|${other}`, label: `${g.day.slice(0, 3)} ${g.time} vs ${name(other)}`, start: `${d}T${t}` });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
