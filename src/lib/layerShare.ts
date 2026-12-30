import { cameIn, drawnOf } from './importCheck';
import type { Mark } from './types';

// Shared Plan layers (Goldy, Dec 20): who drew each line, and adding someone else's lines onto your field.

/** Lines drawn here carry my name (lines that came from someone else keep theirs). */
export function creditMarks(marks: Mark[], me: string): Mark[] {
  const who = me.trim();
  return who ? marks.map((m) => (m.by ? m : { ...m, by: who })) : marks;
}

/** Lines as they leave this device. */
export const sentMarks = (marks: Mark[] = []): Mark[] => marks.map(({ got: _got, ...m }) => m);

/** The lines after a change here: each one drawn, moved, or renamed gets the time. One that's just as it came in keeps its own. */
export function timedMarks(before: Mark[] = [], after: Mark[] = []): Mark[] {
  if (before === after) return after;
  const was = new Map(before.map((m) => [m.id, m]));
  return after.map((m) => {
    const old = was.get(m.id);
    if (old === m) return m;
    const now = drawnOf(m);
    if (m.got === now || (old && drawnOf(old) === now)) return m;
    // Always later than the copy it changes, even if that came from a device whose clock is ahead.
    return { ...m, at: Math.max(Date.now(), (old?.at ?? 0) + 1) };
  });
}

/**
 * Adds lines that aren't here yet (matched by id). One that changed takes the place of the copy here if someone else drew
 * it, or if it came in a file and nobody has moved it here since (your other device sent it). Any other line of yours
 * stays, and so does any line when the file's copy is older.
 */
export function mergeMarks(mine: Mark[], incoming: Mark[], me: string[] = []): { marks: Mark[]; added: number; /** Came in a file before, and not moved here since. */ updated: number; changed: number; kept: number; /** The file's copy is older than the one here. */ older: number; /** Whose changed lines came in. */ from: string[] } {
  const sent = new Map(incoming.map((m) => [m.id, m]));
  let updated = 0;
  let changed = 0;
  let kept = 0;
  let older = 0;
  const from = new Set<string>();
  const marks = mine.map((m) => {
    const it = sent.get(m.id);
    sent.delete(m.id);
    if (!it) return m;
    const now = drawnOf(m);
    const later = (it.at ?? 0) - (m.at ?? 0);
    if (drawnOf(it) === now) return m.got === now && later > 0 ? { ...m, at: it.at } : m;
    if (m.at && it.at && later < 0) return older++, m;
    const by = it.by ?? m.by;
    if (m.got === now && later > 0) updated++;
    else if (!m.by || me.includes(m.by)) return kept++, m;
    else {
      changed++;
      from.add(it.by ?? m.by);
    }
    return { ...cameIn([it])[0], by, locked: m.locked };
  });
  return { marks: [...marks, ...cameIn([...sent.values()])], added: sent.size, updated, changed, kept, older, from: [...from] };
}

/** What adding a file did, in a few words. */
export function mergedText({ added, updated, changed, kept, older, from }: Omit<ReturnType<typeof mergeMarks>, 'marks'>): string {
  const lines = (n: number) => `${n} line${n > 1 ? 's' : ''}`;
  const did = added ? `Added ${lines(added)}` : '';
  const newer = updated ? `Updated ${lines(updated)}${changed ? '' : `. Undo brings the old ${updated > 1 ? 'ones' : 'one'} back`}` : '';
  // What was here may have been moved by hand, so it says that's gone, and how to get it back.
  const swapped = changed ? `${lines(changed)} now as ${from.length === 1 ? from[0] : 'others'} changed ${changed > 1 ? 'them' : 'it'}. Undo brings yours back` : '';
  const yours = kept ? `${lines(kept)} you drew stay${kept > 1 ? '' : 's'} as you have ${kept > 1 ? 'them' : 'it'}` : '';
  const stays = older ? `${lines(older)} here ${older > 1 ? 'are' : 'is'} newer, so ${older > 1 ? 'they stay' : 'it stays'}` : '';
  return [did, newer, swapped, yours, stays].filter(Boolean).join('. ') || 'You already have those lines';
}

/** Everyone who drew a line on this field, in first-seen order. */
export function authorsOf(marks: Mark[]): string[] {
  return [...new Set(marks.map((m) => m.by).filter((b): b is string => !!b))];
}

/** Lines from people you've hidden stay off the field, so each player can focus on their own role. */
export const byShown = (m: Mark, hideBy?: string[]) => !m.by || !hideBy?.includes(m.by);
