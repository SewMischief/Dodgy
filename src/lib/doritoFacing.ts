import { FIELD_LENGTH } from './types.ts';

/** A new Dorito's turn: it points at the 50 from either half (Goldy, Dec 20: "flip the default Dorito direction"). */
export const doritoRot = (x: number) => (x > FIELD_LENGTH / 2 ? 180 : 0);
