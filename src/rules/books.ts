import type { Rulebook } from './types.ts';

export interface Book {
  id: string;
  short: string;
  title: string;
  load: () => Promise<{ default: unknown }>;
}

// The rulebooks in the app. The text itself is loaded on demand (and cached for offline use) from the JSON files made by
// `npm run rules:update`. The ones added on this device are in own.ts.
export const BOOKS: Book[] = [
  { id: 'nxl-pro', short: 'Pro', title: 'NXL Pro X-Ball', load: () => import('./data/nxl-pro.json') },
  { id: 'nxl-divisional', short: 'Divisional', title: 'NXL Divisional X-Ball', load: () => import('./data/nxl-divisional.json') },
  { id: 'wnxl-pro', short: 'WNXL', title: 'WNXL Pro X-Ball', load: () => import('./data/wnxl-pro.json') },
];

/** Where this device keeps which book Rules opens on. */
export const LAST_BOOK = 'dodgy:rulebook';

const cache = new Map<string, Promise<Rulebook>>();

export function loadBook(b: Book): Promise<Rulebook> {
  let p = cache.get(b.id);
  if (!p) {
    p = b.load().then((m) => m.default as Rulebook);
    cache.set(b.id, p);
  }
  return p;
}
