// One file with everything on this iPad: layouts, events, tournaments, matches, Library, notes, photos, and
// settings. Made on demand (Archive › Back up everything) and restored from the same place. Nothing is sent
// anywhere: the file goes wherever you save or share it.
import { clear, entries, get, setMany } from 'idb-keyval';

interface BackupFile {
  dodgy: 'backup';
  v: 1;
  at: number;
  idb: Array<[string, unknown]>;
  local: Record<string, string>;
}

/** Caches and older safety copies: not needed in a backup (they rebuild or are backups themselves). */
const skip = (k: string) => k === 'bunker-icons' || k.startsWith('backup:');

export async function backupFile(): Promise<File> {
  const all = (await entries()) as Array<[IDBValidKey, unknown]>;
  const idb = all.filter(([k]) => typeof k === 'string' && !skip(k)) as Array<[string, unknown]>;
  const local: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith('dodgy:') && k !== 'dodgy:track:screen') local[k] = localStorage.getItem(k) ?? '';
  }
  const data: BackupFile = { dodgy: 'backup', v: 1, at: Date.now(), idb, local };
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return new File([JSON.stringify(data)], `dodgy-backup-${day}.json`, { type: 'application/json' });
}

/** Reads a backup file without changing anything: what it holds, for the "Restore?" question. */
export function readBackup(text: string): { file: BackupFile; at: number; items: number } {
  const f = JSON.parse(text) as BackupFile;
  if (!f || f.dodgy !== 'backup' || !Array.isArray(f.idb)) throw new Error('This isn’t a Dodgy backup file.');
  return { file: f, at: f.at, items: f.idb.length };
}

/**
 * Puts the iPad back exactly as the backup was. What's here now is kept first as 'backup:before-restore', so a
 * restore can be undone by restoring that (Archive keeps the button).
 */
export async function restoreBackup(f: BackupFile): Promise<void> {
  const now = (await entries()) as Array<[IDBValidKey, unknown]>;
  const safety = now.filter(([k]) => typeof k === 'string' && !skip(k));
  const keepBackups = now.filter(([k]) => typeof k === 'string' && k.startsWith('backup:') && k !== 'backup:before-restore');
  await clear();
  await setMany([...keepBackups, ['backup:before-restore', { dodgy: 'backup', v: 1, at: Date.now(), idb: safety, local: {} }], ...f.idb]);
  for (const [k, v] of Object.entries(f.local ?? {})) if (k.startsWith('dodgy:')) localStorage.setItem(k, v);
}

/** The iPad as it was just before the last restore, if there was one. */
export async function beforeRestore(): Promise<BackupFile | undefined> {
  return (await get('backup:before-restore')) as BackupFile | undefined;
}
