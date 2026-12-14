// Reads what the ID move needs from this device (Plan B step 4). Read only.
import { entries } from 'idb-keyval';
import { loadAllEvents } from '../events/store';
import { loadTeams } from '../library/store';
import { listLayouts, loadLayout, newId } from './store';
import { loadTournaments } from '../track/store';
import type { TeamFile } from '../track/teams';
import { planIds, type IdInput, type IdPlan } from './idMove';

const FILE = 'track:teamfile:';

export async function idInput(): Promise<IdInput> {
  const [tours, library, events, summaries, all] = await Promise.all([loadTournaments(), loadTeams(), loadAllEvents(), listLayouts(), entries()]);
  const layouts = [];
  for (const s of summaries) {
    const l = await loadLayout(s.id);
    if (l) layouts.push({ id: l.id, name: l.name, eventId: l.eventId, eventName: l.event?.name });
  }
  const files = all
    .filter(([k]) => typeof k === 'string' && k.startsWith(FILE))
    .map(([k, v]) => ({ key: String(k).slice(FILE.length), players: Object.keys((v as TeamFile).players ?? {}) }));
  return { tours, library, files, events, layouts };
}

/** The dry run: what the move would do on this device, changing nothing. */
export async function dryRun(): Promise<IdPlan> {
  return planIds(await idInput(), newId);
}
