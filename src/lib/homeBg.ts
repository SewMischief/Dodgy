import { useSyncExternalStore } from 'react';
import { del, get, set } from 'idb-keyval';
import { defaultLayoutId, setDefaultLayout } from './defaultLayout.ts';

/**
 * Home's background (Goldy's outdoor keepers, Dec 18, picture B6), picked in the Dodgy menu: the layout
 * (the default one, or the active tournament's), a slide show of your slides, or your own picture.
 */
export type HomeBg = { kind: 'event' } | { kind: 'slides'; name: string } | { kind: 'picture' };

const KEY = 'dodgy:home-bg';
const PICTURE = 'home-bg-picture';
const SLIDES = 'home-bg-slides';
const subs = new Set<() => void>();
let cache: { raw: string | null; bg: HomeBg } | undefined;

export function parseHomeBg(raw: string | null): HomeBg {
  try {
    const b = JSON.parse(raw ?? '') as HomeBg;
    if (b?.kind === 'slides') return { kind: 'slides', name: typeof b.name === 'string' ? b.name : 'My slides' };
    if (b?.kind === 'picture') return b;
  } catch {
    /* nothing saved */
  }
  return { kind: 'event' };
}

/** A layout picked as the background before Dec 22: it became the default layout (src/lib/defaultLayout.ts). */
export function bgLayout(raw: string | null): string | null {
  try {
    const b = JSON.parse(raw ?? '') as { kind?: string; id?: unknown };
    return b?.kind === 'layout' && typeof b.id === 'string' ? b.id : null;
  } catch {
    return null;
  }
}

/** Once, at startup: carries that pick over. */
export function moveBgLayout() {
  const id = bgLayout(localStorage.getItem(KEY));
  if (!id) return;
  if (!defaultLayoutId()) setDefaultLayout(id);
  setHomeBg({ kind: 'event' });
}

const read = (): HomeBg => {
  const raw = localStorage.getItem(KEY);
  if (!cache || cache.raw !== raw) cache = { raw, bg: parseHomeBg(raw) };
  return cache.bg;
};

export function useHomeBg(): HomeBg {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    read,
  );
}

export function setHomeBg(b: HomeBg) {
  try {
    if (b.kind === 'event') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    /* private mode */
  }
  subs.forEach((f) => f());
}

/** Your own picture, kept on this device only. */
export async function setHomePicture(file: Blob) {
  await set(PICTURE, file);
  await del(SLIDES);
  setHomeBg({ kind: 'picture' });
}

/** The slides in the tray become Home's slide show (the tray itself isn't saved). */
export async function setHomeSlides(blobs: Blob[], name: string) {
  await set(SLIDES, blobs);
  await del(PICTURE);
  setHomeBg({ kind: 'slides', name });
}

/** A backup made before v3.76 held an empty value in place of a picture. */
const isPicture = (x: unknown): x is Blob => x instanceof Blob;

export async function homeBlobs(b: HomeBg): Promise<Blob[]> {
  if (b.kind === 'picture') return [await get(PICTURE)].filter(isPicture);
  if (b.kind === 'slides') return ((await get(SLIDES)) as unknown[] | undefined)?.filter(isPicture) ?? [];
  return [];
}
