// Saves game notes on this device (IndexedDB). Audio is kept as a data URL string, so backups and Close out packs
// carry it as plain text with no special handling.
import { del, get, getMany, set } from 'idb-keyval';
import { newId } from '../lib/store';
import { NOTES_INDEX, clipKey, type GameNote, type PackedNote } from './gameNotes';

export async function listNotes(): Promise<GameNote[]> {
  return ((await get(NOTES_INDEX)) as GameNote[] | undefined) ?? [];
}

async function update(fn: (all: GameNote[]) => GameNote[]): Promise<void> {
  await set(NOTES_INDEX, fn(await listNotes()));
}

/** Saves a note, and its audio for a clip (saved first, so a note never points at missing audio). */
export async function addNote(n: Omit<GameNote, 'id'>, audio?: string): Promise<GameNote> {
  const note = { ...n, id: newId() } as GameNote;
  if (audio) await set(clipKey(note.id), audio);
  await update((all) => [...all, note]);
  return note;
}

export const patchNote = (id: string, p: Partial<GameNote>) => update((all) => all.map((n) => (n.id === id ? { ...n, ...p } : n)));

export async function deleteNote(id: string): Promise<void> {
  await del(clipKey(id));
  await update((all) => all.filter((n) => n.id !== id));
}

/** A deleted game's notes and recordings. */
export async function deleteGameNotes(matchIds: Iterable<string>): Promise<void> {
  const ids = new Set(matchIds);
  const out = (await listNotes()).filter((n) => ids.has(n.matchId));
  await Promise.all(out.map((n) => del(clipKey(n.id))));
  if (out.length) await update((all) => all.filter((n) => !ids.has(n.matchId)));
}

export const clipAudio = (id: string) => get(clipKey(id)) as Promise<string | undefined>;

/** Clears clips' audio from this device (their notes and words stay). */
export async function clearAudio(ids: string[]): Promise<void> {
  for (const id of ids) await del(clipKey(id));
  const gone = new Set(ids);
  await update((all) => all.map((n) => (gone.has(n.id) ? { ...n, cleared: true } : n)));
}

/** For Close out: a set of games' notes with their audio. */
export async function packNotes(matchIds: string[]): Promise<PackedNote[]> {
  const ids = new Set(matchIds);
  const notes = (await listNotes()).filter((n) => ids.has(n.matchId));
  const audio = await getMany(notes.map((n) => clipKey(n.id)));
  return notes.map((note, i) => ({ note, audio: (audio[i] as string | undefined) ?? undefined }));
}

/** After a Close out reads back whole: its clips are safe in the archive. */
export const markPacked = (ids: string[]) => update((all) => all.map((n) => (ids.includes(n.id) ? { ...n, packed: true } : n)));
/** Before a Reopen drops the pack: this device's copy of each clip is the only one again. */
export const markUnpacked = (ids: string[]) => update((all) => all.map((n) => (ids.includes(n.id) ? { ...n, packed: undefined } : n)));

/** Reopen or import of a pack: puts back notes this device doesn't have, and audio it cleared. */
export async function restoreNotes(list: PackedNote[]): Promise<void> {
  const have = new Map((await listNotes()).map((n) => [n.id, n]));
  const add: GameNote[] = [];
  for (const { note, audio } of list) {
    const mine = have.get(note.id);
    if (audio && (!mine || mine.cleared)) await set(clipKey(note.id), audio);
    if (!mine) add.push(note);
  }
  await update((all) => [...all.map((n) => (n.cleared && list.some((x) => x.note.id === n.id && x.audio) ? { ...n, cleared: undefined } : n)), ...add]);
}
