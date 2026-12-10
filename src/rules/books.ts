import type { Rulebook } from './types';

// The rulebooks in the app. The text itself is loaded on demand (and cached for offline use)
// from the JSON files made by `npm run rules:update`.
export const BOOKS = [
  { id: 'nxl-pro', short: 'Pro', title: 'NXL Pro X-Ball' },
  { id: 'nxl-divisional', short: 'Divisional', title: 'NXL Divisional X-Ball' },
  { id: 'wnxl-pro', short: 'WNXL', title: 'WNXL Pro X-Ball' },
] as const;

export type BookId = (typeof BOOKS)[number]['id'];

const loaders: Record<BookId, () => Promise<{ default: unknown }>> = {
  'nxl-pro': () => import('./data/nxl-pro.json'),
  'nxl-divisional': () => import('./data/nxl-divisional.json'),
  'wnxl-pro': () => import('./data/wnxl-pro.json'),
};

const cache = new Map<BookId, Promise<Rulebook>>();

export function loadBook(id: BookId): Promise<Rulebook> {
  let p = cache.get(id);
  if (!p) {
    p = loaders[id]().then((m) => m.default as Rulebook);
    cache.set(id, p);
  }
  return p;
}
