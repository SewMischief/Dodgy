import { listEvents, liveEvent, loadEvent } from './store';
import { CURRENT_EVENT, leadEvent } from './pick';
import type { DodgyEvent } from './types';
import { defaultIn } from '../lib/defaultLayout';
import { listLayouts } from '../lib/store';

/** Home's event: the Live one, else the one being set up next (picked last, else the newest), never a closed one. */
export async function homeEvent(): Promise<{ ev: DodgyEvent | null; live: boolean }> {
  const live = await liveEvent().catch(() => undefined);
  if (live) return { ev: live, live: true };
  const lead = leadEvent(await listEvents(), localStorage.getItem(CURRENT_EVENT));
  const ev = lead && lead.status !== 'closed' ? ((await loadEvent(lead.id)) ?? null) : null;
  return { ev, live: false };
}

export interface HomeField {
  ev: DodgyEvent | null;
  /** The layout Home shows and Plan opens: the default one, else the event's main one. */
  field?: string;
  /** What to call it: the default layout's name, else the event's. */
  name?: string;
}

export async function homeField(): Promise<HomeField> {
  const [{ ev }, layouts] = await Promise.all([homeEvent().catch(() => ({ ev: null })), listLayouts()]);
  const picked = defaultIn(layouts);
  return { ev, field: picked?.id ?? ev?.layoutIds[0], name: picked?.name ?? ev?.name };
}
