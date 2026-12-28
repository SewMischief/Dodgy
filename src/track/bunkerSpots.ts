// Which bunker a spot on the field is at. Used by bunker cards, and to tell if two scouts mean the same place.
// Pure (no store, no drawing), so it is tested on its own.

/** A bunker on the layout: where it is and how far its sides reach. */
export interface BunkerSpot {
  id: string;
  x: number;
  y: number;
  /** Rough radius of its footprint, in feet. */
  r: number;
}

/** How far outside a bunker's footprint a player still counts as playing it (feet). */
export const REACH = 4;

/** Which bunker a spot is in: the nearest one whose footprint (plus REACH) covers it. */
export function bunkerFor(x: number, y: number, spots: BunkerSpot[]): string | undefined {
  let best: string | undefined;
  let bd = Infinity;
  for (const s of spots) {
    const d = Math.hypot(x - s.x, y - s.y);
    if (d <= s.r + REACH && d - s.r < bd) {
      bd = d - s.r;
      best = s.id;
    }
  }
  return best;
}
