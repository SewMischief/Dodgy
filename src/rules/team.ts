import { isObj, takeTurns, teamCall, text, whyNot } from '../lib/teamCall.ts';
import { usesTeam } from '../plans/gate.ts';
import { addOwn, listOwn, loadOwn, loadText, removeOwn, saveList, type OwnBook } from './own.ts';
import { loadMarks } from './marks.ts';
import { cleanBook } from './parse.ts';

// Rulebooks for the whole team (Goldy's pick, Dec 28: "The whole team"), kept by the team's private app (Logistics), so no
// league's text is ever in this repo. Format agreed with AC on Dec 28. People at the Game plan level add them, everyone
// signed in gets them, and only whoever added one, or Goldy, removes it. There's no editing: remove it, and add it again.
//
// A team book is kept on the device like an added one, so it reads with no signal. Field Day never loads this file.

interface TeamBook {
  id: string;
  name: string;
  has: string;
  by: string;
  /** This person may remove it. */
  mine: boolean;
}
interface List {
  level: string;
  books: TeamBook[];
}

const MAX_TEXT = 1_000_000;

const cleanOne = (v: unknown): TeamBook | null =>
  isObj(v) && typeof v.id === 'string' && /^[\w-]{1,64}$/.test(v.id)
    ? { id: v.id, name: text(v.name, 60) || 'Rulebook', has: text(v.has, 60), by: text(v.by, 100) || 'Someone', mine: v.mine === true }
    : null;
const cleanList = (b: Record<string, unknown>): List | null =>
  Array.isArray(b.books) ? { level: text(b.level, 20), books: b.books.map(cleanOne).filter((x) => !!x) } : null;

const call = teamCall('rulebooks');

// No "dodgy:" in front, so it stays out of backups: it's about who is signed in here.
const LEVEL = 'team-rulebooks';
/** Whether this person may add books for the team, as last heard. */
export const canShare = () => localStorage.getItem(LEVEL) === 'game';

const inTurn = takeTurns();

/** Brings this device's team books in step with the team's list. True when that changed something. */
async function match({ level, books }: List): Promise<boolean> {
  localStorage.setItem(LEVEL, level);
  let changed = false;
  const here = await loadOwn();
  for (const { id, name, has, by, mine } of books) {
    const b = here.find((x) => x.id === id);
    const team = { by, mine };
    if (b) {
      // Here before the team had it, so it went from here and the answer got lost. It stays, like any that was sent.
      const sent = !b.team || b.sent;
      if (b.name === name && b.team?.by === by && b.team.mine === mine) continue;
      await saveList((all) => all.map((x) => (x.id === id ? { ...x, name, has, team, ...(sent && { sent }) } : x)));
    } else {
      const got = await call('/' + encodeURIComponent(id), (r) => (isObj(r.book) ? { text: cleanBook(r.book.text, id) } : null));
      if (!got.ok) continue; // tried again the next time
      const one: OwnBook = { id, name, has, added: Date.now(), team };
      try {
        if (got.value.text) await addOwn(one, got.value.text);
        else await listOwn({ ...one, broken: true });
      } catch {
        continue; // no room for it, and what the team removed still has to go, which may make some
      }
    }
    changed = true;
  }
  // One the team removed goes here too, unless it came from here or you wrote on it: then it stays as your own.
  const marks = Object.keys(await loadMarks());
  for (const b of here) {
    if (!b.team || books.some((x) => x.id === b.id)) continue;
    if (b.sent || marks.some((k) => k.startsWith(b.id + ':'))) await saveList((all) => all.map((x) => (x.id === b.id ? { ...x, team: undefined, removed: true } : x)));
    else await removeOwn(b.id);
    changed = true;
  }
  return changed;
}

/** Gets the team's new books. A device where nobody signed in to the team's app never asks. True when something changed. */
export const checkTeam = (): Promise<boolean> =>
  inTurn(async () => {
    if (!usesTeam()) return false;
    const a = await call('', cleanList);
    if (a.ok) return match(a.value);
    if (a.status) localStorage.removeItem(LEVEL);
    return false;
  });

/** Sends one of this device's books to the team. Says why in plain words if it didn't go; it's still here then. */
export const share = (b: OwnBook): Promise<string | undefined> =>
  inTurn(async () => {
    const book = await loadText(b.id);
    if (!book) return 'This rulebook’s text isn’t on this device.';
    const body = JSON.stringify({ name: b.name.slice(0, 60), has: b.has.slice(0, 60), text: book });
    if (new Blob([body]).size > MAX_TEXT) return 'This rulebook is too big for the team. It’s on this device only.';
    const a = await call('/' + b.id, (r) => cleanOne(r.book), { method: 'PUT', headers: { 'content-type': 'application/json' }, body });
    if (!a.ok) return a.status === 409 ? 'This one was removed for the team before. Add the PDF again, and send that.' : whyNot(a);
    await saveList((all) => all.map((x) => (x.id === b.id ? { ...x, team: { by: a.value.by, mine: true }, sent: true } : x)));
    return undefined;
  });

/** Removes a book for everyone. There's no undo, so whoever sent it, or wrote on it, keeps their copy (`match`). */
export const removeForTeam = (id: string): Promise<string | undefined> =>
  inTurn(async () => {
    const a = await call('/' + id, cleanList, { method: 'DELETE' });
    if (!a.ok) return whyNot(a);
    await match(a.value);
    return undefined;
  });

