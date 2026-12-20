/**
 * Changing a bunker between lying down and standing up must not swing it around (Goldy, Dec 20: the small brick
 * "also rotates 90° on its own"). Each orientation has its own outline from above; when the long side of the new
 * outline runs the other way in the bunker's own frame, the turn makes up the difference so the long side stays put.
 */

/** 0 when the outline is longest along x, 90 when longest along y, null when it's about square. */
export function longAxis(pts: number[]): 0 | 90 | null {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  const w = x1 - x0;
  const h = y1 - y0;
  if (Math.abs(w - h) < 0.05 * Math.max(w, h)) return null;
  return w > h ? 0 : 90;
}

/** The new turn after an orientation change, given the outlines (bunker frame) before and after. */
export function keepFacing(rot: number, before: number[], after: number[]): number {
  const a = longAxis(before);
  const b = longAxis(after);
  if (a === null || b === null || a === b) return rot;
  return (((rot + (a - b)) % 360) + 360) % 360;
}
