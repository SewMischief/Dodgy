import { del, get, set } from 'idb-keyval';

/**
 * The last 3D view of each free field (Goldy's pick Home-B, Dec 17: Fields opens on your last field, big, in 3D).
 * A small JPEG taken as you leave the 3D view, so Fields never starts a 3D view just to show it.
 */
const key = (id: string) => 'fieldview:' + id;

/** About 640 px wide at 70% quality: roughly 30 to 60 KB a field. */
export const VIEW_WIDTH = 640;

export const loadFieldView = (id: string) => get<string>(key(id));
export const saveFieldView = (id: string, jpeg: string) => set(key(id), jpeg);
export const forgetFieldView = (id: string) => del(key(id));

/** Shrinks a picture of the 3D view to the stored size. */
export function shrinkView(src: HTMLCanvasElement): string | null {
  if (!src.width || !src.height) return null;
  const c = document.createElement('canvas');
  c.width = Math.min(VIEW_WIDTH, src.width);
  c.height = Math.round((src.height * c.width) / src.width);
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
