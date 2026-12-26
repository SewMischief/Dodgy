import { useSyncExternalStore } from 'react';
import { TEAM_DEFAULT } from './teamDefault.ts';

/**
 * The default layout (Goldy, Dec 22): "Select a layout, and it's just that layout as the standard for everything, until
 * it gets changed". Fields leads with it, and Home and Scout use it for an event or tournament with no layout of its own
 * (Goldy, Dec 26: its picker left Home's menu, so Home follows the event). Picked on a field in Fields. Nothing is
 * attached to an event or moved, and it's kept on this device only. With none picked here, the team's default leads
 * (teamDefault.ts); with none of those either, everything follows the active tournament.
 */
export const DEFAULT_LAYOUT = 'dodgy:default-layout';
/** Saved instead of a layout when this device picked "Active tournament" over the team's default. */
export const AUTO = 'auto';
const subs = new Set<() => void>();

/** This device's own pick: a layout, AUTO, or null for none. */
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

/** The default among these layouts: this device's pick, else the team's. One that was deleted counts as none picked. */
export function defaultIn<L extends { id: string }>(layouts: L[], id = defaultLayoutId(), team: string | null = TEAM_DEFAULT): L | undefined {
  if (id === AUTO) return undefined;
  return layouts.find((l) => l.id === id) ?? layouts.find((l) => l.id === team);
}

/** Stops using a layout as the default: back to the team's, or past it when it is the team's. */
export const stopDefault = (id: string, team: string | null = TEAM_DEFAULT) => setDefaultLayout(id === team ? AUTO : null);
