// Where the sun is in the sky for a place and a moment (list build A3). Pure math, no network, so the sun and
// shadows for any match work offline and for any date. Accurate to well under a degree (simplified NOAA formulas).

const RAD = Math.PI / 180;

/** Compass bearing (0 = north, 90 = east) and height above the horizon, both in degrees. */
export interface SkySpot {
  bearing: number;
  el: number;
}

export function sunAt(when: Date, lat: number, lon: number): SkySpot {
  const n = when.getTime() / 86400000 + 2440587.5 - 2451545.0; // days since J2000
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  const H = (gmst + lon) * RAD - ra;
  const phi = lat * RAD;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { bearing: ((az / RAD) % 360 + 360) % 360, el: el / RAD };
}
