// The field's real angle (list build A3): turns compass bearings (sun, wind) into the field's own directions, so the
// sun, shadows, wind, and shot drift all use the way the field actually lies, never plain north/south (Goldy).
//
// Field directions use the app's sun angle ("az"): on the 2D field, 0 points down the screen (+y), 90 points right
// (+x, down the field). FieldSite.north is the az that points to true north.

import type { SunSpot } from '../lib/types';
import type { SkySpot } from './sun.ts';

const RAD = Math.PI / 180;
const wrap = (d: number) => ((d % 360) + 360) % 360;

/** A compass bearing turned into the field's own direction. */
export const bearingToAz = (bearing: number, north: number) => wrap(north - bearing);
/** The field direction turned into a compass bearing. */
export const azToBearing = (az: number, north: number) => wrap(north - az);

/** The iPad compass, held with its top edge pointing down the field (left base toward the far base, +x). */
export const northFromHeading = (heading: number) => wrap(90 + heading);

/** Unit vector on the 2D field for a direction (x right, y down). */
export const azVec = (az: number) => ({ x: Math.sin(az * RAD), y: Math.cos(az * RAD) });

/** Lowest sun drawn: it's always daylight in the app unless night is picked (Goldy). */
export const DAY_MIN_EL = 3;

/** The sun for the app's sky and shadows, from its real spot. */
export function sunSpotOf(sky: SkySpot, north: number): SunSpot {
  return { az: Math.round(bearingToAz(sky.bearing, north)), el: Math.max(DAY_MIN_EL, Math.round(sky.el)) };
}

/** Wind as it reaches a shooter facing `shotAz`: tail (toward the target) and right, in the same units as `speed`. */
export function windFor(fromBearing: number, speed: number, north: number, shotAz: number): { tail: number; right: number } {
  const blow = azVec(bearingToAz(fromBearing + 180, north));
  const s = azVec(shotAz);
  const right = { x: -s.y, y: s.x };
  const r = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  return { tail: r(speed * (blow.x * s.x + blow.y * s.y)), right: r(speed * (blow.x * right.x + blow.y * right.y)) };
}

/** 16-point compass name, e.g. "SW". */
export function compassName(bearing: number): string {
  const n = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return n[Math.round(wrap(bearing) / 22.5) % 16];
}
