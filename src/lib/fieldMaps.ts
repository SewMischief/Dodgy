// NXL layout maps: the league's field pictures, built into the app so anyone can use one as a field photo.
import { readPhotoFile } from './store';

export type MapStyle = 'grid' | 'clean';
export interface FieldMap {
  id: string;
  name: string;
  place: string;
  dates: string;
}

/** 2026 season, newest first. Each comes with the 10 ft grid and as a clean version. */
export const NXL_2026: FieldMap[] = [
  { id: 'world-cup', name: 'World Cup', place: 'Kissimmee, FL', dates: 'Nov 11–15, 2026' },
  { id: 'lonestar-open', name: 'Lonestar Open', place: 'Garland, TX', dates: 'Sep 17–20, 2026' },
  { id: 'midwest-open', name: 'Midwest Open', place: 'Cincinnati, OH', dates: 'Jun 25–28, 2026' },
  { id: 'mid-atlantic-open', name: 'Mid-Atlantic Open', place: 'Dover, DE', dates: 'Apr 30–May 3, 2026' },
  { id: 'tampa-bay', name: 'Tampa Bay', place: 'Tampa Bay, FL', dates: 'Mar 19–22, 2026' },
];

export const mapUrl = (m: FieldMap, style: MapStyle) => `${import.meta.env.BASE_URL}maps/nxl-2026/${m.id}-${style}.jpg`;

/**
 * Every NXL map (560 x 424, with or without the grid) draws the field in the same spot:
 * 150 ft from x 45.5 to 502.5 and 120 ft from y 46.5 to 413.5. Measured from all ten 2026 maps.
 */
const NXL = { w: 560, h: 424, x0: 45.5, y0: 46.5, x1: 502.5, y1: 413.5 };

export function isNxlMap(w: number, h: number): boolean {
  return Math.abs(w / h - NXL.w / NXL.h) < 0.006;
}

/** Cut an NXL map down to just the field, so it lands exactly on the field (logos and titles left off). */
export async function cropNxlMap(url: string, w: number): Promise<{ url: string; w: number; h: number }> {
  const img = await new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fail(new Error('Could not read that picture'));
    i.src = url;
  });
  const k = w / NXL.w;
  const sx = NXL.x0 * k, sy = NXL.y0 * k, sw = (NXL.x1 - NXL.x0) * k, sh = (NXL.y1 - NXL.y0) * k;
  const c = document.createElement('canvas');
  c.width = Math.round(sw);
  c.height = Math.round(sh);
  c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height };
}

/** Read one of the built-in maps the same way as a picked photo. */
export async function readMap(m: FieldMap, style: MapStyle): Promise<{ url: string; w: number; h: number }> {
  const blob = await (await fetch(mapUrl(m, style))).blob();
  return readPhotoFile(blob);
}

// ---- The picture library on this iPad, shared by Build and the Sandbox ----
// NXL layouts added in the Library, and Saved fields: a picture someone uploaded and lined up,
// kept with its line-up under the field's name so it can go under any later field again.
import { get, set } from 'idb-keyval';
import { deletePhoto, loadPhoto, newId, savePhoto } from './store';
import type { Backdrop } from './types';

export interface FieldPic {
  id: string;
  kind: 'nxl' | 'field';
  name: string;
  /** NXL: place and dates. */
  sub?: string;
  /** Picture, stored like layout photos (its own copy). */
  photo: string;
  w: number;
  h: number;
  /** Saved fields: where it sat on the field. */
  fit?: Pick<Backdrop, 'x' | 'y' | 'ftPerPx' | 'rot'>;
  savedAt: number;
}

const K_PICS = 'fieldpics:index';
export async function listPics(): Promise<FieldPic[]> {
  return (((await get(K_PICS)) as FieldPic[] | undefined) ?? []).sort((a, b) => b.savedAt - a.savedAt);
}
async function putPics(list: FieldPic[]) {
  await set(K_PICS, list);
}

/** Add an NXL layout picture to the Library (cut to the field when it's an NXL map). */
export async function addNxlPic(name: string, file: Blob): Promise<FieldPic> {
  let pic = await readPhotoFile(file);
  if (isNxlMap(pic.w, pic.h)) pic = await cropNxlMap(pic.url, pic.w);
  const p: FieldPic = { id: newId(), kind: 'nxl', name, photo: newId(), w: pic.w, h: pic.h, savedAt: Date.now() };
  await savePhoto(p.photo, pic.url);
  await putPics([p, ...(await listPics())]);
  return p;
}

/** Keep a set photo under the field's name (the same name replaces the older one). */
export async function saveFieldPic(name: string, bd: Backdrop): Promise<void> {
  const url = await loadPhoto(bd.photo);
  if (!url) return;
  const all = await listPics();
  const key = name.trim().toLowerCase();
  const old = all.filter((p) => p.kind === 'field' && p.name.trim().toLowerCase() === key);
  const p: FieldPic = { id: newId(), kind: 'field', name, photo: newId(), w: bd.w, h: bd.h, fit: { x: bd.x, y: bd.y, ftPerPx: bd.ftPerPx, rot: bd.rot }, savedAt: Date.now() };
  await savePhoto(p.photo, url);
  await putPics([p, ...all.filter((x) => !old.includes(x))]);
  for (const o of old) await deletePhoto(o.photo);
}

export async function deletePic(id: string): Promise<void> {
  const all = await listPics();
  const p = all.find((x) => x.id === id);
  await putPics(all.filter((x) => x.id !== id));
  if (p) await deletePhoto(p.photo);
}

export const picUrl = (p: FieldPic) => loadPhoto(p.photo);
