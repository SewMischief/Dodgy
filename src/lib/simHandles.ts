/** Half a handle's width, and how far it stands off the spot it moves (pixels), so a finger never covers the spot. */
export const HANDLE_R = 27;
const OUT = { start: [-44, -56], target: [60, -44] } as const;
/** Room over a handle's middle for its name. */
const NAME_ROOM = HANDLE_R + 26;

export interface HandleArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where a handle's middle goes for a spot on screen: Start up and left of it, Target up and right, and always inside `area`. Null while the spot is off screen. */
export function handleSpot(end: 'start' | 'target', [x, y]: [number, number], area: HandleArea): [number, number] | null {
  if (x < area.left || x > area.right || y < area.top || y > area.bottom) return null;
  const min = area.left + HANDLE_R + 6, max = area.right - HANDLE_R - 6;
  let hx = x + OUT[end][0];
  // No room on that side: the other side of the spot.
  if (hx < min || hx > max) hx = x - OUT[end][0];
  return [Math.max(min, Math.min(max, hx)), Math.max(area.top + NAME_ROOM, Math.min(area.bottom - HANDLE_R - 6, y + OUT[end][1]))];
}
