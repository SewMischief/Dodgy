import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

/**
 * Home's field picture (Goldy, Dec 18: "stretch the layout all the way to the edge", the empty edges don't matter):
 * the box around the bunkers plus 4 ft, in field feet. Each outline is flat x, y pairs. No bunkers: the whole field.
 */
export function bunkerBox(outlines: number[][]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pts of outlines) {
    for (let i = 0; i + 1 < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]);
      x1 = Math.max(x1, pts[i]);
      y0 = Math.min(y0, pts[i + 1]);
      y1 = Math.max(y1, pts[i + 1]);
    }
  }
  if (!isFinite(x0)) return [0, 0, FIELD_LENGTH, FIELD_WIDTH];
  const m = 4;
  return [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m];
}
