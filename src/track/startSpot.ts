import { outOf } from '../lib/startBoxes.ts';
import type { Layout } from '../lib/types.ts';
import type { Side } from './types';

/** Spots in the start box for each player, before anything is logged. */
export function startSpot(side: Side, slot: number, count = 5, layout?: Pick<Layout, 'startBoxes'>): [number, number] {
  const { x, y: mid } = outOf(layout, side, 3.2);
  const spread = 7;
  const y = mid + (slot - (count - 1) / 2) * spread;
  return [x, y];
}

/** Whether someone this far down the field is still in, or beside, their start box. */
export const inBox = (x: number, layout?: Pick<Layout, 'startBoxes'>): boolean => x < outOf(layout, 'left', 4).x || x > outOf(layout, 'right', 4).x;
