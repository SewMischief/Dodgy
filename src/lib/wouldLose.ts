// What a restart of Dodgy would lose: a new version waits for it (update.ts).
import { useEffect } from 'react';

export const kept = new Set<string>();
/** Something open that a restart would lose, or no longer there. */
export const wouldLose = (what: string, open: boolean) => void (open ? kept.add(what) : kept.delete(what));
/** Something isn't saved at all ("unsaved", "unsaved field"), so even a tap on Update or Refresh waits. */
export const anyUnsaved = () => [...kept].some((what) => what.startsWith('unsaved'));
export const NOT_YET = 'Something isn’t saved yet, and a restart would lose it.';
/** The same, for as long as this page is open. */
export const useKeep = (what: string) =>
  useEffect(() => {
    wouldLose(what, true);
    return () => wouldLose(what, false);
  }, [what]);
