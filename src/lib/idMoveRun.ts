// Reads what the ID move needs from this device (Plan B step 4). Read only.
import { del, entries, get, set } from 'idb-keyval';
import { loadAllEvents } from '../events/store';
import { loadTeams } from '../library/store';
import { listLayouts, loadLayout, newId } from './store';
import { loadTournaments } from '../track/store';
import type { TeamFile } from '../track/teams';
import { applyPlan, planIds, type IdFiles, type IdInput, type IdPlan } from './idMove';
import type { Tournament } from '../track/types';
import type { LibraryTeam } from '../library/types';
import type { Layout } from './types';

const FILE = 'track:teamfile:';

export async function idInput(): Promise<IdInput> {
  const [tours, library, events, summaries, all] = await Promise.all([loadTournaments(), loadTeams(), loadAllEvents(), listLayouts(), entries()]);
  const layouts = [];
  for (const s of summaries) {
    const l = await loadLayout(s.id);
    if (l) layouts.push({ id: l.id, name: l.name, eventId: l.eventId, eventName: l.event?.name });
  }
  const files = all
    .filter(([k]) => typeof k === 'string' && k.startsWith(FILE) && !k.startsWith(FILE + 'id:'))
    .map(([k, v]) => ({ key: String(k).slice(FILE.length), players: Object.keys((v as TeamFile).players ?? {}) }));
  return { tours, library, files, events, layouts };
}

/** The dry run: what the move would do on this device, changing nothing. */
export async function dryRun(): Promise<IdPlan> {
  return planIds(await idInput(), newId);
}

const K_TOURS = 'track:tournaments';
const K_TEAMS = 'library:teams';
export const PRE_IDS = 'backup:pre-ids-v1';

interface PreIds {
  at: number;
  tours: Tournament[];
  library: LibraryTeam[];
  files: IdFiles;
  layouts: Array<{ id: string; name?: string }>;
}

/**
 * The move (Plan B step 4). A safety copy is saved first (and kept from the first try if a try stops part way),
 * then everything is worked out in memory and written. Running it again is safe: it only links what isn't yet.
 */
export async function moveIds(): Promise<IdPlan> {
  const input = await idInput();
  const plan = planIds(input, newId);
  const raw = await entries();
  const files: IdFiles = {};
  for (const [k, v] of raw) if (typeof k === 'string' && k.startsWith(FILE)) files[k.slice(FILE.length)] = v as IdFiles[string];
  const allTours = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  const library = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  const out = applyPlan(plan, { tours: allTours, library, files, events: input.events });
  if (!(await get(PRE_IDS))) {
    const layouts = [];
    for (const l of out.layoutNames) layouts.push({ id: l.id, name: ((await get(`layout:${l.id}`)) as Layout | undefined)?.event?.name });
    const pre: PreIds = { at: Date.now(), tours: allTours, library, files, layouts };
    await set(PRE_IDS, pre);
  }
  await set(K_TEAMS, out.library);
  await set(K_TOURS, out.tours);
  for (const [k, f] of Object.entries(out.write)) await set(FILE + k, f);
  for (const k of out.drop) await del(FILE + k);
  for (const l of out.layoutNames) {
    const lay = (await get(`layout:${l.id}`)) as Layout | undefined;
    if (lay) await set(`layout:${l.id}`, { ...lay, event: { ...lay.event, name: l.name } });
  }
  return plan;
}

/** Puts teams, players, pages, and event names back exactly as they were before the move. */
export async function undoIds(): Promise<void> {
  const pre = (await get(PRE_IDS)) as PreIds | undefined;
  if (!pre) throw new Error('The safety copy from before the ID move isn’t on this device.');
  await set(K_TOURS, pre.tours);
  await set(K_TEAMS, pre.library);
  for (const [k, f] of Object.entries(pre.files)) await set(FILE + k, f);
  for (const [k] of await entries()) if (typeof k === 'string' && k.startsWith(FILE) && !(k.slice(FILE.length) in pre.files)) await del(k);
  for (const l of pre.layouts) {
    const lay = (await get(`layout:${l.id}`)) as Layout | undefined;
    if (lay) await set(`layout:${l.id}`, { ...lay, event: { ...lay.event, name: l.name } });
  }
}
