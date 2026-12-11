// The Sandbox: fields that belong to no event (docs/restructure-plan.md, Phase 5). Plain layouts, nothing extra.
import { listLayouts, loadLayout, loadPhoto, newId, savePhoto, saveLayout, type LayoutSummary } from '../lib/store';
import { loadAllEvents } from '../events/store';
import type { Layout } from '../lib/types';

const LAST = 'dodgy:sandbox:last';
export type SandboxMode = 'make' | 'walk' | 'plan';

/** Sandbox fields, most recently changed first. */
export async function listSandbox(): Promise<LayoutSummary[]> {
  const [all, events] = await Promise.all([listLayouts(), loadAllEvents()]);
  const inEvents = new Set(events.flatMap((e) => e.layoutIds));
  return all.filter((l) => !inEvents.has(l.id));
}

/** Fields that belong to an event, for "Copy an event field". */
export async function listEventFields(): Promise<Array<LayoutSummary & { eventName: string }>> {
  const [all, events] = await Promise.all([listLayouts(), loadAllEvents()]);
  return events.flatMap((e) => e.layoutIds.map((id) => all.find((l) => l.id === id)).filter((l): l is LayoutSummary => !!l).map((l) => ({ ...l, eventName: e.name })));
}

export function lastField(): { id: string; mode: SandboxMode } | null {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? 'null');
  } catch {
    return null;
  }
}
export function rememberField(id: string, mode: SandboxMode) {
  localStorage.setItem(LAST, JSON.stringify({ id, mode }));
}

export async function newField(name = 'New field'): Promise<string> {
  const now = Date.now();
  const l: Layout = { id: newId(), name, createdAt: now, updatedAt: now, bunkers: [], zones: [] };
  await saveLayout(l);
  return l.id;
}

/** A copy of an event field for the Sandbox: same bunkers, plans, and field photo, no event, no team notes. */
export async function copyToSandbox(id: string): Promise<string | undefined> {
  const l = await loadLayout(id);
  if (!l) return undefined;
  const now = Date.now();
  const { eventId: _e, notes: _n, backdrop, ...rest } = l;
  const copy: Layout = { ...rest, id: newId(), name: l.name + ' (sandbox)', createdAt: now, updatedAt: now, savedAt: undefined };
  // The photo gets its own copy, so deleting either field never takes the other's photo with it.
  if (backdrop) {
    const url = await loadPhoto(backdrop.photo);
    if (url) {
      const photo = newId();
      await savePhoto(photo, url);
      copy.backdrop = { ...backdrop, photo };
    }
  }
  await saveLayout(copy);
  return copy.id;
}
