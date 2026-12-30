// Saves game notes on this device (IndexedDB). Audio is kept as a data URL string, so backups and Close out packs
// carry it as plain text with no special handling.
import { del, get, getMany, keys, promisifyRequest, set, update as change } from 'idb-keyval';
import { newId } from '../lib/store';
import { NOTES_INDEX, clipKey, type GameNote, type PackedNote } from './gameNotes';
import { box } from './store';
import { forget, keep, waitingFor, waitingIn } from './unsaved';

/** A new note with its sound, and what changed about it since, or only that for one saved before. */
interface Late {
  id: string;
  note?: GameNote;
  audio?: string;
  changes?: Partial<GameNote>;
}
const LATE = 'note:';
const withLate = (all: GameNote[], { id, note, changes }: Late) => [...all, ...(note && !all.some((n) => n.id === id) ? [note] : [])].map((n) => (n.id === id ? { ...n, ...changes } : n));

export async function listNotes(): Promise<GameNote[]> {
  return waitingIn<Late>(LATE).reduce(withLate, ((await get(NOTES_INDEX)) as GameNote[] | undefined) ?? []);
}

/** In one step, so a note saved while another changes isn't lost. */
const update = (fn: (all: GameNote[]) => GameNote[]) => change<GameNote[]>(NOTES_INDEX, (all) => fn(all ?? []));

/** Saves a note and its audio in one step, so closing Dodgy in the middle never leaves one without the other. With no room for it, it waits (unsaved.ts). */
const save = (late: Late) =>
  keep(LATE + late.id, late, () =>
    box('readwrite', (store) => {
      if (late.audio) store.put(late.audio, clipKey(late.id));
      const all = store.get(NOTES_INDEX) as IDBRequest<GameNote[] | undefined>;
      all.onsuccess = () => store.put(withLate(all.result ?? [], late), NOTES_INDEX);
      return promisifyRequest(store.transaction);
    }),
  );

/** Saves a note, with its audio for a clip. */
export async function addNote(n: Omit<GameNote, 'id'>, audio?: string): Promise<GameNote> {
  const note = { ...n, id: newId() } as GameNote;
  await save({ id: note.id, note, audio });
  return note;
}

const lateFor = (id: string) => waitingFor<Late>(LATE + id);

export const patchNote = (id: string, p: Partial<GameNote>) => {
  const late = lateFor(id);
  return save({ id, ...late, changes: { ...late?.changes, ...p } });
};

/** A deleted game's notes and recordings. */
export async function deleteGameNotes(matchIds: Iterable<string>): Promise<void> {
  const ids = new Set(matchIds);
  const out = (await listNotes()).filter((n) => ids.has(n.matchId));
  for (const n of out) forget(LATE + n.id);
  await Promise.all(out.map((n) => del(clipKey(n.id))));
  if (out.length) await update((all) => all.filter((n) => !ids.has(n.matchId)));
}

export const clipAudio = async (id: string) => lateFor(id)?.audio ?? ((await get(clipKey(id))) as string | undefined);

/** Clears clips' audio from this device (their notes and words stay). */
export async function clearAudio(ids: string[]): Promise<void> {
  for (const id of ids) {
    const late = lateFor(id);
    if (late?.audio) await save({ ...late, audio: undefined, changes: { ...late.changes, cleared: true } });
    await del(clipKey(id));
  }
  const gone = new Set(ids);
  await update((all) => all.map((n) => (gone.has(n.id) ? { ...n, cleared: true } : n)));
}

/** For Close out: a set of games' notes with their audio. `packed`: audio a pack already has, by note id. */
export async function packNotes(matchIds: string[], packed: ReadonlyMap<string, string> = new Map()): Promise<PackedNote[]> {
  const ids = new Set(matchIds);
  const notes = (await listNotes()).filter((n) => ids.has(n.matchId));
  const rest = notes.filter((n) => !packed.has(n.id));
  const read = await getMany<string | undefined>(rest.map((n) => clipKey(n.id)));
  const audio = new Map(rest.map((n, i) => [n.id, lateFor(n.id)?.audio ?? read[i]]));
  return notes.map((note) => ({ note, audio: packed.get(note.id) ?? audio.get(note.id) }));
}

/** After a Close out reads back whole: its clips are safe in the archive. */
export const markPacked = (ids: string[]) => update((all) => all.map((n) => (ids.includes(n.id) ? { ...n, packed: true } : n)));
/** Before a Reopen drops the pack: this device's copy of each clip is the only one again. */
export const markUnpacked = (ids: string[]) => update((all) => all.map((n) => (ids.includes(n.id) ? { ...n, packed: undefined } : n)));

/** Reopen or import of a pack: puts back notes and audio this device doesn't have. */
export async function restoreNotes(list: PackedNote[]): Promise<void> {
  const have = new Set((await listNotes()).map((n) => n.id));
  const here = new Set(await keys());
  const add: GameNote[] = [];
  for (const { note, audio } of list) {
    if (audio && !here.has(clipKey(note.id))) await set(clipKey(note.id), audio);
    if (!have.has(note.id)) add.push(note);
  }
  await update((all) => [...all.map((n) => (n.cleared && list.some((x) => x.note.id === n.id && x.audio) ? { ...n, cleared: undefined } : n)), ...add]);
}
