// What this device keeps about who opened Dodgy. The lock itself is guests.ts, which has the team's names; Field Day
// has this file in it, so none may be here.
export const ME = 'dodgy:guest';
export const HELD = 'held-logo';
export const NAMED = 'name';

/** The name this device was opened with, if it was a name and not a hold. */
export function nameTyped(store: Pick<Storage, 'getItem'>): string | undefined {
  try {
    const me = JSON.parse(store.getItem(ME) ?? 'null') as { key?: string; name?: string } | null;
    return (me?.key === NAMED && me.name) || undefined;
  } catch {
    return undefined;
  }
}
