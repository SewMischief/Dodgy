import { delMany, get, set, update } from 'idb-keyval';
import type { Book } from './books.ts';
import type { Marks } from './marks.ts';
import type { Rulebook } from './types.ts';

// Rulebooks someone added from a PDF (Goldy, Dec 28: "allow for custom rulebooks to be uploaded later by a coach/owner/captain").
// They're on this device only, and in its backups. The text never goes in this repo, which is public.

/** One in the list. Its name is only here, so renaming it leaves the book alone. */
export interface OwnBook {
  /** A random id. Highlights and notes are kept by it, so it never changes. */
  id: string;
  name: string;
  added: number;
  /** What's in it, in a few words: "17 chapters, 369 rules". */
  has: string;
}

export const NO_SIGNAL = 'Adding a rulebook needs a signal. Try again when you have one.';

const LIST = 'rules:own';
const textKey = (id: string) => 'rules:own:' + id;

export const loadOwn = async (): Promise<OwnBook[]> => (await get<OwnBook[]>(LIST)) ?? [];

/** The text goes in first, so a full device never lists a book it doesn't have. */
export async function addOwn(b: OwnBook, text: Rulebook): Promise<void> {
  await set(textKey(b.id), text);
  await update<OwnBook[]>(LIST, (all = []) => [...all, b]);
}

export const renameOwn = (id: string, name: string) => update<OwnBook[]>(LIST, (all = []) => all.map((b) => (b.id === id ? { ...b, name } : b)));

/** Its highlights and notes go too: with no rules to show them on, they'd only be a count on Saved. */
export async function removeOwn(id: string): Promise<void> {
  await update<OwnBook[]>(LIST, (all = []) => all.filter((b) => b.id !== id));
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
    const text = await get<Rulebook>(textKey(b.id));
    if (!text) throw new Error('This rulebook’s text isn’t on this device.');
    return { default: text };
  },
});
