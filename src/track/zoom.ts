import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';
import type { Fit } from './FieldView';

/** How far in the field is zoomed (1 = all of it), and where its corner sits on the glass. */
export interface Zoom {
  z: number;
  ox: number;
  oy: number;
}
export const MAX_ZOOM = 4;

/** The field zoomed, never pulled away from the edges. Null = the whole field. */
export function zoomed(base: Fit, v: Zoom | null): Fit {
  if (!v) return base;
  const scale = base.scale * v.z;
  const [w, h] = base.turn ? [FIELD_WIDTH * scale, FIELD_LENGTH * scale] : [FIELD_LENGTH * scale, FIELD_WIDTH * scale];
  const PAD = 12;
  const hold = (at: number, size: number, box: number) => (size + PAD * 2 <= box ? (box - size) / 2 : Math.min(PAD, Math.max(box - PAD - size, at)));
  // Standing on end, the corner the field turns around is its bottom left.
  return { ...base, scale, ox: hold(v.ox, w, base.w), oy: base.turn ? hold(v.oy - h, h, base.h) + h : hold(v.oy, h, base.h) };
}

/** Two fingers: the field under their middle stays there. `was` is how it looked when they came down. */
export function pinched(base: Fit, was: Fit, from: { x: number; y: number; d: number }, now: { x: number; y: number; d: number }): Zoom | null {
  const z = Math.min(MAX_ZOOM, ((was.scale / base.scale) * now.d) / (from.d || 1));
  if (z <= 1.02) return null;
  const k = (base.scale * z) / was.scale;
  return { z, ox: now.x - (from.x - was.ox) * k, oy: now.y - (from.y - was.oy) * k };
}
