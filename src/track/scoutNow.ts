import { loadAllEvents } from '../events/store';
import { isOver, leadEvent } from '../events/pick';
import type { DodgyEvent } from '../events/types';

export interface ScoutNow {
  /** The event Home leads with, if any. */
  ev?: DodgyEvent;
  /** Its tournament, once it has teams. */
  tour?: string;
  /** The tournaments of events that are over: old, unless one is `tour`. */
  done: string[];
}

/** What's on now, so Scout and the Archive agree on it. */
export async function scoutNow(): Promise<ScoutNow> {
  const all = await loadAllEvents();
  const ev = leadEvent(all);
  return { ev, tour: ev?.tournamentId, done: all.flatMap((e) => (e.tournamentId && isOver(e) ? [e.tournamentId] : [])) };
}
