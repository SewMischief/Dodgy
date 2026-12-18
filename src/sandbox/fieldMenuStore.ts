import type { WalkSection } from '../components/WalkColumn';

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
