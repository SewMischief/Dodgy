import { listEvents, liveEvent, loadEvent } from './store';
import { CURRENT_EVENT, leadEvent } from './pick';
import type { DodgyEvent } from './types';

/** Home's event: the Live one, else the one being set up next (picked last, else the newest), never a closed one. */
export async function homeEvent(): Promise<{ ev: DodgyEvent | null; live: boolean }> {
  const live = await liveEvent().catch(() => undefined);
  if (live) return { ev: live, live: true };
  const lead = leadEvent(await listEvents(), localStorage.getItem(CURRENT_EVENT));
  const ev = lead && lead.status !== 'closed' ? ((await loadEvent(lead.id)) ?? null) : null;
  return { ev, live: false };
}
