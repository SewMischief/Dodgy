// Layouts drawn as one half: the other half is its mirror across the 50. Pure math, so it can be tested on its own.
import type { PlacedBunker } from './types';

/** One bunker on half a field: [type, x, y, rot, orientation, name]. x 0-150 along the field, y 0-120 across (Dorito side first). */
export type HalfRow = [string, number, number, number, PlacedBunker['orientation']?, string?];

/**
 * Builds a whole field from one half: every bunker off the 50 gets a mirrored twin across it (x = 75).
 * Ids are `prefix` + a running number, so a layout built twice gets the same ids.
 */
export function mirrorHalf(rows: HalfRow[], prefix: string): PlacedBunker[] {
  const bunkers: PlacedBunker[] = [];
  let i = 0;
  for (const [typeId, x, y, rot, o, name] of rows) {
    const orientation = o ?? 'upright';
    const named = name ? { name } : {};
    const a = prefix + i++;
    if (Math.abs(x - 75) < 1) {
      bunkers.push({ id: a, typeId, x, y, rot, orientation, ...named });
      continue;
    }
    const b = prefix + i++;
    bunkers.push({ id: a, typeId, x, y, rot, orientation, ...named, twinId: b });
    bunkers.push({ id: b, typeId, x: 150 - x, y, rot: (540 - rot) % 360, orientation, ...named, flip: true, twinId: a });
  }
  return bunkers;
}
