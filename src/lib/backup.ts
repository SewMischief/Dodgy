// One file with everything on this iPad: layouts, events, tournaments, matches, Library, notes, photos, and
// settings. Made on demand (Your profile › Back up everything) and restored from the same place. Nothing is sent
// anywhere: the file goes wherever you save or share it.
import { createStore, entries, get, promisifyRequest } from 'idb-keyval';
import { checkMade, made, type Made } from './version.ts';
import { withoutClips } from '../track/gameNotes.ts';

export interface BackupFile {
  dodgy: 'backup';
  v: 1;
  at: number;
  /** Which Dodgy made it (missing on backups from before Plan B step 1). */
  made?: Made;
  /** Field Day's own backup. The two apps keep separate data, and a restore replaces everything, so neither opens the other's. */
  field?: true;
  idb: Array<[string, unknown]>;
  local: Record<string, string>;
}

/** Caches and older safety copies: not needed in a backup (they rebuild or are backups themselves). */
const skip = (k: string) => k === 'bunker-icons' || k.startsWith('backup:');

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const PICTURE = 'dodgy:blob';

/** Pictures kept as files (Home's own background) turn into nothing in a text file, so they go in as data URLs. */
export async function toText(v: unknown): Promise<unknown> {
  if (v instanceof Blob) {
    const bytes = new Uint8Array(await v.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { [PICTURE]: `data:${v.type};base64,${btoa(bin)}` };
  }
  return Array.isArray(v) && v.some((x) => x instanceof Blob) ? Promise.all(v.map(toText)) : v;
}

export function fromText(v: unknown): unknown {
  const url = isObj(v) && v[PICTURE];
  if (typeof url === 'string') {
    const comma = url.indexOf(',');
    return new Blob([Uint8Array.from(atob(url.slice(comma + 1)), (c) => c.charCodeAt(0))], { type: url.slice(5, url.indexOf(';')) });
  }
  return Array.isArray(v) && v.some((x) => isObj(x) && PICTURE in x) ? v.map(fromText) : v;
}

const allToText = (all: Array<[string, unknown]>) => Promise.all(all.map(async ([k, v]): Promise<[string, unknown]> => [k, await toText(v)]));

/** clips: false leaves the voice clips' audio out for a smaller file (their notes and words stay). late: what waits for room on this device. */
export async function backupFile({ clips = true, field = false, late = [] as Array<[string, unknown]> } = {}): Promise<File> {
  const all = [...new Map<IDBValidKey, unknown>([...(await entries()), ...late])];
  const kept = all.filter(([k]) => typeof k === 'string' && !skip(k)) as Array<[string, unknown]>;
  const idb = await allToText(clips ? kept : withoutClips(kept));
  const local = localPart(localStorage);
  const under = (key: string) => all.filter(([k]) => typeof k === 'string' && k.startsWith(key)).map(([, v]) => v);
  const data: BackupFile = { dodgy: 'backup', v: 1, at: Date.now(), made: made(under('track:breakouts:').flatMap((v) => (Array.isArray(v) ? v : [])), under('track:match:')), ...(field && { field: true as const }), idb, local };
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return new File([JSON.stringify(data)], `${field ? 'fieldday' : 'dodgy'}-backup-${day}.json`, { type: 'application/json' });
}

/** Reads a backup file without changing anything: what it holds, for the "Restore?" question. */
export function readBackup(text: string, field = false): { file: BackupFile; at: number; items: number } {
  const f = JSON.parse(text) as BackupFile;
  if (!f || f.dodgy !== 'backup' || !Array.isArray(f.idb)) throw new Error('This isn’t a backup file.');
  if (!!f.field !== field) throw new Error(`This backup is from ${f.field ? 'Field Day' : 'Dodgy'}. Restore it there.`);
  checkMade(f);
  return { file: f, at: f.at, items: f.idb.length };
}

/** Expenses used to open Spliit, and some devices still hold that group's link. Anyone with it can get in, so it stays out of backups. */
const SPLIIT_KEY = 'dodgy:spliit';

/** This device's own saved settings (localStorage keys starting "dodgy:"), minus where the app was left open and the Spliit link. */
export function localPart(store: Pick<Storage, 'length' | 'key' | 'getItem'>): Record<string, string> {
  const local: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith('dodgy:') && k !== 'dodgy:place' && k !== 'dodgy:track:screen' && k !== SPLIIT_KEY) local[k] = store.getItem(k) ?? '';
  }
  return local;
}

/**
 * What a restore writes, worked out without touching anything. The device is kept first as
 * 'backup:before-restore' (both stores, so undoing a restore brings its settings back too), older safety
 * copies stay, and the settings end up exactly as the file had them.
 */
export function restorePlan(now: Array<[IDBValidKey, unknown]>, nowLocal: Record<string, string>, f: BackupFile, at = Date.now()) {
  const safety = now.filter(([k]) => typeof k === 'string' && !skip(k)) as Array<[string, unknown]>;
  const keepBackups = now.filter(([k]) => typeof k === 'string' && k.startsWith('backup:') && k !== 'backup:before-restore');
  const before: BackupFile = { dodgy: 'backup', v: 1, at, ...(f.field && { field: true as const }), idb: safety, local: nowLocal };
  const local = Object.fromEntries(Object.entries(f.local ?? {}).filter(([k]) => k.startsWith('dodgy:')));
  return {
    idb: [...keepBackups, ['backup:before-restore', before], ...f.idb.map(([k, v]) => [k, fromText(v)])] as Array<[IDBValidKey, unknown]>,
    removeLocal: Object.keys(nowLocal).filter((k) => !(k in local)),
    local,
  };
}

function putSettings(remove: string[], add: Record<string, string>) {
  for (const k of remove) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(add)) localStorage.setItem(k, v);
}

/**
 * Puts the device back exactly as the backup was. It all goes in, or nothing changes: clearing and writing are one
 * step (one IndexedDB transaction), so running out of room partway leaves the device as it was.
 */
export async function restoreBackup(f: BackupFile): Promise<void> {
  const before = localPart(localStorage);
  try {
    const plan = restorePlan((await entries()) as Array<[IDBValidKey, unknown]>, before, f);
    putSettings(plan.removeLocal, plan.local);
    // The same store the rest of the app uses: Field Day has its own (src/field/idb.ts).
    await createStore(f.field ? 'dodgy-field' : 'keyval-store', 'keyval')('readwrite', (store) => {
      store.clear();
      try {
        for (const [k, v] of plan.idb) store.put(v, k);
      } catch (e) {
        store.transaction.abort();
        throw e;
      }
      return promisifyRequest(store.transaction);
    });
  } catch (cause) {
    putSettings(Object.keys(localPart(localStorage)), before);
    throw new Error('It couldn’t be restored, so nothing on this device was changed. It may be out of room: free some up, then try again.', { cause });
  }
}

/** The iPad as it was just before the last restore, if there was one, ready to be written as text. */
export async function beforeRestore(): Promise<BackupFile | undefined> {
  const b = (await get('backup:before-restore')) as BackupFile | undefined;
  return b && { ...b, idb: await allToText(b.idb) };
}
