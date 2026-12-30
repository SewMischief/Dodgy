// What's scouted while the device is out of room. Until Dec 30 Scout went on as if it were saved, and closing Dodgy lost
// all of it. Now what can't be saved waits here, the newest of each thing, and is tried again until it's in. Meanwhile
// Scout reads it from here, and says so (NOT_SAVED in lib/notSaved.ts) for as long as any of it waits. So do quick notes
// and what's typed on a team's page.
import { useSyncExternalStore } from 'react';
import { createStore, get, promisifyRequest } from 'idb-keyval';
import { wouldLose } from '../lib/wouldLose';

const AGAIN_MS = 5000;

/** What a save puts on the device, by key. A function gets what's there now, and gives what comes instead. */
export type Puts = Record<string, unknown>;

const box = createStore('keyval-store', 'keyval');
/** All of it in one step: it's all in, or none of it, and two at once don't undo each other. */
export const putAll = (puts: Puts): Promise<void> =>
  box('readwrite', (store) => {
    for (const [key, next] of Object.entries(puts)) {
      if (typeof next !== 'function') store.put(next, key);
      else {
        const now = store.get(key);
        now.onsuccess = () => store.put(next(now.result), key);
      }
    }
    return promisifyRequest(store.transaction);
  });

interface Wait {
  value: unknown;
  /** A function for what's kept somewhere else, like settings. */
  save: Puts | (() => void);
  /** It didn't go in, so far. */
  failed?: boolean;
  /** How many newer ones are on their way in from elsewhere (`saving`). It isn't tried again meanwhile, or it could go in over them. */
  newer?: number;
}
/** By what it is, like one game. What's on its way in is here too. */
const waiting = new Map<string, Wait>();
const seen = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let trying = false;

/** Something couldn't be saved, and still isn't. */
export const isUnsaved = () => [...waiting.values()].some((w) => w.failed);
const subscribe = (f: () => void) => {
  seen.add(f);
  return () => void seen.delete(f);
};
export const useUnsaved = () => useSyncExternalStore(subscribe, isUnsaved);

function tell() {
  // A new version of Dodgy waits too: its restart would lose this.
  wouldLose('unsaved', isUnsaved());
  seen.forEach((f) => f());
}

/** The newest of something, if it isn't in yet. */
export const waitingFor = <T>(key: string) => waiting.get(key)?.value as T | undefined;
/** The same for everything whose key starts like this. */
export const waitingIn = <T>(start: string) => [...waiting].filter(([key]) => key.startsWith(start)).map(([, w]) => w.value as T);

/** It was deleted, or something newer is in. */
export function forget(key: string) {
  if (waiting.delete(key)) tell();
}

/** Saves something now, and says whether it's in. If not, it's tried again until it is, or until there's a newer one. */
export function keep(key: string, value: unknown, save: Wait['save']): Promise<boolean> {
  const w: Wait = { value, save, failed: waiting.get(key)?.failed };
  waiting.set(key, w);
  return attempt(key, w);
}

async function attempt(key: string, w: Wait): Promise<boolean> {
  try {
    await (typeof w.save === 'function' ? w.save() : putAll(w.save));
  } catch {
    w.failed = true;
    timer ??= setTimeout(tryAgain, AGAIN_MS);
    tell();
    return false;
  }
  if (waiting.get(key) === w) forget(key);
  // There's room again, maybe for the rest too.
  void tryAgain();
  return true;
}

/** One at a time: what fits goes in, and the rest is tried again later. */
async function tryAgain() {
  clearTimeout(timer);
  timer = undefined;
  if (trying) return;
  trying = true;
  for (const [key, w] of [...waiting]) if (w.failed && !w.newer && waiting.get(key) === w) await attempt(key, w);
  trying = false;
  if (isUnsaved()) timer ??= setTimeout(tryAgain, AGAIN_MS);
}
// Back from making room, or about to be put away.
globalThis.document?.addEventListener('visibilitychange', () => void tryAgain());

/** For a save made anywhere else. What waited for the same thing until now is older, so once this is in, it's done with. */
export async function saving<T>(key: string, save: Promise<T>): Promise<T> {
  const was = waiting.get(key);
  if (!was) return save;
  was.newer = (was.newer ?? 0) + 1;
  try {
    const out = await save;
    if (waiting.get(key) === was) forget(key);
    return out;
  } finally {
    was.newer--;
  }
}

/** What waits, by the key it's saved under, for a backup of everything. */
export async function lateEntries(): Promise<Array<[string, unknown]>> {
  const late = new Map<string, unknown>();
  for (const { save } of waiting.values()) {
    if (typeof save === 'function') continue;
    for (const [key, next] of Object.entries(save)) late.set(key, typeof next === 'function' ? next(late.has(key) ? late.get(key) : await get(key)) : next);
  }
  return [...late];
}
