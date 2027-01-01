// Lanes bent by the match wind (list build A3 follow-up): where the paint really goes when the field's match
// weather is on, along the lane's own direction on the field (never plain north/south, Goldy).

import { MPH, dragK, fly } from '../physics/ballistics.ts';
import { PAINTS, STD_PAINT, laneAim } from '../physics/lanes.ts';
import type { FieldSite, SiteAir } from '../lib/types';
import { windFor } from './field.ts';

export interface MatchWind {
  air: SiteAir;
  north: number;
}

/** The wind the lanes use: only while a match is on, the forecast came in, and north is set. */
export function matchWind(site: FieldSite | undefined): MatchWind | null {
  if (!site?.on || !site.air || site.north === undefined) return null;
  return { air: site.air, north: site.north };
}

export interface WindPoint {
  /** 0 at the shooter, 1 at the end of the lane. */
  f: number;
  /** Feet to the shooter's right (+) or left (-) of the calm lane. */
  side: number;
  /** Height, ft. */
  y: number;
}

const cache = new Map<string, WindPoint[] | null>();

/**
 * The lane shot aimed as in calm air (70°F, sea level), flown in the match's air and wind, with one of the PAINTS.
 * `shotAz` is the lane's direction on the field (same angle as the sun's az). null if out of reach.
 */
export function windLane(dist: number, h0: number, h1: number, shotAz: number, w: MatchWind, paint = STD_PAINT, lob = false): WindPoint[] | null {
  const key = [dist.toFixed(1), h0.toFixed(2), h1.toFixed(2), shotAz.toFixed(0), paint, lob, w.north, w.air.tempF, w.air.rh, w.air.elevFt, w.air.windMph, w.air.windFrom].join('|');
  if (cache.has(key)) return cache.get(key)!;
  const a = dist > 0.5 ? laneAim(dist, h0, h1, paint, lob) : null;
  let out: WindPoint[] | null = null;
  if (a !== null) {
    const ball = PAINTS[paint] ?? PAINTS[STD_PAINT];
    const k = dragK(ball, { tempF: w.air.tempF, rh: w.air.rh, elevFt: w.air.elevFt });
    const wind = windFor(w.air.windFrom, w.air.windMph * MPH, w.north, shotAz);
    const pts: WindPoint[] = [{ f: 0, side: 0, y: h0 }];
    const every = Math.max(1, dist / 30);
    let next = every;
    const end = fly(ball.fps, k, a, dist, {
      wind,
      height: h0,
      ground: false,
      dt: 1e-3,
      onStep: (p) => {
        if (p.x >= next) {
          pts.push({ f: p.x / dist, side: p.z, y: p.y });
          next += every;
        }
      },
    });
    if (end) {
      pts.push({ f: 1, side: end.z, y: end.y });
      out = pts;
    }
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, out);
  return out;
}

/** A lane's direction on the field, from its 2D points (x right, y down): same angle as the sun's az. */
export const laneAz = (x0: number, y0: number, x1: number, y1: number) => ((Math.atan2(x1 - x0, y1 - y0) * 180) / Math.PI + 360) % 360;

/** "wind 6.8 ft" note for the end of a bent lane: how far the paint moves sideways. */
export const windNote = (side: number) => (Math.abs(side) < 0.5 ? 'wind: on line' : `wind ${Math.abs(side) < 10 ? Math.abs(side).toFixed(1) : Math.round(Math.abs(side))} ft`);
