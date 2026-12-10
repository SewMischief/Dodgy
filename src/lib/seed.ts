import type { Layout, PlacedBunker } from './types';
import { loadLayout, saveLayout } from './store';

/** Goldy's World Cup layout, rebuilt from the overhead render. One half; the other half is its mirror across the 50. */
const HALF: Array<[string, number, number, number, PlacedBunker['orientation']?]> = [
  ['dorito', 50, 13, 270], ['dorito', 65, 13, 270], ['babydorito', 37, 17, 270], ['dorito', 23, 24, 0],
  ['wedge', 52, 27, 90], ['pin', 75, 27, 0], ['can', 10, 34, 0], ['giantbrick', 75, 39.5, 90],
  ['can', 59.5, 47, 0], ['pin', 71.5, 49.5, 0], ['wedge', 31, 50, 0], ['brick', 10, 60, 0, 'lying'],
  ['giantbrick', 75, 65, 90], ['miniwall', 41, 69, 90], ['snake', 44, 78, 53], ['snake', 50, 86, 53],
  ['brick', 56.5, 92.5, 0], ['snake', 62, 97, 24], ['miniwall', 68, 101, 90], ['snake', 75, 99.5, 0],
  ['pin', 75, 90, 0], ['brick', 57, 74, 90], ['wedge', 11, 82.5, 180], ['miniwedge', 21, 98, 0],
  ['snake', 29.5, 99, 0], ['snake', 39.5, 99, 0], ['brick', 37.5, 103.5, 0], ['clover', 53, 104, 0],
];

export const WORLD_CUP_ID = 'worldcup';

export function worldCupLayout(): Layout {
  const bunkers: PlacedBunker[] = [];
  let i = 0;
  for (const [typeId, x, y, rot, o] of HALF) {
    const orientation = o ?? 'upright';
    const a = 'wc' + i++;
    if (Math.abs(x - 75) < 1) {
      bunkers.push({ id: a, typeId, x, y, rot, orientation });
      continue;
    }
    const b = 'wc' + i++;
    bunkers.push({ id: a, typeId, x, y, rot, orientation, twinId: b });
    bunkers.push({ id: b, typeId, x: 150 - x, y, rot: (540 - rot) % 360, orientation, flip: true, twinId: a });
  }
  const now = Date.now();
  return { id: WORLD_CUP_ID, name: 'World Cup', createdAt: now, updatedAt: now, savedAt: now, bunkers, zones: [], event: { name: 'NXL World Cup' } };
}

/** Fix for World Cup layouts added before Dec 10 evening: the back cans stand up. */
export async function fixWorldCupCans(): Promise<void> {
  const l = await loadLayout(WORLD_CUP_ID);
  if (!l) return;
  const bunkers = l.bunkers.map((b) => (b.typeId === 'can' && b.orientation === 'lying' ? { ...b, orientation: 'upright' as const, rot: 0 } : b));
  await saveLayout({ ...l, bunkers, updatedAt: Date.now() });
}

/** Adds the World Cup layout unless one with its id is already there. */
export async function seedWorldCup(): Promise<void> {
  if (await loadLayout(WORLD_CUP_ID)) return;
  await saveLayout(worldCupLayout());
}
