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
  const l = (await get(layoutKey(id))) as Layout | undefined;
  if (l?.backdrop) await del(photoKey(l.backdrop.photo));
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

// ---- Field photos (backdrops). Kept apart from the layout so auto-save stays quick. ----
const photoKey = (id: string) => `photo:${id}`;

export async function loadPhoto(id: string): Promise<string | undefined> {
  return (await get(photoKey(id))) as string | undefined;
}

export async function savePhoto(id: string, dataUrl: string): Promise<void> {
  await set(photoKey(id), dataUrl);
}

export async function deletePhoto(id: string): Promise<void> {
  await del(photoKey(id));
}

/** Read a picture file, shrink it to at most `max` pixels on its long side, and return it as a JPEG. */
export async function readPhotoFile(file: File, max = 2400): Promise<{ url: string; w: number; h: number }> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error('Could not read that picture'));
      i.src = src;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return { url: c.toDataURL('image/jpeg', 0.85), w, h };
  } finally {
    URL.revokeObjectURL(src);
  }
}
