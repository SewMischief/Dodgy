// What's said in a quick note stays on this device until its words are in the note. Until Dec 30 it was only in memory,
// so closing Dodgy while it said "Writing it down…" lost it. Now the next start writes it down.
import { del, get } from 'idb-keyval';
import { hear, voiceOnPhone } from '../track/listen';
import { forget, keep, waitingFor } from '../track/unsaved';
import { addWriting, noteOpen, notesHere, samePlace, type NotePlace } from './box';
import { addWords, dropDraft, inTurn, putNote, redraft, TALK, type Draft } from './save';

interface Talk extends Draft {
  /** Names that may be said. */
  names: string[];
  audio: string;
  /** The whole note with these words in, from just before it's saved. Once the note has it, they aren't added again. */
  text?: string;
}
const put = (key: string, t: Talk) => keep(key, t, { [key]: t });
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The words in a recording. Fails if it couldn't be listened to, which isn't the same as nothing said. */
export async function wordsIn(sound: Blob, names: string[]): Promise<string> {
  const { text, failed } = await hear(sound, names);
  if (failed) throw new Error('Couldn’t listen');
  return text.trim();
}

/** Keeps a recording. With no room for it, it waits (unsaved.ts). */
export async function keepTalk(talk: Talk) {
  // They're written down in the order they were said.
  const key = `${TALK}${Date.now()}:${talk.note.id}`;
  await put(key, talk);
  return {
    /** The box is about to save its words, and the note will be this. */
    landing: (text: string) => put(key, { ...talk, text }),
    /** The same with the box closed, as `last`. */
    add: (said: string, last: Draft) => putIn(key, talk, said, last),
    /** They're in, or there were none. */
    written: () => written(key),
  };
}

/** Before a recording's key, in settings: how many starts in a row ended while they listened to it. */
const TRIED = 'dodgy:';
function written(key: string) {
  forget(key);
  localStorage.removeItem(TRIED + key);
  return del(key);
}

/** How long each try leaves Dodgy alone first. After the last one, the note says that it didn't work. */
const TRIES = [0, 10_000, 60_000];
const GAVE_UP = '(Couldn’t write down what was said.)';

/**
 * What's said in a recording Dodgy was closed on, or undefined when that's for the next start.
 * Listening may be what closes Dodgy, on a phone short of memory, and that can't go on at every start. But a page swiped
 * away on an iPhone isn't told, so a quick look at Dodgy ends just like that. So after one, the next start listens later,
 * when a quick look is over. Being put away any other way doesn't count.
 */
async function listen(key: string, { audio, names }: Talk): Promise<string | undefined> {
  const tries = Number(localStorage.getItem(TRIED + key));
  if (tries >= TRIES.length) return GAVE_UP;
  if (tries) await pause(TRIES[tries]);
  const count = (on = document.visibilityState === 'visible') => {
    try {
      localStorage.setItem(TRIED + key, String(tries + Number(on)));
    } catch {
      /* no room: this try isn't counted */
    }
  };
  const over = new AbortController();
  const { signal } = over;
  count();
  document.addEventListener('visibilitychange', () => count(), { signal });
  addEventListener('pagehide', () => count(false), { signal });
  try {
    const said = await wordsIn(await (await fetch(audio)).blob(), names);
    localStorage.removeItem(TRIED + key);
    return said;
  } catch {
    return undefined;
  } finally {
    over.abort();
  }
}

/** A recording's note as it's saved now, and whether its words are in, from another window or just before Dodgy closed. */
async function look(key: string, last: Draft) {
  const { allNotes } = await import('./all');
  const [t, all] = await Promise.all([waitingFor<Talk>(key) ?? get<Talk>(key), allNotes([])]);
  const saved = all.filter((r) => r.note.id === last.note.id);
  // A copy of a field has the same notes, so first where it was made.
  const r = saved.find((r) => samePlace(r.to as NotePlace, last.place)) ?? saved[0];
  const place = r ? (r.to as NotePlace | undefined) : last.place;
  // An open page has the newest copy of its own notes.
  const here = notesHere();
  const note = (here && samePlace(here.place, place) && here.notes.find((n) => n.id === last.note.id)) || (r ?? last).note;
  return { note, place, done: !t || (!!t.text && note.text.includes(t.text)) };
}

/** Puts words in their note, and removes the recording. `last` is the note as its box had it. */
async function putIn(key: string, t: Talk, said: string, last: Draft) {
  let ok: boolean | undefined;
  do {
    // An open note box saves the note as it was when it opened. Once it's closed, the words go in, or in again.
    while (noteOpen()) await pause(500);
    // After what was typed last, and never two at once.
    ok = await inTurn(async () => {
      const { note, place, done } = await look(key, last);
      if (done) return;
      const next = { ...note, text: addWords(note.text, said), edited: Date.now() };
      await put(key, { ...t, text: next.text });
      redraft(next, place);
      const ok = await putNote(next, place);
      if (ok) dropDraft(next);
      return ok;
    });
  } while (ok && noteOpen());
  if (ok !== false) await written(key);
}

/** At startup: writes down what Dodgy was closed on. `typed` is the note that was in the box then. */
export async function writeLeft(keys: string[], typed?: Draft) {
  if (!(await voiceOnPhone())) return;
  for (const key of keys) {
    const t = await get<Talk>(key);
    if (!t) continue;
    const last = typed?.note.id === t.note.id ? typed : t;
    addWriting(1);
    try {
      const said = (await look(key, last)).done ? '' : await listen(key, t);
      if (said) await putIn(key, t, said, last);
      else if (said === '') await written(key);
    } finally {
      addWriting(-1);
    }
  }
}
