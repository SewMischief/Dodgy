// Where a layout's two start boxes stand. The one place to ask, in 2D, in 3D, and in Play.
import { FIELD_LENGTH, FIELD_WIDTH, type Layout } from './types.ts';

export interface BoxSpot { x: number; y: number }
/** Both are middles, in field feet. Left is x = 0's end. */
export interface StartBoxes { left: BoxSpot; right: BoxSpot }
type Has = Pick<Layout, 'startBoxes'> | null | undefined;

/** How deep a start box is, back to front, in feet: the real one's (library.ts). */
export const DEEP = 2.7;

/**
 * A layout's start boxes. Unset is the middle of each back line, just inside it. A smaller layout, like a 1v1 one, sits in the
 * middle of the normal field with its boxes moved in (Goldy, Jan 1, 2027).
 */
export const startBoxes = (l?: Has, deep = DEEP): StartBoxes =>
  l?.startBoxes ?? { left: { x: deep / 2, y: FIELD_WIDTH / 2 }, right: { x: FIELD_LENGTH - deep / 2, y: FIELD_WIDTH / 2 } };

/** A spot straight out from a start box, in feet from its back edge: on a normal layout, that's feet from the back line. Less than 0 is behind it. */
export function outOf(l: Has, side: 'left' | 'right', feet: number): BoxSpot {
  const { x, y } = startBoxes(l)[side];
  const out = feet - DEEP / 2;
  return { x: side === 'left' ? x + out : x - out, y };
}

/** From a file or someone's plan: two spots on the field, or nothing. */
export function cleanStartBoxes(v: unknown): StartBoxes | undefined {
  const spot = (p: unknown): BoxSpot | undefined => {
    const { x, y } = (p ?? {}) as Partial<BoxSpot>;
    return typeof x === 'number' && typeof y === 'number' && x >= 0 && x <= FIELD_LENGTH && y >= 0 && y <= FIELD_WIDTH ? { x, y } : undefined;
  };
  const { left, right } = (v ?? {}) as Partial<StartBoxes>;
  const [a, b] = [spot(left), spot(right)];
  return a && b ? { left: a, right: b } : undefined;
}

/** Play still puts the start boxes at the ends, so it leaves these layouts out for now. Once it reads startBoxes(), drop this. */
export const playable = (l: Has): boolean => !l?.startBoxes;
