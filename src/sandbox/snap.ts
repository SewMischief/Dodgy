// Snap shooting in Play: hold Shoot behind a bunker and you lean out just far enough to clear it (or stand up over it),
// shoot, and tuck back in when you let go. Pure math with no Three.js, so it can be tested on its own. Feet.

/** Where to go to get the shot: a lean (feet, right is positive) and whether you stand up out of a crouch for it. */
export interface Snap {
  lean: number;
  stand: boolean;
}

/** The farthest you lean to get a shot, and how fine the search is. */
export const SNAP_LEAN = 2.4;
const STEP = 0.2;
/** A little past the edge, so the paint doesn't clip it. */
const EXTRA = 0.15;
/** How long you stay out after the last shot, seconds. */
export const SNAP_HOLD = 0.3;
/** Faster than this and you're running, not snap shooting (feet a second). */
export const SNAP_SPEED = 10;

/**
 * The smallest move that gives a clear shot, or null when the shot is clear already or nothing works.
 * `clear(lean, stand)` says if the marker and your eyes get past the bunker from there. `room(side)` is how far you can
 * lean each way before bumping into something. Ties go to `side`, the way you leaned last. Leaning comes before standing up.
 */
export function findSnap(clear: (lean: number, stand: boolean) => boolean, room: (side: 1 | -1) => number, crouched: boolean, side: 1 | -1): Snap | null {
  if (clear(0, false)) return null;
  const most = { [1]: Math.min(SNAP_LEAN, room(1)), [-1]: Math.min(SNAP_LEAN, room(-1)) } as Record<1 | -1, number>;
  for (const stand of crouched ? [false, true] : [false]) {
    if (stand && clear(0, true)) return { lean: 0, stand };
    for (let l = STEP; l <= SNAP_LEAN; l += STEP)
      for (const s of [side, -side as 1 | -1])
        if (l <= most[s] && clear(l * s, stand)) return { lean: Math.min(l + EXTRA, most[s]) * s, stand };
  }
  return null;
}
