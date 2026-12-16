/**
 * The eye button (list item, Goldy Dec 11): things hidden on THIS device only, never deleted.
 * One saved set per kind of thing ("teams"), so a team hidden in the Library is hidden in Stats too.
 */

export type HiddenStore = Pick<Storage, 'getItem' | 'setItem'>;

const keyOf = (kind: string) => `dodgy:hidden:${kind}`;

export function readHidden(store: HiddenStore, kind: string): Set<string> {
  try {
    const v = JSON.parse(store.getItem(keyOf(kind)) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeHidden(store: HiddenStore, kind: string, hidden: Set<string>) {
  store.setItem(keyOf(kind), JSON.stringify([...hidden].sort()));
}

/** Hide it if shown, show it if hidden. */
export function toggled(hidden: Set<string>, id: string): Set<string> {
  const next = new Set(hidden);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/**
 * What a list shows. While picking, everything shows (hidden ones faded) so they can be tapped back.
 * A search also finds hidden things (faded), so nothing is ever lost. Otherwise hidden things are left out.
 */
export function visible<T>(items: T[], idOf: (t: T) => string, hidden: Set<string>, picking: boolean, searching: boolean): T[] {
  if (picking || searching || !hidden.size) return items;
  return items.filter((t) => !hidden.has(idOf(t)));
}

/** How many of these items are hidden (only the ones on this list count). */
export function hiddenCount<T>(items: T[], idOf: (t: T) => string, hidden: Set<string>): number {
  return hidden.size ? items.filter((t) => hidden.has(idOf(t))).length : 0;
}
