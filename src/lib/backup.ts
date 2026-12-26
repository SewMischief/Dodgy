// One file with everything on this iPad: layouts, events, tournaments, matches, Library, notes, photos, and
// settings. Made on demand (Your profile › Back up everything) and restored from the same place. Nothing is sent
// anywhere: the file goes wherever you save or share it.
import { clear, entries, get, setMany } from 'idb-keyval';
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

/** clips: false leaves the voice clips' audio out for a smaller file (their notes and words stay). */
export async function backupFile({ clips = true, field = false } = {}): Promise<File> {
  const all = (await entries()) as Array<[IDBValidKey, unknown]>;
  const kept = all.filter(([k]) => typeof k === 'string' && !skip(k)) as Array<[string, unknown]>;
  const idb = clips ? kept : withoutClips(kept);
  const local = localPart(localStorage);
  const data: BackupFile = { dodgy: 'backup', v: 1, at: Date.now(), made: made(), ...(field && { field: true as const }), idb, local };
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
    idb: [...keepBackups, ['backup:before-restore', before], ...f.idb] as Array<[IDBValidKey, unknown]>,
    removeLocal: Object.keys(nowLocal).filter((k) => !(k in local)),
    local,
  };
}

/** Puts the device back exactly as the backup was. Archive keeps an "Undo last restore" button. */
export async function restoreBackup(f: BackupFile): Promise<void> {
  const plan = restorePlan((await entries()) as Array<[IDBValidKey, unknown]>, localPart(localStorage), f);
  await clear();
  await setMany(plan.idb);
  for (const k of plan.removeLocal) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(plan.local)) localStorage.setItem(k, v);
}

/** The iPad as it was just before the last restore, if there was one. */
export async function beforeRestore(): Promise<BackupFile | undefined> {
  return (await get('backup:before-restore')) as BackupFile | undefined;
}
