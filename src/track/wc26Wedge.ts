// The World Cup 2026 Center wedge (Goldy, Dec 20, pick C): the giant wedge by the snake and the middle brick lies
// down, long side across the field. The layout used to start with it upright, so every fresh copy (the Home Screen
// app, Safari, another iPad or iPhone, a new site address) showed it standing up and turned 90 degrees, as if it
// had flipped back on its own. Pure, so it can be tested without a device database.
import type { PlacedBunker } from '../lib/types';

/** Where it sits on our half, and how: [x, y, rot, orientation]. Its mirror twin is at x = 150 - x, also turned 90. */
export const CENTER_WEDGE = { x: 59.5, y: 75.5, rot: 90, orientation: 'lying' as const };

/** The pose every older copy started with: upright, its twin turned 180. */
const OLD = { rot: [0, 180], orientation: 'upright' };

/**
 * Lays the Center wedge (and its twin) down on a layout that still has it exactly as the old layout started.
 * One someone moved, turned, laid down, or set is left alone. Returns the same array when nothing changed.
 */
export function layCenterWedge(bunkers: PlacedBunker[]): PlacedBunker[] {
  let changed = false;
  const out = bunkers.map((b) => {
    const atSpot = Math.abs(b.y - CENTER_WEDGE.y) < 0.01 && (Math.abs(b.x - CENTER_WEDGE.x) < 0.01 || Math.abs(b.x - (150 - CENTER_WEDGE.x)) < 0.01);
    if (b.typeId !== 'giantwedge' || !atSpot || b.set || b.orientation !== OLD.orientation || !OLD.rot.includes(b.rot)) return b;
    changed = true;
    return { ...b, orientation: CENTER_WEDGE.orientation, rot: CENTER_WEDGE.rot };
  });
  return changed ? out : bunkers;
}
