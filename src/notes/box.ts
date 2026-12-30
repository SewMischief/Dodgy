// The quick note box (Goldy, Dec 26: "We should be able to add new notes easily, whenever they hit us"): whether it's
// open, what the note is about, and the page it's open on. Small on purpose: every page loads this.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { LayoutNote, NoteAbout } from '../lib/types';

function store<T>(first: T) {
  let now = first;
  const subs = new Set<() => void>();
  return {
    get: () => now,
    set: (v: T) => {
      now = v;
      subs.forEach((f) => f());
    },
    sub: (f: () => void) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
  };
}

/** Where a note is kept: with a layout, or with a team or player. Undefined = a general note. */
export type NotePlace = { layout: string } | { team: string; player?: string };
export const samePlace = (a?: NotePlace, b?: NotePlace) => JSON.stringify(a) === JSON.stringify(b);

/* A field has its own Dodgy button over the app's hidden one, each with a Note button: only the newest shows, so the box is never open twice. */
const buttons = store<symbol[]>([]);
export function useOnlyButton(): boolean {
  const [me] = useState(() => Symbol());
  useEffect(() => {
    buttons.set([...buttons.get(), me]);
    return () => buttons.set(buttons.get().filter((b) => b !== me));
  }, [me]);
  return useSyncExternalStore(buttons.sub, buttons.get).at(-1) === me;
}

/** What the open page tells the note box. */
export interface NotesHere {
  place: NotePlace;
  /** The page's own name: the layout, team, or player. */
  name: string;
  notes: LayoutNote[];
  /** What's picked on the page right now, so a new note starts out about it. */
  picked?: NoteAbout;
  /** Saves a note into the page, which has the newest copy, and says whether it's in. A note with no words is taken out. A team's page also keeps its players' notes. */
  put: (n: LayoutNote, player?: string) => Promise<boolean>;
  /** What a note's tag says now (the thing may have been renamed, or be gone). */
  says: (a: NoteAbout) => string;
  /** A teammate's plan: its team notes go away when a newer one comes, so notes here are only for you. */
  mineOnly?: boolean;
  /** Opens the page's own notes list, if it has one. */
  onList?: () => void;
}

export interface NoteBox {
  open: boolean;
  /** Goes up with every opening, so each one starts fresh. */
  n: number;
  about?: NoteAbout;
  /** An older note, opened from the list, and where it's kept. */
  edit?: { id: string; place?: NotePlace; /** Its page has this long to open. */ until: number };
}

const box = store<NoteBox>({ open: false, n: 0 });
const here = store<NotesHere | null>(null);
/** Dots on things with a note, on this device. */
const DOTS = 'dodgy:note-dots';
const dots = store(typeof localStorage === 'undefined' || localStorage.getItem(DOTS) !== 'off');

/** How many recordings are being written down right now (talk.ts). */
const left = store(0);
export const writing = left.get;
export const addWriting = (n: 1 | -1) => left.set(left.get() + n);
export const useWriting = () => useSyncExternalStore(left.sub, left.get);

/** Whose players a note's Player list starts on, by name, while a page about one team's plan is open. */
let pageTeam: string | undefined;
export const notesTeam = () => pageTeam;
export function useNotesTeam(name?: string) {
  useEffect(() => {
    pageTeam = name;
    return () => void (pageTeam = undefined);
  }, [name]);
}

export const useNoteBox = () => useSyncExternalStore(box.sub, box.get);
export const noteOpen = () => box.get().open;
export const notesHere = here.get;
export const useHere = () => useSyncExternalStore(here.sub, here.get);
export const useNoteDots = () => useSyncExternalStore(dots.sub, dots.get);
export function setNoteDots(on: boolean) {
  dots.set(on);
  try {
    if (on) localStorage.removeItem(DOTS);
    else localStorage.setItem(DOTS, 'off');
  } catch {
    /* private mode: it lasts until the app closes */
  }
}

/** Opens the box, about `about` or whatever is picked on the page. */
export const openNote = (about = here.get()?.picked) => box.set({ open: true, n: box.get().n + 1, about });
/** Opens an older note, on its own page (which may still be on its way). */
export const editNote = (note: LayoutNote, place?: NotePlace) => box.set({ open: true, n: box.get().n + 1, about: note.about, edit: { id: note.id, place, until: Date.now() + 10000 } });
export const closeNote = () => box.get().open && box.set({ ...box.get(), open: false });
/** Going to another page closes the box, unless that page is where the note being opened is kept. */
export function leavePage() {
  const e = box.get().edit;
  if (!e?.place || samePlace(here.get()?.place, e.place) || Date.now() > e.until) closeNote();
}
export const setAbout = (about?: NoteAbout) => box.set({ ...box.get(), about });

/** Tells the note box about the open page, after each render (a page may only know once it has loaded). */
export function useNotesHere(h: () => NotesHere | null) {
  useEffect(() => {
    here.set(h());
  });
  useEffect(() => () => here.set(null), []);
}
