// Where the field sits on an NXL layout map, so the map's grid lines land on our lines (Goldy, Dec 20: "Our white
// lines need to be centered on the fuzzy black grid lines from the photo"). Pure, so it can be tested.
import type { Backdrop } from './types.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

/** The field on a map, in that map's pixels (NXL maps are 560 x 424): left, top, right, and bottom lines. */
export interface NxlRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const NXL_MAP = { w: 560, h: 424 };

/**
 * Measured from each 2026 map with the grid: the middle of all 16 lines across and 13 down, fitted as an even grid
 * (each line within about half a pixel, or 2 inches). The clean World Cup map sits 0.75 px right and 1.5 px lower
 * than its grid map (matched on the bunkers); the other clean maps sit exactly on theirs.
 */
export const NXL_RECTS: Record<string, { grid: NxlRect; clean: NxlRect }> = {
  'world-cup': { grid: { x0: 45.87, y0: 47.58, x1: 501.91, y1: 412.87 }, clean: { x0: 46.62, y0: 49.08, x1: 502.66, y1: 414.37 } },
  'lonestar-open': same({ x0: 45.33, y0: 47.74, x1: 502.85, y1: 414.05 }),
  'midwest-open': same({ x0: 44.96, y0: 46.88, x1: 502.63, y1: 413.53 }),
  'mid-atlantic-open': same({ x0: 44.81, y0: 47.38, x1: 502.24, y1: 414.1 }),
  'tampa-bay': same({ x0: 45.01, y0: 47.91, x1: 501.94, y1: 414.13 }),
};
function same(r: NxlRect) {
  return { grid: r, clean: r };
}

/** Any other NXL map (one added in the Library): the average of the five above. */
export const NXL_AVERAGE: NxlRect = { x0: 45.2, y0: 47.5, x1: 502.31, y1: 413.74 };

/** Pixels per foot in a cut-out field: 600 x 480, the field's exact shape, so one zoom fits both ways. */
export const NXL_PX_PER_FT = 4;
export const NXL_CUT = { w: FIELD_LENGTH * NXL_PX_PER_FT, h: FIELD_WIDTH * NXL_PX_PER_FT };

/** The part of a picture (w pixels wide, any size of an NXL map) to cut out: exactly the field. */
export function nxlSource(w: number, r: NxlRect = NXL_AVERAGE): { sx: number; sy: number; sw: number; sh: number } {
  const k = w / NXL_MAP.w;
  return { sx: r.x0 * k, sy: r.y0 * k, sw: (r.x1 - r.x0) * k, sh: (r.y1 - r.y0) * k };
}

/** The cut before Dec 21: a fixed 45.5 to 502.5 by 46.5 to 413.5 that sat up to 7 inches off the grid lines. */
const OLD_CUT = { x0: 45.5, y0: 46.5, x1: 502.5, y1: 413.5 };
const OLD_ASPECT = (OLD_CUT.x1 - OLD_CUT.x0) / (OLD_CUT.y1 - OLD_CUT.y0);

/**
 * An NXL underlay placed with the old cut, never moved since: moved and zoomed so the average map's grid lands on
 * our lines. Anything else comes back unchanged (the same object).
 */
export function fixOldNxl(bd: Backdrop): Backdrop {
  const old =
    bd.nxl &&
    Math.abs(bd.w / bd.h - OLD_ASPECT) < 0.002 &&
    bd.x === FIELD_LENGTH / 2 &&
    bd.y === FIELD_WIDTH / 2 &&
    bd.rot === 0 &&
    Math.abs(bd.ftPerPx - FIELD_LENGTH / bd.w) < 1e-9;
  if (!old) return bd;
  const kx = bd.w / (OLD_CUT.x1 - OLD_CUT.x0);
  const ky = bd.h / (OLD_CUT.y1 - OLD_CUT.y0);
  const r = NXL_AVERAGE;
  // One zoom for both ways: halfway between the zoom across and the zoom down, so neither is off more than an inch.
  const ftPerPx = (FIELD_LENGTH / ((r.x1 - r.x0) * kx) + FIELD_WIDTH / ((r.y1 - r.y0) * ky)) / 2;
  // Middle of the field in the old picture's pixels, and how far the picture's middle sits from it.
  const cx = ((r.x0 + r.x1) / 2 - OLD_CUT.x0) * kx;
  const cy = ((r.y0 + r.y1) / 2 - OLD_CUT.y0) * ky;
  return { ...bd, ftPerPx, x: FIELD_LENGTH / 2 + (bd.w / 2 - cx) * ftPerPx, y: FIELD_WIDTH / 2 + (bd.h / 2 - cy) * ftPerPx };
}
