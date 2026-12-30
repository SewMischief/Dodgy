// What's said in a quick note stays on this device until its words are in the note. Until Dec 30 it was only in memory,
// so closing Dodgy while it said "Writing it down…" lost it. Now the next start writes it down.
import { del, get, set } from 'idb-keyval';
import { forget, keep } from '../track/unsaved';
import { noteOpen, samePlace, type NotePlace } from './box';
import { addWords, saveNote, TALK, type Draft } from './save';

interface Talk extends Draft {
  /** Names that may be said. */
  names: string[];
  audio: string;
  /** How many starts have listened to it. */
  tries?: number;
}
const TRIES = 3;
const GAVE_UP = '(Couldn’t write down what was said.)';

/** Keeps a recording, and gives back what to do once its words are in. With no room for it, it waits (unsaved.ts). */
export async function keepTalk(talk: Talk): Promise<() => Promise<void>> {
  // They're written down in the order they were said.
  const key = `${TALK}${Date.now()}:${talk.note.id}`;
  await keep(key, talk, { [key]: talk });
  return () => written(key);
}
function written(key: string) {
  forget(key);
  return del(key);
}

/** At startup: writes down what Dodgy was closed on. `typed` is the note as it was in the box then. */
export async function writeLeft(keys: string[], typed?: Draft) {
  const [{ hear, voiceOnPhone }, { allNotes }] = await Promise.all([import('../track/listen'), import('./all')]);
  if (!(await voiceOnPhone())) return;
  for (const key of keys) {
    const t = await get<Talk>(key);
    if (!t) continue;
    const tries = (t.tries ?? 0) + 1;
    // Counted first: listening may be what closes Dodgy, and that can't go on at every start.
    await set(key, { ...t, tries });
    const listen = async () => (await hear(await (await fetch(t.audio)).blob(), t.names)).text.trim();
    const said = tries > TRIES ? GAVE_UP : await listen().catch(() => undefined);
    if (said === undefined) continue;
    // An open note box would save over them.
    while (noteOpen()) await new Promise((done) => setTimeout(done, 500));
    // Another window wrote it down meanwhile.
    if (!(await get(key))) continue;
    const at = typed?.note.id === t.note.id ? typed : t;
    // As it's saved now. A copy of a field has the same notes, so first where it was made.
    const saved = (await allNotes([])).filter((r) => r.note.id === t.note.id);
    const now = saved.find((r) => samePlace(r.to as NotePlace, at.place)) ?? saved[0];
    const { note, place } = now ? { note: now.note, place: now.to as NotePlace | undefined } : at;
    if (note.text.includes(said) || (await saveNote({ ...note, text: addWords(note.text, said), edited: Date.now() }, place))) await written(key);
  }
}
