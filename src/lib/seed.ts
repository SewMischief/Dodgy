import type { Layout, PlacedBunker } from './types';
import { loadLayout, newId, saveLayout } from './store';

/**
 * Goldy's World Cup layout: NXL World Cup, Kissimmee, Nov 2021. Rebuilt from the official field
 * chart (10 ft grid) and checked against its 3D render. One half; the other half is its mirror
 * across the 50. Chart names: MD = Dorito, SD = baby Dorito, Tr = pin, MT = Maya temple,
 * T = temple, C = can, Wg = giant wedge lying down, GB = giant brick, SB = snake beam,
 * TCK = tall cake, Ck = cake, Br = the low walls with a raised middle (mini walls in the render).
 */
const HALF: Array<[string, number, number, number, PlacedBunker['orientation']?]> = [
  // Dorito arc at the top
  ['dorito', 27, 23.5, 0], ['babydorito', 40, 18.5, 0], ['dorito', 53.5, 17, 270], ['dorito', 66.5, 13, 270],
  ['pin', 60, 30, 0],
  // Maya temples and temples
  ['maya', 17.5, 37.5, 0], ['maya', 75, 37.5, 0], ['maya', 75, 60, 0], ['temple', 12, 58, 0], ['temple', 22, 89.5, 0],
  // Cans
  ['can', 48, 42, 0], ['can', 32, 52, 0],
  // Wings (lying giant wedges), slope toward the top sideline
  ['giantwedge', 63, 45.5, 270, 'lying'], ['giantwedge', 50, 66, 270, 'lying'],
  ['pin', 68.5, 72, 0],
  // Center snake line
  ['miniwall', 75, 76.5, 90], ['giantbrick', 62.5, 85, 90], ['snake', 68.5, 93.5, 38], ['cake', 73, 98.5, 270],
  ['miniwall', 61, 103, 90], ['miniwall', 75, 107, 90],
  // Snake side
  ['tallcake', 12, 78, 0], ['tallcake', 12, 100, 0],
  ['snake', 35, 99.5, 0], ['snake', 45, 99.5, 0], ['cake', 48, 102, 90],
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
  return {
    id: WORLD_CUP_ID,
    name: 'World Cup',
    createdAt: now,
    updatedAt: now,
    savedAt: now,
    bunkers,
    zones: [],
    event: { name: 'NXL World Cup', place: 'Kissimmee, FL', start: '2021-11-11', end: '2021-11-14' },
  };
}

/**
 * Adds the rebuilt World Cup layout. An earlier World Cup layout is kept as "World Cup (old)",
 * so nothing Goldy changed on it is lost.
 */
export async function seedWorldCup(): Promise<void> {
  const old = await loadLayout(WORLD_CUP_ID);
  if (old) await saveLayout({ ...old, id: newId(), name: 'World Cup (old)', updatedAt: Date.now() });
  await saveLayout(worldCupLayout());
}
