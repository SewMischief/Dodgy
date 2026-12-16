// How the day's weather moves a shot at 50, 100, and 150 ft (Goldy's add-on to list build A3), along the field's
// own directions. Aimed the way a player is used to (calm, 70°F, sea level), then flown in the match's air and wind.

import { MPH, aim, dragK, fly } from '../physics/ballistics.ts';
import { windFor } from './field.ts';

export const DRIFT_DISTANCES = [50, 100, 150] as const;
const FPS = 290, HEIGHT = 5, TARGET = 3.5;

export interface MatchAir {
  tempF: number;
  rh: number; // 0-1
  elevFt: number;
  windMph: number;
  /** Where the wind comes from, compass bearing. */
  windFrom: number;
}

export interface Drift {
  dist: number;
  /** Inches the ball lands to the shooter's right (+) or left (-). */
  rightIn: number;
  /** Inches high (+) or low (-). */
  upIn: number;
}

const K0 = dragK();
const aimCache = new Map<number, number | null>();
const calmAim = (d: number) => {
  if (!aimCache.has(d)) aimCache.set(d, aim(FPS, K0, d, { target: TARGET, height: HEIGHT }));
  return aimCache.get(d)!;
};

/** Drift for a shot fired along field direction `shotAz`, at each distance. */
export function driftAlong(air: MatchAir, north: number, shotAz: number): Drift[] {
  const k = dragK({}, { tempF: air.tempF, rh: air.rh, elevFt: air.elevFt });
  const w = windFor(air.windFrom, air.windMph * MPH, north, shotAz);
  return DRIFT_DISTANCES.map((dist) => {
    const a = calmAim(dist);
    const r = a === null ? null : fly(FPS, k, a, dist, { wind: w, height: HEIGHT, ground: false });
    return { dist, rightIn: r ? r.z * 12 : NaN, upIn: r ? (r.y - TARGET) * 12 : NaN };
  });
}
