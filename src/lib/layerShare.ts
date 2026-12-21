import type { Mark } from './types';

// Shared Plan layers (Goldy, Dec 20): who drew each line, and adding someone else's lines onto your field.

/** Lines drawn here carry my name (lines that came from someone else keep theirs). */
export function creditMarks(marks: Mark[], me: string): Mark[] {
  const who = me.trim();
  return who ? marks.map((m) => (m.by ? m : { ...m, by: who })) : marks;
}

/** Adds lines that aren't here yet (matched by id); lines already here stay as they are. */
export function mergeMarks(mine: Mark[], incoming: Mark[]): { marks: Mark[]; added: number } {
  const have = new Set(mine.map((m) => m.id));
  const fresh = incoming.filter((m) => !have.has(m.id));
  return { marks: [...mine, ...fresh], added: fresh.length };
}

/** Everyone who drew a line on this field, in first-seen order. */
export function authorsOf(marks: Mark[]): string[] {
  return [...new Set(marks.map((m) => m.by).filter((b): b is string => !!b))];
}

/** Lines from people you've hidden stay off the field, so each player can focus on their own role. */
export const byShown = (m: Mark, hideBy?: string[]) => !m.by || !hideBy?.includes(m.by);
