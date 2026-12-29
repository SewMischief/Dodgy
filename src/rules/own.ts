import { delMany, get, set, update } from 'idb-keyval';
import type { Book } from './books.ts';
import type { Marks } from './marks.ts';
import type { Rulebook } from './types.ts';

// Rulebooks someone added from a PDF (Goldy, Dec 28: "allow for custom rulebooks to be uploaded later by a coach/owner/captain").
// They're on this device, and in its backups. The text never goes in this repo, which is public. One can also be the whole
// team's (team.ts).

/** One in the list. Its name is only here, so renaming it leaves the book alone. */
export interface OwnBook {
  /** A random id. Highlights and notes are kept by it, so it never changes. */
  id: string;
  name: string;
  added: number;
  /** What's in it, in a few words: "17 chapters, 369 rules". */
  has: string;
  /** It's the team's: who added it, and whether this person may remove it. */
  team?: { by: string; mine: boolean };
  /** It went to the team from this device, so it stays here whatever the team does. */
  sent?: true;
  /** It was the team's, and stayed here when the team removed it. Its id can't be used there again. */
  removed?: true;
  /** The team's copy can't be read, so there's no text here. It's listed only for whoever may delete it. */
  broken?: true;
}

export const NO_SIGNAL = 'Adding a rulebook needs a signal. Try again when you have one.';

const LIST = 'rules:own';
const textKey = (id: string) => 'rules:own:' + id;

export const saveList = (change: (all: OwnBook[]) => OwnBook[]) => update<OwnBook[]>(LIST, (all = []) => change(all));
export const loadText = (id: string) => get<Rulebook>(textKey(id));
export const loadOwn = async (): Promise<OwnBook[]> => (await get<OwnBook[]>(LIST)) ?? [];

/** Lists a book once, though two windows may both find it new. */
export const listOwn = (b: OwnBook) => saveList((all) => (all.some((x) => x.id === b.id) ? all : [...all, b]));

/** The text goes in first, so a full device never lists a book it doesn't have. */
export async function addOwn(b: OwnBook, text: Rulebook): Promise<void> {
  await set(textKey(b.id), text);
  await listOwn(b);
}

export const renameOwn = (id: string, name: string) => saveList((all) => all.map((b) => (b.id === id ? { ...b, name } : b)));

/** Its highlights and notes go too: with no rules to show them on, they'd only be a count on Saved. */
export async function removeOwn(id: string): Promise<void> {
  await saveList((all) => all.filter((b) => b.id !== id));
  await update<Marks>('rules:marks', (m = {}) => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith(id + ':'))));
  await delMany([textKey(id)]);
  for (const k of ['dodgy:rules-order:', 'dodgy:rules-pos:']) localStorage.removeItem(k + id);
}

/** As Rules shows it, beside the NXL's. */
export const asBook = (b: OwnBook): Book => ({
  id: b.id,
  short: b.name,
  title: b.name,
  load: async () => {
    const text = await loadText(b.id);
    if (!text) throw new Error('This rulebook’s text isn’t on this device.');
    return { default: text };
  },
});
