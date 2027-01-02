// Where the two-phone test is played: two cans, 80 ft apart, and nothing else. Everyone sees themselves behind the near one.
import type { PlayField } from '../setup';

const can = { typeId: 'can', y: 60, orientation: 'upright' as const };
export const DUEL: PlayField = { id: 'two-phones', name: 'Two cans, 80 ft apart', bunkers: [{ ...can, id: 'near', x: 35, rot: 0 }, { ...can, id: 'far', x: 115, rot: 180 }] };
/** Where you start, behind yours. */
export const SPOT: [number, number] = [31.5, 60];
