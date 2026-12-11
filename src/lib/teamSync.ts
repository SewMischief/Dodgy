import type { LayoutNote, NoteAuthor } from './types';
import { FIREBASE_CONFIG, ONLINE_ENABLED, type FirebaseWebConfig } from './firebaseConfig';

// Online mode: team notes sync by themselves through a free Firebase database.
// Firebase keeps its own copy on the iPad, so notes written with no signal are sent
// as soon as the internet is back. The file sharing in the Notes sheet still works as a backup.
//
// Notes are stored at teams/{team code}/notes/{note id}, tagged with the layout name,
// so everyone with the same team code and the same layout name sees the same team notes.

/** Local test database (npm run dev with VITE_FIRESTORE_EMULATOR=127.0.0.1:8080). */
const EMULATOR = import.meta.env.VITE_FIRESTORE_EMULATOR as string | undefined;

function config(): FirebaseWebConfig | null {
  if (EMULATOR) return { apiKey: 'demo', authDomain: 'demo-dodgy.firebaseapp.com', projectId: 'demo-dodgy', appId: 'demo' };
  return ONLINE_ENABLED ? FIREBASE_CONFIG : null;
}

export const onlineReady = (): boolean => !!config();

export type SyncStatus = 'off' | 'connecting' | 'synced' | 'sending' | 'waiting' | 'error';

export const STATUS_TEXT: Record<SyncStatus, string> = {
  off: 'Online is off. Team notes only travel by file.',
  connecting: 'Connecting…',
  synced: 'Up to date with the team',
  sending: 'Sending your notes…',
  waiting: 'No internet right now. Notes will sync when it comes back.',
  error: "Couldn't reach the team notes. Check the team code.",
};

/** Team codes are at least 8 letters or numbers; spaces and case don't matter. */
export const cleanTeamCode = (s: string): string => s.toLowerCase().replace(/[^a-z0-9-]/g, '');
export const teamCodeOk = (s: string | undefined): boolean => !!s && cleanTeamCode(s).length >= 8;

export function makeTeamCode(): string {
  const words = ['uprising', 'dodgy', 'snake', 'dorito', 'temple', 'cake', 'wedge', 'pin'];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  return `${w}-${n}`;
}

/** Notes on the same layout name sync together. */
export const layoutKey = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);

/** A team note as stored online. Deleted notes stay as a tiny marker so the delete reaches everyone. */
export interface RemoteNote {
  id: string;
  text: string;
  at: number;
  done?: boolean;
  by?: NoteAuthor;
  edited?: number;
  deleted?: boolean;
}

type Fs = typeof import('firebase/firestore');
let ready: Promise<{ fs: Fs; db: import('firebase/firestore').Firestore }> | null = null;

function open() {
  const cfg = config();
  if (!cfg) return Promise.reject(new Error('Online is not set up yet'));
  ready ??= (async () => {
    const [{ initializeApp }, fs] = await Promise.all([import('firebase/app'), import('firebase/firestore')]);
    const app = initializeApp(cfg);
    let db: import('firebase/firestore').Firestore;
    try {
      // Keeps a copy on the iPad and queues writes made with no signal.
      db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache(), ignoreUndefinedProperties: true });
    } catch {
      db = fs.initializeFirestore(app, { localCache: fs.memoryLocalCache(), ignoreUndefinedProperties: true });
    }
    if (EMULATOR) {
      const [host, port] = EMULATOR.split(':');
      fs.connectFirestoreEmulator(db, host, Number(port));
    }
    return { fs, db };
  })();
  return ready;
}

const notesPath = (team: string) => ['teams', cleanTeamCode(team), 'notes'] as const;

/**
 * Listens to the team notes for one layout. onNotes gets every team note (and delete marker)
 * each time something changes; onStatus tells the Notes sheet what to show.
 * Returns a function that stops listening.
 */
export function watchTeamNotes(
  team: string,
  layoutName: string,
  onNotes: (notes: RemoteNote[], fromServer: boolean) => void,
  onStatus: (s: SyncStatus) => void,
): () => void {
  let stop: (() => void) | null = null;
  let closed = false;
  onStatus('connecting');
  open()
    .then(({ fs, db }) => {
      if (closed) return;
      const q = fs.query(fs.collection(db, ...notesPath(team)), fs.where('layout', '==', layoutKey(layoutName)));
      stop = fs.onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as Omit<RemoteNote, 'id'>), id: d.id }));
          onNotes(list, !snap.metadata.fromCache);
          onStatus(snap.metadata.fromCache || !navigator.onLine ? 'waiting' : snap.metadata.hasPendingWrites ? 'sending' : 'synced');
        },
        () => onStatus('error'),
      );
    })
    .catch(() => onStatus('error'));
  return () => {
    closed = true;
    stop?.();
  };
}

function toRemote(layoutName: string, n: LayoutNote) {
  return { layout: layoutKey(layoutName), text: n.text, at: n.at, done: !!n.done, by: n.by ?? null, edited: n.edited ?? n.at, deleted: false };
}

/** Sends new or changed team notes. Works offline too: Firebase sends them later. */
export async function sendTeamNotes(team: string, layoutName: string, notes: LayoutNote[]): Promise<void> {
  if (!notes.length) return;
  const { fs, db } = await open();
  const batch = fs.writeBatch(db);
  for (const n of notes) batch.set(fs.doc(db, ...notesPath(team), n.id), toRemote(layoutName, n));
  await batch.commit();
}

/** Marks team notes as deleted for everyone. */
export async function deleteTeamNotes(team: string, layoutName: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { fs, db } = await open();
  const batch = fs.writeBatch(db);
  for (const id of ids) batch.set(fs.doc(db, ...notesPath(team), id), { layout: layoutKey(layoutName), text: '', at: Date.now(), deleted: true, edited: Date.now() });
  await batch.commit();
}

/** What changed in the team notes between two versions of the list. */
export function teamDiff(before: LayoutNote[], after: LayoutNote[]): { changed: LayoutNote[]; removed: string[] } {
  const old = new Map(before.filter((n) => n.team).map((n) => [n.id, n]));
  const now = after.filter((n) => n.team);
  const changed = now.filter((n) => {
    const o = old.get(n.id);
    return !o || o.text !== n.text || !!o.done !== !!n.done;
  });
  const keep = new Set(now.map((n) => n.id));
  const removed = [...old.keys()].filter((id) => !keep.has(id));
  return { changed, removed };
}

/** Folds the online team notes into this iPad's notes. Personal notes are never touched. */
export function applyRemote(local: LayoutNote[], remote: RemoteNote[]): LayoutNote[] {
  const byId = new Map(local.map((n) => [n.id, n]));
  let changed = false;
  for (const r of remote) {
    const mine = byId.get(r.id);
    if (r.deleted) {
      if (mine?.team) {
        byId.delete(r.id);
        changed = true;
      }
      continue;
    }
    if (mine && !mine.team) continue;
    const rEdited = r.edited ?? r.at;
    if (mine && (mine.edited ?? mine.at) > rEdited) continue;
    if (mine && mine.text === r.text && !!mine.done === !!r.done) continue;
    byId.set(r.id, { id: r.id, text: r.text, at: r.at, done: !!r.done || undefined, team: true, by: r.by ?? undefined, edited: rEdited });
    changed = true;
  }
  if (!changed) return local;
  return [...byId.values()].sort((a, b) => a.at - b.at);
}

export interface SyncResult {
  layouts: number;
  got: number;
  sent: number;
}

/**
 * The Sync button: checks every layout on this iPad against the team's online notes.
 * Brings in what teammates added, changed or deleted, and sends what this iPad has that they don't.
 * Throws 'offline' when there's no internet.
 */
export async function syncAllLayouts(team: string): Promise<SyncResult> {
  if (!navigator.onLine) throw new Error('offline');
  const { listLayouts, loadLayout, saveLayout } = await import('./store');
  const { fs, db } = await open();
  const res: SyncResult = { layouts: 0, got: 0, sent: 0 };
  for (const s of await listLayouts()) {
    const l = await loadLayout(s.id);
    if (!l) continue;
    res.layouts++;
    const q = fs.query(fs.collection(db, ...notesPath(team)), fs.where('layout', '==', layoutKey(l.name)));
    let snap: import('firebase/firestore').QuerySnapshot;
    try {
      snap = await fs.getDocsFromServer(q);
    } catch {
      throw new Error('offline');
    }
    const remote = snap.docs.map((d) => ({ ...(d.data() as Omit<RemoteNote, 'id'>), id: d.id }));
    const before = l.notes ?? [];
    const after = applyRemote(before, remote);
    if (after !== before) {
      const old = new Map(before.map((n) => [n.id, n]));
      res.got += after.filter((n) => old.get(n.id) !== n).length + Math.max(0, before.length - after.length);
      await saveLayout({ ...l, notes: after });
    }
    const there = new Map(remote.map((r) => [r.id, r]));
    const toSend = after.filter((n) => {
      if (!n.team) return false;
      const r = there.get(n.id);
      return !r || (!r.deleted && (n.edited ?? n.at) > (r.edited ?? r.at));
    });
    if (toSend.length) {
      await sendTeamNotes(team, l.name, toSend);
      res.sent += toSend.length;
    }
  }
  return res;
}

/** Asks the iPad to fetch the newest version of the app; it reloads by itself if there is one. */
export async function checkAppUpdate(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch {
    /* no update check offline */
  }
}
