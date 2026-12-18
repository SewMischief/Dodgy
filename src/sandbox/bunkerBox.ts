import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

/**
 * Home's field picture (Goldy, Dec 18: "stretch the layout all the way to the edge", the empty edges don't matter):
 * the field's whole length, so the start-end bunkers always show (Goldy: "I need to see the start bunkers"), and
 * across it only the bunkers plus 4 ft, so the empty sidelines are cropped. Each outline is flat x, y pairs.
 * No bunkers: the whole field.
 */
export function bunkerBox(outlines: number[][]): [number, number, number, number] {
  let y0 = Infinity, y1 = -Infinity;
  for (const pts of outlines) {
    for (let i = 1; i < pts.length; i += 2) {
      y0 = Math.min(y0, pts[i]);
      y1 = Math.max(y1, pts[i]);
    }
  }
  if (!isFinite(y0)) return [0, 0, FIELD_LENGTH, FIELD_WIDTH];
  const m = 4;
  const top = Math.max(0, y0 - m), bottom = Math.min(FIELD_WIDTH, y1 + m);
  return [0, top, FIELD_LENGTH, bottom - top];
}
