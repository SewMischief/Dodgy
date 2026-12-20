/**
 * Where the Dodgy button sits (Goldy's outdoor keepers, Dec 18: "hold and drag" it). Saved as an offset from its
 * home in the top-left corner, kept on screen, and snapped back home when dropped close to it.
 */
export type Offset = { x: number; y: number };
const KEY = 'dodgy:logo-pos';
const SIZE = 56;
const SNAP = 28;

/** Keeps the button fully on a screen of w by h (its home is 8 px in from the top-left), snapping home when close. */
export function clampOffset(o: Offset, w: number, h: number): Offset {
  const x = Math.max(0, Math.min(w - SIZE - 16, o.x));
  const y = Math.max(0, Math.min(h - SIZE - 16, o.y));
  return Math.hypot(x, y) < SNAP ? { x: 0, y: 0 } : { x: Math.round(x), y: Math.round(y) };
}

export function loadOffset(): Offset {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '') as Offset;
    if (typeof o?.x === 'number' && typeof o?.y === 'number') return o;
  } catch {
    /* none saved */
  }
  return { x: 0, y: 0 };
}

export function saveOffset(o: Offset) {
  try {
    if (!o.x && !o.y) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    /* private mode: it just won't stay */
  }
}
