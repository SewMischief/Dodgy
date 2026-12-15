// Fields step 2 (Goldy, Dec 15): a field an event uses is locked once it's saved. Layouts basically never change
// during an event; the rare fix is a bunker or two on that same field ("Unlock to fix"), and every lane, breakout,
// and name drawn over it stays where it is. Free fields (no event) are never locked.
import type { Layout } from './types';

export function fieldLocked(l: Pick<Layout, 'eventId' | 'savedAt'>): boolean {
  return !!l.eventId && !!l.savedAt;
}

/** What the unlock sheet says about whose field it is. */
export function lockMessage(l: Pick<Layout, 'event'>): string {
  const who = l.event?.name ? `${l.event.name} uses this field` : 'An event uses this field';
  return `${who}, so its bunkers are locked. Unlock to fix a bunker or two: every lane, breakout, and name stays where it is. To try bigger changes, use Try on a copy in Fields.`;
}
