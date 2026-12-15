// Watcher copies brought in by Import (Plan B step 8), kept on this device. Dropping a watcher from one game and
// handling a team note (kept or dismissed) are remembered, and can be undone.
import { get, set } from 'idb-keyval';
import { withCopy } from './combine';
import { checkCopy, type WatchCopy } from './copy';

const K_COPIES = 'watch:copies';
const K_DROPPED = 'watch:dropped';
const K_HANDLED = 'watch:handled';

export const listCopies = async () => ((await get(K_COPIES)) as WatchCopy[] | undefined) ?? [];

/** Brings in one watcher's copy, checked first. A newer copy from the same phone replaces the older one. */
export async function addCopy(text: string): Promise<WatchCopy> {
  const c = JSON.parse(text) as unknown;
  if (!checkCopy(c)) throw new Error('That watcher file is damaged or too big, so it was left out.');
  await set(K_COPIES, withCopy(await listCopies(), c));
  return c;
}

export const dropKey = (ev: string, g: number) => `${ev}|${g}`;
/** Watchers left out of each game's combine, by dropKey. */
export const loadDropped = async () => ((await get(K_DROPPED)) as Record<string, string[]> | undefined) ?? {};
/** Leaves one watcher's copy out of a game's combine, or adds it back. */
export async function setDropped(ev: string, g: number, dev: string, drop: boolean): Promise<void> {
  const all = await loadDropped();
  const k = dropKey(ev, g);
  const now = (all[k] ?? []).filter((d) => d !== dev);
  await set(K_DROPPED, { ...all, [k]: drop ? [...now, dev] : now });
}

/** A team note from a watcher, by phone and time. */
export const noteId = (dev: string, at: number) => `${dev}|${at}`;
export const loadHandled = async () => ((await get(K_HANDLED)) as string[] | undefined) ?? [];
export async function setHandled(id: string, handled = true): Promise<void> {
  const all = (await loadHandled()).filter((x) => x !== id);
  await set(K_HANDLED, handled ? [...all, id] : all);
}
