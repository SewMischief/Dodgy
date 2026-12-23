import { useSyncExternalStore } from 'react';

/**
 * The default layout (Goldy, Dec 22): "Select a layout, and it's just that layout as the standard for everything, until
 * it gets changed". Home, Plan, and Fields open it, and Scout uses it for a tournament with no layout of its own.
 * Picked in the Dodgy menu on Home, or on a field in Fields. Nothing is attached to an event or moved, and it's kept on
 * this device only. With none picked, everything follows the active tournament, as before.
 */
export const DEFAULT_LAYOUT = 'dodgy:default-layout';
const subs = new Set<() => void>();

export function defaultLayoutId(): string | null {
  try {
    return localStorage.getItem(DEFAULT_LAYOUT);
  } catch {
    return null;
  }
}

export function setDefaultLayout(id: string | null) {
  try {
    if (id) localStorage.setItem(DEFAULT_LAYOUT, id);
    else localStorage.removeItem(DEFAULT_LAYOUT);
  } catch {
    /* private mode */
  }
  subs.forEach((f) => f());
}

export function useDefaultLayoutId(): string | null {
  return useSyncExternalStore((f) => {
    subs.add(f);
    return () => subs.delete(f);
  }, defaultLayoutId);
}

/** The default among these layouts. One that was deleted counts as none picked. */
export function defaultIn<L extends { id: string }>(layouts: L[], id = defaultLayoutId()): L | undefined {
  return id ? layouts.find((l) => l.id === id) : undefined;
}
