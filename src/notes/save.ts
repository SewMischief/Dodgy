// Saves quick notes where they belong: with their layout, team, or player, or on the general list. An open page has the
// newest copy of its own notes, so its notes go through it; the rest go straight to what's saved on this device.
import { get, keys } from 'idb-keyval';
import { loadLayout, saveLayout } from '../lib/store';
import type { LayoutNote } from '../lib/types';
import { keep, waitingIn } from '../track/unsaved';
import { withNote } from './about';
import { fileWithNote } from './teamNotes';
import { notesHere, samePlace, type NotePlace } from './box';

/** Notes about nothing in particular. They stay on this device. */
const GENERAL = 'notes:general';
/** Before the id of one that waits for room (track/unsaved.ts). Never "note:", which is Scout's (gameNotesStore.ts). */
const WAITS = GENERAL + ':';
export const loadGeneral = async () => waitingIn<LayoutNote>(WAITS).reduce((l, n) => withNote(l, n), ((await get(GENERAL)) as LayoutNote[] | undefined) ?? []);

let last: Promise<unknown> = Promise.resolve();
/** One at a time, so two notes never write over each other. */
export function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = last.then(job);
  last = mine.catch(() => {});
  return mine;
}

/** Through the open page, if it's one of its own notes. */
function onPage(n: LayoutNote, place?: NotePlace) {
  const h = notesHere();
  if (h && place && (samePlace(h.place, place) || ('team' in place && 'team' in h.place && place.team === h.place.team))) return h.put(n, 'team' in place ? place.player : undefined);
}
/** Adds or changes a note, and says whether it's in. If not, it waits for room, except on a field, which says so itself. One with no words is taken out. */
export const saveNote = (n: LayoutNote, place?: NotePlace): Promise<boolean> => onPage(n, place) ?? inTurn(() => write(n, place));
/** The same for a job that has its turn already. */
export const putNote = (n: LayoutNote, place?: NotePlace) => onPage(n, place) ?? write(n, place);

async function write(n: LayoutNote, place?: NotePlace): Promise<boolean> {
  if (!place) return keep(WAITS + n.id, n, { [GENERAL]: (l: LayoutNote[] = []) => withNote(l, n) });
  if ('layout' in place) {
    const l = await loadLayout(place.layout);
    if (l) await saveLayout({ ...l, notes: withNote(l.notes ?? [], n) });
    return true;
  }
  const { keepTeamFile, loadTeamFile } = await import('../track/teams');
  return keepTeamFile(fileWithNote(await loadTeamFile(place.team), place.player, n));
}

export const addWords = (text: string, said: string) => [text.trim(), said].filter(Boolean).join(' ');

/* The last words typed, kept at every key: a reload can come before they're saved. */
const DRAFT = 'dodgy:note-draft';
export interface Draft { note: LayoutNote; place?: NotePlace }
/** Before the id of a recording that isn't written down yet (talk.ts). */
export const TALK = 'notes:talk:';
export function keepDraft(note: LayoutNote, place?: NotePlace) {
  try {
    localStorage.setItem(DRAFT, JSON.stringify({ note, place }));
  } catch {
    /* private mode or full: the note still saves a moment later */
  }
}
/** The note is in, or on its way: it gets a second to land. A newer draft is left alone. */
export function dropDraft(note: LayoutNote) {
  window.setTimeout(() => {
    const d = readDraft();
    if (d?.note.id === note.id && d.note.text === note.text) localStorage.removeItem(DRAFT);
  }, 1000);
}
/** A note got words from outside its box. A draft of it without them would take them out at the next start. */
export function redraft(note: LayoutNote, place?: NotePlace) {
  if (readDraft()?.note.id === note.id) keepDraft(note, place);
}
function readDraft(): Draft | undefined {
  try {
    return JSON.parse(localStorage.getItem(DRAFT) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}
/** At startup, once the open page has its own notes loaded: saves words a reload cut off, typed or said. */
export function saveDraft() {
  const d = readDraft();
  window.setTimeout(async () => {
    if (d && (await saveNote({ ...d.note, edited: Date.now() }, d.place))) dropDraft(d.note);
    const left = (await keys()).map(String).filter((k) => k.startsWith(TALK));
    if (left.length) await (await import('./talk')).writeLeft(left, d);
  }, 1500);
}
