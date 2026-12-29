import { formatDates, plainShow, plainZones } from './marks';
import { get, set, del, keys } from 'idb-keyval';
import type { BunkerType, Layout, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';
import { mergeLibrary, migrateBunkers } from './library';
import { fixOldNxl } from './nxlFit';
import { isTeamCopy } from './teamCopy';
import { dropPicks } from './logos';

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
  /** Tournament first day (YYYY-MM-DD), '' when not known. */
  start?: string;
}

/** Your own layouts. */
export const listLayouts = async () => (await listAll()).filter((l) => !isTeamCopy(l.id));
/** Teammates' plans kept on this device (src/plans). */
export const listTeamCopies = async () => (await listAll()).filter((l) => isTeamCopy(l.id));

async function listAll(): Promise<LayoutSummary[]> {
  let idx = ((await get(K_INDEX)) as LayoutSummary[] | undefined) ?? [];
  // Older lists don't carry the tournament start day yet: fill it in once.
  if (idx.some((s) => s.start === undefined)) {
    idx = await Promise.all(
      idx.map(async (s) => (s.start !== undefined ? s : { ...s, start: ((await get(layoutKey(s.id))) as Layout | undefined)?.event?.start ?? '' })),
    );
    await set(K_INDEX, idx);
  }
  return [...idx].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadLayout(id: string): Promise<Layout | undefined> {
  const l = (await get(layoutKey(id))) as Layout | undefined;
  if (!l) return undefined;
  // An NXL underlay placed before Dec 21 sat up to 7 inches off the grid: lined up again here (src/lib/nxlFit.ts).
  const bd = l.backdrop && fixOldNxl(l.backdrop);
  return plainZones(migrateBunkers(bd === l.backdrop ? l : { ...l, backdrop: bd }));
}

export async function saveLayout(l: Layout): Promise<void> {
  await set(layoutKey(l.id), l);
  const idx = ((await get(K_INDEX)) as LayoutSummary[] | undefined) ?? [];
  const summary: LayoutSummary = { id: l.id, name: l.name, updatedAt: l.updatedAt, savedAt: l.savedAt, count: l.bunkers.length, event: eventLine(l), start: l.event?.start ?? '' };
  // The list of layouts only changes when the name, count, dates or event do: skip the write otherwise.
  const prev = idx.find((s) => s.id === l.id);
  if (prev && JSON.stringify(prev) === JSON.stringify(summary)) return;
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
  await del(layoutKey(id));
  await dropPicks('layout', id);
  const idx = ((await get(K_INDEX)) as LayoutSummary[] | undefined) ?? [];
  await set(K_INDEX, idx.filter((s) => s.id !== id));
  if (l?.backdrop) await dropPhoto(l.backdrop.photo, id);
}

export async function loadLibrary(): Promise<BunkerType[]> {
  return mergeLibrary((await get(K_LIB)) as BunkerType[] | undefined);
}

export async function saveLibrary(lib: BunkerType[]): Promise<void> {
  await set(K_LIB, lib);
}

export async function loadSettings(): Promise<Settings> {
  const s = (await get(K_SETTINGS)) as Partial<Settings> | undefined;
  return plainShow({ ...DEFAULT_SETTINGS, ...(s ?? {}) });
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

/** A layout is done with its photo. Copies share one photo, here and in the Archive, so it goes only when nothing else uses it. */
export async function dropPhoto(id: string, layoutId: string): Promise<void> {
  for (const k of await keys()) {
    if (typeof k !== 'string' || k === layoutKey(layoutId)) continue;
    if (k.startsWith('layout:') && ((await get(k)) as Layout | undefined)?.backdrop?.photo === id) return;
    if (k.startsWith('archive:') && k !== 'archive:index' && String(await get(k)).includes(JSON.stringify(id))) return;
  }
  await deletePhoto(id);
}

/** Read a picture file, shrink it to at most `max` pixels on its long side (small, to save space), and return it as a JPEG. */
export async function readPhotoFile(file: Blob, max = 1600): Promise<{ url: string; w: number; h: number }> {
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
    return { url: c.toDataURL('image/jpeg', 0.75), w, h };
  } finally {
    URL.revokeObjectURL(src);
  }
}
