// A save that doesn't go in, almost always because the device is out of room. Scout keeps trying (track/unsaved.ts), and
// Plan and Build say so themselves. Any other save that nobody checked is said from here. Until Dec 30 its button did
// nothing, or its change showed and was gone after closing.
import { kept } from './wouldLose.ts';

export const NOT_SAVED = 'Not saved. This device may be out of room';

/** Whether something went wrong because a save didn't go in. */
export const notSaved = (e: unknown) =>
  // A full iPhone or iPad gives no reason: idb-keyval asks before there is one. Nothing else fails with null.
  e === null || (e instanceof DOMException && (e.name === 'QuotaExceededError' || (e.name === 'UnknownError' && /commit/i.test(e.message))));

/** Says so for every save whose error nobody catches, unless the open field already does. */
export function onNotSaved(say: (text: string) => void): () => void {
  const f = (e: PromiseRejectionEvent) => notSaved(e.reason) && !kept.has('unsaved field') && say(NOT_SAVED);
  window.addEventListener('unhandledrejection', f);
  return () => window.removeEventListener('unhandledrejection', f);
}

/** What to say when a file couldn't be brought in: no room, its own reason, or `other`. */
export const failWords = (e: unknown, other: string) => (notSaved(e) ? NOT_SAVED : e instanceof Error ? e.message : other);
