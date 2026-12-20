// The bunker colors in use (from Settings), kept apart from the shape library so tests can load them.
import { FIELD_LENGTH } from './types.ts';
/** NXL bunker red and blue. */
export const NXL_RED = '#e3191b';
export const NXL_BLUE = '#2b86e6';

/** Bunker color (Goldy, Dec 20): Solid starts gray; Split starts NXL red with blue tops. */
export const SOLID_GRAY = '#8a8d91';

/** The colors in use right now (set from Settings). */
export const palette = { body: NXL_RED, cap: NXL_BLUE, mirror: false };

export function setPalette(body?: string, cap?: string, mirror?: boolean) {
  palette.body = body || NXL_RED;
  palette.cap = cap || NXL_BLUE;
  palette.mirror = !!mirror;
}

/** Solid: one color for the whole bunker. Split: a body color and a tops color. */
export const isSolid = (body: string, cap: string) => body.toLowerCase() === cap.toLowerCase();

/**
 * One bunker's colors: its own (placed on its own), else the field's, swapped on a mirrored twin past the 50
 * when Mirror colors is on.
 */
export function colorsOf(b: { x: number; twinId?: string; body?: string; cap?: string }): { body: string; cap: string; swapped: boolean } {
  if (!b.twinId && (b.body || b.cap)) return { body: b.body ?? palette.body, cap: b.cap ?? palette.cap, swapped: false };
  if (palette.mirror && b.twinId && b.x > FIELD_LENGTH / 2) return { body: palette.cap, cap: palette.body, swapped: true };
  return { body: palette.body, cap: palette.cap, swapped: false };
}
