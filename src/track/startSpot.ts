import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';
import type { Side } from './types';

/** Spots in the start box for each player, before anything is logged. */
export function startSpot(side: Side, slot: number, count = 5): [number, number] {
  const x = side === 'left' ? 3.2 : FIELD_LENGTH - 3.2;
  const spread = 7;
  const y = FIELD_WIDTH / 2 + (slot - (count - 1) / 2) * spread;
  return [x, y];
}
