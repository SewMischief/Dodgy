import type { WalkSection } from '../components/WalkColumn';
import type { LayoutSummary } from '../lib/store';

/** Where the open view's options go. A small store, so handing them over doesn't redraw the field. */
export interface FieldMenuStore {
  set: (owner: string, sections: WalkSection[] | null) => void;
  get: () => WalkSection[];
  subscribe: (fn: () => void) => () => void;
}

export function makeFieldMenuStore(): FieldMenuStore {
  const byOwner = new Map<string, WalkSection[]>();
  let list: WalkSection[] = [];
  const fns = new Set<() => void>();
  return {
    set(owner, sections) {
      if (sections) byOwner.set(owner, sections);
      else byOwner.delete(owner);
      list = [...byOwner.values()].flat();
      fns.forEach((f) => f());
    },
    get: () => list,
    subscribe(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
}

/**
 * The field list as the menu shows it, with the open field's bunker count taken from the field itself. The saved
 * list is read once when the field opens, so it said "0 bunkers" right after bunkers went on (Field Day review FD-R5).
 */
export function liveFields(fields: LayoutSummary[], id: string, count: number): LayoutSummary[] {
  return fields.map((f) => (f.id === id && f.count !== count ? { ...f, count } : f));
}
