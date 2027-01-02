// Adds the 2026 NXL layouts (nxlLayouts.ts), each in its own event. World Cup 2026 has its own.
import { loadLayout, newId, saveLayout } from './store';
import { firstBunkers, NXL_2026_LAYOUTS, type NxlLayout } from './nxlLayouts';
import { trueBunkers } from './trueLayouts';
import type { Layout } from './types';
import { loadAllEvents, saveEvent } from '../events/store';
import type { DodgyEvent } from '../events/types';

/** The finished layout, saved at `at` (the event's last day, so these sit with the past events). */
export function nxlLayout(n: NxlLayout, at: number): Layout {
  return { id: n.id, name: n.name, createdAt: at, updatedAt: at, savedAt: at, bunkers: trueBunkers(n.id, firstBunkers(n)), zones: [], event: { ...n.event } };
}

/**
 * Adds each layout that isn't on this device yet. With events on, each goes into the event of the same name
 * (made if missing, dated to its weekend so it never becomes the current event on Home); with events off, it
 * stays in the Sandbox with its tournament details. `only`: just this one, so one somebody deleted stays gone.
 */
export async function seedNxl2026(withEvents: boolean, only?: string): Promise<void> {
  const events = withEvents ? await loadAllEvents() : [];
  for (const n of NXL_2026_LAYOUTS) {
    if ((only && n.id !== only) || (await loadLayout(n.id))) continue;
    const at = Date.parse(`${n.event.end}T20:00:00Z`);
    const layout = nxlLayout(n, at);
    if (!withEvents) {
      await saveLayout(layout);
      continue;
    }
    const key = n.name.toLowerCase();
    const old = events.find((e) => e.name.trim().toLowerCase() === key);
    const ev: DodgyEvent = old
      ? { ...old, layoutIds: [...old.layoutIds, n.id] }
      : { id: newId(), name: n.name, place: n.event.place, notes: n.event.notes, start: n.event.start, end: n.event.end, status: 'setup', createdAt: at, updatedAt: at, layoutIds: [n.id], checklist: [] };
    await saveLayout({ ...layout, eventId: ev.id });
    await saveEvent(ev);
  }
}
