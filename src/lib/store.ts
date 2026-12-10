import { formatDates } from './marks';
import { get, set, del } from 'idb-keyval';
import type { BunkerType, Layout, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';
import { mergeLibrary, migrateBunkers } from './library';

// Everything is stored on the device (IndexedDB), so the app works with no signal.
const K_INDEX = 'layouts:index';
const K_LIB = 'library';
const K_SETTINGS = 'settings';
const layoutKey = (id: string) => `layout:${id}`;

export interface LayoutSummary {
  id: string;
  name: string;
  updatedAt: number;
  savedAt?: number;
  count: number;
  /** Tournament line: dates and place. */
  event?: string;
}

export async function listLayouts(): Promise<LayoutSummary[]> {
  const idx = ((await get(K_INDEX)) as LayoutSummary[] | undefined) ?? [];
  return [...idx].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadLayout(id: string): Promise<Layout | undefined> {
  const l = (await get(layoutKey(id))) as Layout | undefined;
  return l && migrateBunkers(l);
}

export async function saveLayout(l: Layout): Promise<void> {
  await set(layoutKey(l.id), l);
  const idx = ((await get(K_INDEX)) as LayoutSummary[] | undefined) ?? [];
  const summary: LayoutSummary = { id: l.id, name: l.name, updatedAt: l.updatedAt, savedAt: l.savedAt, count: l.bunkers.length, event: eventLine(l) };
  const next = idx.filter((s) => s.id !== l.id);
  next.push(summary);
  await set(K_INDEX, next);
}

function eventLine(l: Layout): string | undefined {
  const e = l.event;
  if (!e) return undefined;
  const line = [formatDates(e.start, e.end), e.place].filter(Boolean).join(' · ');
  return line || undefined;
}

export async function deleteLayout(id: string): Promise<void> {
  await del(layoutKey(id));
  const idx = ((await get(K_INDEX)) as LayoutSummary[] | undefined) ?? [];
  await set(K_INDEX, idx.filter((s) => s.id !== id));
}

export async function loadLibrary(): Promise<BunkerType[]> {
  return mergeLibrary((await get(K_LIB)) as BunkerType[] | undefined);
}

export async function saveLibrary(lib: BunkerType[]): Promise<void> {
  await set(K_LIB, lib);
}

export async function loadSettings(): Promise<Settings> {
  const s = (await get(K_SETTINGS)) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}

export async function saveSettings(s: Settings): Promise<void> {
  await set(K_SETTINGS, s);
}

/** Ask Safari to keep our data even when storage is tight. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
