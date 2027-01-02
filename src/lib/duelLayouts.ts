// 1v1 fields, about half the size of a tournament field (Goldy, Jan 1, 2027: "I’m looking for a 1v1 type of layout, like half-size of a
// normal layout. just for multiplayer challenges", then "yeah, hormesis 23" and "add that in too").
// Spots are in the normal 150 by 120 ft frame, with the small field in the middle of it, so the 50 is still x = 75 and mirrorHalf works as is.
// Not in any list yet: the app has to know a layout's own size first (docs/small-fields.md).
import type { HalfRow } from './mirror.ts';
import type { EventInfo } from './types.ts';

/** A field's own size in feet, back line to back line, then tape to tape. It sits in the middle of the 150 by 120 ft frame. */
export interface FieldSize {
  length: number;
  width: number;
}

/**
 * Traced from the 2023 event's own pictures, which have a numbered 10 ft grid: https://gunzup.com/league/elite-1v1-tour/
 * Start boxes aren't rows, as on the NXL layouts: they belong in the middle of each back line, which is where the map has them.
 */
export const HORMESIS_2023: { id: string; name: string; size: FieldSize; event: EventInfo; half: HalfRow[] } = {
  id: 'hormesis-1v1-2023',
  name: 'Hormesis 1v1 2023',
  size: { length: 80, width: 40 },
  event: { name: 'Hormesis Elite 1v1', place: 'LVL UP Sports, Grove City, OH', start: '2023-06-24', end: '2023-06-25' },
  half: [
    ['temple', 49.9, 55.1, 0],
    ['temple', 49.9, 64.9, 0],
    ['dorito', 63.3, 54, 270],
    ['dorito', 63.3, 66, 90],
    ['cake', 58.4, 45, 0],
    ['cake', 58.4, 75, 0],
    ['temple', 75, 55.1, 0],
    ['temple', 75, 64.9, 0],
    ['tallcake', 75, 45, 270],
    ['cake', 75, 75, 90],
  ],
};
