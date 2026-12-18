// Slides you can walk into (Goldy's pick Slide-A, Dec 17): every field slide carries a small QR code saying which
// layout it shows and exactly where the camera stood. Opening the slide in the app (scanning it, or picking the
// picture) puts you on that spot in 3D, free to walk. No server: the code is a short link to this app.
import type { Layout } from '../lib/types';

/** Where a slide was taken from. x, y in field feet (0..150, 0..120); eye in feet; yaw, pitch in degrees. */
export interface Spot {
  /** Which layout (layoutKey), so a copy imported from a pack matches too. */
  key: string;
  /** walk = standing in 3D, top = 3D from straight above, flat = the 2D layout. */
  view: 'walk' | 'top' | 'flat';
  x: number;
  y: number;
  eye: number;
  yaw: number;
  pitch: number;
}

const TAG = 'spot=';
const VIEWS = { w: 'walk', t: 'top', f: 'flat' } as const;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * A short fingerprint of a layout's bunkers (type, place, turn), the same for every copy of it. Moving or adding a
 * bunker changes it, so a slide only opens on the layout it was taken of.
 */
export function layoutKey(l: Pick<Layout, 'bunkers'>): string {
  const parts = l.bunkers.map((b) => `${b.typeId}@${Math.round(b.x * 10)},${Math.round(b.y * 10)},${Math.round(((b.rot % 360) + 360) % 360)}${b.flip ? 'f' : ''}`).sort();
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

/** The text after `#` in a slide's link. */
export function spotToText(s: Spot): string {
  const v = (Object.keys(VIEWS) as Array<keyof typeof VIEWS>).find((k) => VIEWS[k] === s.view) ?? 'w';
  return TAG + [s.key, v, r1(s.x), r1(s.y), r1(s.eye), Math.round(s.yaw), Math.round(s.pitch)].join('_');
}

/** A slide's link, for its QR code: this app's own address plus the spot. */
export const spotLink = (s: Spot, base: string) => base.split('#')[0] + '#' + spotToText(s);

/** Reads a spot back from a link, a `#…` part, or the bare text; null when it isn't one. */
export function textToSpot(text: string): Spot | null {
  const i = text.indexOf(TAG);
  if (i < 0) return null;
  const [key, v, ...nums] = text.slice(i + TAG.length).split(/[&#\s]/)[0].split('_');
  const n = nums.map(Number);
  const view = VIEWS[v as keyof typeof VIEWS];
  if (!key || !/^[0-9a-z]{1,13}$/.test(key) || !view || n.length !== 5 || n.some((x) => !Number.isFinite(x))) return null;
  const [x, y, eye, yaw, pitch] = n;
  const clamp = (a: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, a));
  return { key, view, x: clamp(x, -60, 210), y: clamp(y, -60, 180), eye: clamp(eye, 0.5, 200), yaw, pitch: clamp(pitch, -90, 90) };
}

/** "Seen standing, 5.6 ft" and so on, for the slide's card. */
export function spotWords(s: Spot): string {
  if (s.view === 'flat') return 'The whole layout, from above';
  if (s.view === 'top') return 'Seen from straight above';
  const how = s.eye < 2.6 ? 'lying down' : s.eye < 4.6 ? 'kneeling' : s.eye <= 6.5 ? 'standing' : 'from up high';
  return `Seen ${how}, ${r1(s.eye)} ft`;
}
