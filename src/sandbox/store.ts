// The Sandbox: fields that belong to no event (docs/restructure-plan.md, Phase 5). Plain layouts, nothing extra.
import { deleteLayout, listLayouts, listTeamCopies, loadLayout, loadPhoto, newId, savePhoto, saveLayout, type LayoutSummary } from '../lib/store';
import { loadAllEvents } from '../events/store';
import type { Layout } from '../lib/types';
import { copyBreakouts } from '../track/store';
import { saveOpps } from '../lib/oppStore';
import { setSim } from '../lib/shotSimStore';
import { forgetFieldView } from './fieldView';
import { eventFieldsOf, type EventField } from './fields';
export type { EventField };

const LAST = 'dodgy:sandbox:last';
export type SandboxMode = 'make' | 'walk' | 'plan';

/** Every field: the free ones, most recently changed first, each event's, newest event first, and teammates' plans. */
export async function listFields(): Promise<{ free: LayoutSummary[]; inEvents: EventField[]; team: LayoutSummary[] }> {
  const [all, team, events] = await Promise.all([listLayouts(), listTeamCopies(), loadAllEvents()]);
  const taken = new Set(events.flatMap((e) => e.layoutIds));
  return { free: all.filter((l) => !taken.has(l.id)), inEvents: eventFieldsOf(all, events), team };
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
  const copy: Layout = { ...rest, id: newId(), name: l.name + ' (copy)', createdAt: now, updatedAt: now, savedAt: undefined };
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
  await copyBreakouts(id, copy.id);
  return copy.id;
}

/** Deletes a field and what this device keeps beside it: its opps, its shot sim, and its 3D picture. */
export async function deleteField(id: string): Promise<void> {
  await deleteLayout(id);
  await forgetFieldView(id);
  saveOpps(id, []);
  setSim(id, null);
}
