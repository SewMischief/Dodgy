// 1v1 layouts, about half the size of a tournament one (Goldy, Jan 1, 2027: "I’m looking for a 1v1 type of layout, like half-size
// of a normal layout. just for multiplayer challenges", then "yeah, hormesis 23" and "add that in too"). Each sits in the middle
// of the normal field with its start boxes moved in (Goldy: "just move up the start bunker and arrange the layout in the middle").
import { mirrorHalf, type HalfRow } from './mirror.ts';
import { DEEP } from './startBoxes.ts';
import type { Layout } from './types.ts';

/**
 * Traced from the 2023 event's own pictures, which have a numbered 10 ft grid: https://gunzup.com/league/elite-1v1-tour/
 * Start boxes 80 ft apart, back to back, and 40 ft across.
 */
const HORMESIS: HalfRow[] = [
  ['temple', 49.9, 55.1, 0],
  ['temple', 49.9, 64.9, 0],
  ['dorito', 63.3, 54, 270],
  ['dorito', 63.3, 66, 90],
  ['cake', 58.4, 45, 0],
  ['cake', 58.4, 75, 0],
  ['temple', 75, 55.1, 0],
  ['temple', 75, 64.9, 0],
  ['tallcake', 75, 45, 270],
  ['cake', 75, 75, 90],
];

const AT = Date.UTC(2027, 0, 2);

export const hormesis2023 = (): Layout => ({
  id: 'hormesis-1v1-2023',
  name: 'Hormesis 1v1 2023',
  createdAt: AT,
  updatedAt: AT,
  bunkers: mirrorHalf(HORMESIS, 'hormesis-1v1-2023-').map((b) => ({ ...b, set: true })),
  startBoxes: { left: { x: 35 + DEEP / 2, y: 60 }, right: { x: 115 - DEEP / 2, y: 60 } },
  zones: [],
  event: { name: 'Hormesis Elite 1v1', place: 'LVL UP Sports, Grove City, OH', start: '2023-06-24', end: '2023-06-25' },
});

/** Adds it to this device's fields, on its own rather than in an event: it's for 1v1 challenges, not a tournament to plan. */
export async function addDuelLayouts(): Promise<void> {
  const { loadLayout, saveLayout } = await import('./store.ts');
  const l = hormesis2023();
  if (!(await loadLayout(l.id))) await saveLayout(l);
}
