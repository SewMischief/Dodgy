import { listEvents, liveEvent, loadEvent } from './store';
import { homeLayout, leadEvent } from './pick';
import { teamPick } from './teamPick';
import type { DodgyEvent } from './types';
import { listLayouts } from '../lib/store';

/** Home's event: the Live one, else the one being set up next (pick.ts), else none. */
export async function homeEvent(): Promise<{ ev: DodgyEvent | null; live: boolean }> {
  const live = await liveEvent().catch(() => undefined);
  if (live) return { ev: live, live: true };
  const lead = leadEvent(await listEvents());
  return { ev: (lead && (await loadEvent(lead.id))) ?? null, live: false };
}

export interface HomeField {
  ev: DodgyEvent | null;
  /** The layout Home shows and Field opens: the event's main one (Goldy, Dec 26: Switch picks it), or the default with no event. */
  field?: string;
  /** What to call it: the event's name, else the default layout's. */
  name?: string;
  /**
   * The "Waiting for layout" field, for an event with no layout yet (waiting.ts). It opens in Build. Teammates see it only on
   * the tournament that was made everyone's default (Goldy, Dec 28: what everyone sees is theirs to show or hide).
   */
  waiting?: string;
}

export async function homeField(): Promise<HomeField> {
  const [{ ev }, layouts] = await Promise.all([homeEvent().catch(() => ({ ev: null })), listLayouts()]);
  const home = homeLayout(ev, layouts);
  const { id, can } = teamPick();
  const shown = can || (!!id && ev?.teamTrip?.id === id);
  const waiting = ev && !home.field && shown ? await (await import('./waiting.ts')).waitingField() : undefined;
  return { ev, ...home, waiting };
}
