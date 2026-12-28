// What Home shows for an event whose layout isn't out yet: a field with "Waiting for layout" spelled in snake beams (made by
// AC, Dec 28). Goldy wants to be able to change it, so it's a real field in Fields. It's never the event's own layout: plans
// and scouting can't land on it by accident, and the real one takes over as soon as the event has it.
import { deleteLayout, loadLayout, saveLayout } from '../lib/store';
import type { PlacedBunker } from '../lib/types';

const ID = 'waiting-for-layout';
const NAME = 'Waiting for layout';
/** Set once it's been added here, so one that was deleted stays gone. */
const ADDED = 'dodgy:waiting-layout';

/** Each snake beam: how far across and down the field its middle is, in feet, and its turn. */
const BEAMS: Array<[x: number, y: number, rot: number]> = [
  [15.29, 22.4, 74.4], [18.09, 32.4, 74.4], [22.89, 32.8, -66.5], [27.49, 32.8, -113.5], [35.09, 22.4, 105.6], [32.29, 32.4, 105.6],
  [44.03, 22.43, 90], [44.03, 32.48, 90], [56.35, 22.43, 90], [56.35, 32.48, 90], [50.19, 18.54, 0], [50.19, 27.6, 0],
  [63.82, 22.43, 90], [63.82, 32.48, 90], [75.18, 17.4, 0], [85.23, 17.4, 0], [80.2, 23.61, 90], [80.2, 33.66, 90],
  [96.59, 22.43, 90], [96.59, 32.48, 90], [104.06, 22.43, 90], [104.06, 32.48, 90], [116.38, 22.43, 90], [116.38, 32.48, 90],
  [108.01, 22.8, 65.3], [112.43, 32.4, 65.3], [123.85, 22.43, 90], [123.85, 32.48, 90], [130.01, 18.54, 0], [130.01, 36.47, 0],
  [136.17, 32.48, 90], [49.05, 54.83, 90], [49.05, 64.88, 90], [55.21, 50.94, 0], [55.21, 60, 0], [68.84, 54.83, 90],
  [68.84, 64.88, 90], [81.16, 54.83, 90], [81.16, 64.88, 90], [75, 50.94, 0], [75, 68.87, 0], [88.63, 54.83, 90],
  [88.63, 64.88, 90], [94.79, 50.94, 0], [94.79, 60, 0], [100.95, 54.83, 90], [97.42, 65.9, 47.6], [15.9, 87.23, 90],
  [15.9, 97.28, 90], [22.06, 101.27, 0], [35.7, 87.23, 90], [35.7, 97.28, 90], [48.02, 87.23, 90], [48.02, 97.28, 90],
  [41.86, 83.34, 0], [41.86, 92.4, 0], [58.45, 87.3, 56], [66.25, 87.3, 124], [62.35, 97.58, 90], [76.69, 87.23, 90],
  [76.69, 97.28, 90], [89.01, 87.23, 90], [89.01, 97.28, 90], [82.85, 83.34, 0], [82.85, 101.27, 0], [96.48, 87.23, 90],
  [96.48, 97.28, 90], [108.8, 87.23, 90], [108.8, 97.28, 90], [102.64, 101.27, 0], [120.16, 82.2, 0], [130.21, 82.2, 0],
  [125.18, 88.41, 90], [125.18, 98.46, 90],
];

const bunkers = (): PlacedBunker[] => BEAMS.map(([x, y, rot], i) => ({ id: `w${i}`, typeId: 'snake', x, y, rot, orientation: 'upright' }));

/** The field to show, added the first time it's needed. Nothing if it was deleted, or moved into an event. */
export async function waitingField(): Promise<string | undefined> {
  const l = await loadLayout(ID);
  if (l) return l.eventId ? undefined : ID;
  if (localStorage.getItem(ADDED)) return undefined;
  const now = Date.now();
  await saveLayout({ id: ID, name: NAME, createdAt: now, updatedAt: now, zones: [], bunkers: bunkers() });
  localStorage.setItem(ADDED, '1');
  return ID;
}

/** Takes it away again, unless someone did anything with it. It can come back. */
export async function hideWaiting(): Promise<void> {
  const l = await loadLayout(ID);
  if (!l || l.eventId || l.name !== NAME || l.backdrop || l.zones.length || l.marks?.length || l.notes?.length || JSON.stringify(l.bunkers) !== JSON.stringify(bunkers())) return;
  await deleteLayout(ID);
  localStorage.removeItem(ADDED);
}
