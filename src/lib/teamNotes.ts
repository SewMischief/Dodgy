// Notes to Goldy from the Dodgy menu: a change someone wants, or a problem (Goldy, Dec 25: "those messages (audio or
// written notes, or preferably transcribed audio) should go to me directly"). The logistics app turns speech into words
// and emails them. A note waits on this device until it's sent, so no signal at the field never loses one.
import { createStore, del, entries, get, set } from 'idb-keyval';
import { LOGISTICS } from './logistics.ts';
import { toWav } from './wav.ts';

export interface TeamNote {
  text: string;
  name: string;
  /** The page, version, and device it was sent from. */
  about: string;
  sound?: Blob;
}

/** One try. The same id twice arrives once, so trying again is always safe. */
export async function post(id: string, note: TeamNote, ask: typeof fetch = fetch): Promise<boolean> {
  const form = new FormData();
  form.append('id', id);
  form.append('text', note.text);
  form.append('name', note.name);
  form.append('about', note.about);
  if (note.sound) form.append('sound', await toWav(note.sound), 'note');
  // The sign-in goes along, so someone signed in to Logistics is named by their profile there.
  const res = await ask(LOGISTICS + 'api/notes', { method: 'POST', body: form, credentials: 'include', signal: AbortSignal.timeout(180_000) });
  return res.ok;
}

/** Tries each waiting note. One that's refused stays without holding up the rest; no signal stops the round. */
export async function sendAll(waiting: Array<[string, TeamNote]>, send: typeof post, sent: (id: string) => Promise<void>): Promise<void> {
  for (const [id, note] of waiting) {
    try {
      if (await send(id, note)) await sent(id);
    } catch {
      return;
    }
  }
}

// Its own store, so notes stay out of backups.
let box: ReturnType<typeof createStore> | undefined;
const store = () => (box ??= createStore('dodgy-notes', 'waiting'));

let last: Promise<void> = Promise.resolve();
/** One round at a time, so a note is never sent by two rounds at once. */
export function sendWaiting(): Promise<void> {
  const round = async () => sendAll(await entries<string, TeamNote>(store()), post, (id) => del(id, store()));
  return (last = last.then(round, round));
}

/** Keeps the note, then sends it. True once it's sent; false while it waits for signal. */
export async function sendNote(note: TeamNote): Promise<boolean> {
  const id = crypto.randomUUID();
  await set(id, note, store());
  await sendWaiting();
  return !(await get(id, store()));
}

/** Sends what's waiting when Dodgy or its lock opens, and when signal comes back. */
export function watchNotes(): void {
  const go = () => void sendWaiting().catch(() => {});
  window.addEventListener('online', go);
  go();
}
